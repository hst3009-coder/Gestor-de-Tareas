import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Block } from '../notion/client';
import { appendLines, UncertainAppend, withoutTodos, type LineType } from '../notion/content';
import { Icon } from '../ui/icons';
import { Composer } from './Composer';
import { errorText, type Actions } from './context';
import { attach } from './upload';

const MARKS = /(\[[^\]]*\]\(https?:\/\/[^)\s]+\)|(?<!\\)\*\*[^*]+\*\*|(?<!\\)\*[^*]+\*|<span underline="true">.*?<\/span>)/;

/** Texto de una línea, con enlaces web, negrita, cursiva y subrayado. */
function inline(text: string): ReactNode[] {
  return text.split(MARKS).map((part, i) => {
    if (i % 2 === 0) return part.replace(/<\/?span[^>]*>|`/g, '').replace(/\\(.)/g, '$1');
    const link = part.match(/^\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
    if (link) {
      return (
        <a key={i} href={link[2]} target="_blank" rel="noreferrer">
          {link[1]}
        </a>
      );
    }
    if (part.startsWith('**')) return <b key={i}>{inline(part.slice(2, -2))}</b>;
    if (part.startsWith('*')) return <i key={i}>{inline(part.slice(1, -1))}</i>;
    return <u key={i}>{inline(part.replace(/^<span[^>]*>|<\/span>$/g, ''))}</u>;
  });
}

function Line({ raw }: { raw: string }) {
  const image = raw.trim().match(/^!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/);
  if (image) return <img src={image[1]} alt="" />;
  if (/<unknown\b/.test(raw)) return <p className="n-meta">[Contenido que solo se ve en Notion]</p>;
  const clean = raw.replace(/<\/?(?!span\b)[a-z][^>]*>/gi, '').trim();
  if (!clean) return null;
  const heading = clean.match(/^#{1,4}\s+(.*)/);
  if (heading) return <h3>{inline(heading[1])}</h3>;
  const mark = clean.replace(/^- \[ \]\s*/, '☐ ').replace(/^- \[x\]\s*/i, '☑ ').replace(/^[-*]\s+/, '• ');
  return <p>{inline(mark)}</p>;
}

/** Caja para agregar al final; lo escrito no se borra hasta que Notion confirma. */
function Append({ pageId, type, before, label, actions, onDone }: { pageId: string; type: LineType; before: string; label: string; actions: Actions; onDone: () => Promise<void> }) {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<{ text: string; uncertain: boolean; message: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || saving) return;
    setSaving(true);
    const retry = !!failed?.uncertain && failed.text === text;
    try {
      await appendLines(actions.client, pageId, text, before, retry, type);
      setText('');
      setFailed(null);
      await onDone();
    } catch (err) {
      setFailed({ text, uncertain: err instanceof UncertainAppend || retry, message: errorText(err) });
    }
    setSaving(false);
  };

  return (
    <form onSubmit={submit}>
      {failed && <p className="n-banner">No se confirmó. {failed.message}</p>}
      <div className="n-add">
        {type === 'to_do' ? (
          <input className="input" aria-label={label} placeholder={label} value={text} onChange={(e) => setText(e.target.value)} />
        ) : (
          <textarea className="input" rows={2} aria-label={label} placeholder={label} value={text} onChange={(e) => setText(e.target.value)} />
        )}
        <button type="submit" className="btn primary" aria-label="Agregar" disabled={!text.trim() || saving}>
          {saving ? '…' : <Icon name="plus" color="#fff" />}
        </button>
      </div>
    </form>
  );
}

interface Props {
  pageId: string;
  actions: Actions;
  note?: boolean;
  /** En una tarea: las filas de fecha y demás. En una nota: las tareas relacionadas. */
  middle?: ReactNode;
  /** En una tarea, qué caja de agregar está abierta desde el menú. */
  adding?: LineType | null;
}

export function PageContent({ pageId, actions, note, middle, adding }: Props) {
  const { client, notify } = actions;
  const [page, setPage] = useState<{ markdown: string; truncated: boolean; blocks: Block[] | null } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string[]>([]);

  /** Casillas tocadas, para que una lectura que venía de antes no las devuelva atrás. */
  const clock = useRef(0);
  const marks = useRef(new Map<string, { value: boolean; savedAt: number }>());

  const load = useCallback(async () => {
    const start = ++clock.current;
    const [text, blocks] = await Promise.allSettled([client.pageMarkdown(pageId), client.blockChildren(pageId)]);
    if (text.status === 'rejected') {
      setError(errorText(text.reason));
      return;
    }
    const fresh = (b: Block) => {
      const mine = marks.current.get(b.id);
      return mine && mine.savedAt > start ? { ...b, to_do: { ...b.to_do!, checked: mine.value } } : b;
    };
    setPage({ ...text.value, blocks: blocks.status === 'fulfilled' ? blocks.value.map(fresh) : null });
    setError('');
  }, [client, pageId]);
  useEffect(() => void load(), [load]);

  const todos = page?.blocks?.filter((b) => b.type === 'to_do') ?? [];
  const done = todos.filter((b) => b.to_do!.checked).length;

  const mark = (id: string, checked: boolean) => {
    const set = (value: boolean) =>
      setPage((p) => p && { ...p, blocks: p.blocks && p.blocks.map((b) => (b.id === id ? { ...b, to_do: { ...b.to_do!, checked: value } } : b)) });
    set(checked);
    marks.current.set(id, { value: checked, savedAt: Infinity });
    setBusy((ids) => [...ids, id]);
    client
      .setChecked(id, checked)
      .then(() => void marks.current.set(id, { value: checked, savedAt: ++clock.current }))
      .catch((err) => {
        marks.current.delete(id);
        set(!checked);
        notify(`No se guardó la casilla. ${errorText(err)}`);
        // Si solo se perdió la respuesta, al releer se ve lo que quedó en Notion.
        void load();
      })
      .finally(() => setBusy((ids) => ids.filter((x) => x !== id)));
  };

  const files = page?.blocks?.flatMap((b) => {
    const ref = b.file ?? b.pdf;
    const url = ref?.file?.url ?? ref?.external?.url;
    return url ? [{ id: b.id, url, name: ref?.name || (b.pdf ? 'Documento PDF' : 'Archivo') }] : [];
  }) ?? [];

  const remove = (file: { id: string; name: string }) => {
    if (!window.confirm(`¿Quitar "${file.name}" de la página? Va a la papelera de Notion.`)) return;
    client.deleteBlock(file.id).then(load, (err) => notify(`No se quitó. ${errorText(err)}`));
  };

  const lines = page ? (page.blocks ? withoutTodos(page.markdown) : page.markdown).split('\n').filter((l) => l.trim()) : [];
  // En una tarea, el primer párrafo es la descripción y el resto son las notas.
  const description = !note && lines[0] && !/^\s*(#|[-*] |\d+\. |!\[|<(?!span))/.test(lines[0]) ? lines[0] : null;
  const rest = description ? lines.slice(1) : lines;
  const audios = page?.blocks?.flatMap((b) => {
    const url = b.audio?.file?.url ?? b.audio?.external?.url;
    return url ? [<audio key={b.id} controls preload="none" src={url} />] : [];
  }) ?? [];
  const body = (
    <>
      {audios}
      {rest.map((line, i) => (
        <Line key={i} raw={line} />
      ))}
    </>
  );
  const canAdd = !!page && !page.truncated;

  return (
    <>
      {description && (
        <div className="r-description">
          <Line raw={description} />
        </div>
      )}
      {!note && middle}
      {error && (
        <p className="n-banner">
          No se pudo leer el contenido. {error}{' '}
          <button type="button" className="btn" onClick={() => void load()}>
            Reintentar
          </button>
        </p>
      )}
      {!page && !error && <p className="n-meta">Leyendo contenido…</p>}
      {page && (
        <>
          {!page.blocks && (
            <p className="n-banner">
              No se pudo leer el checklist.{' '}
              <button type="button" className="btn" onClick={() => void load()}>
                Reintentar
              </button>
            </p>
          )}

          {note && (canAdd ? (
            <Composer pageId={pageId} before={page.markdown} actions={actions} onDone={load}>
              {body}
            </Composer>
          ) : (
            <div className="r-doc">{body}</div>
          ))}

          {page.blocks && (todos.length > 0 || adding === 'to_do') && (
            <section className="n-content" aria-label="Checklist">
              <div className="n-section">
                <h3>Checklist</h3>
                {todos.length > 0 && (
                  <span className="n-meta">
                    {done} / {todos.length}
                  </span>
                )}
              </div>
              <ul className="n-list">
                {todos.map((b) => {
                  const text = b.to_do!.rich_text.map((t) => t.plain_text).join('');
                  const checked = b.to_do!.checked;
                  return (
                    <li key={b.id}>
                      <button
                        type="button"
                        className={`r-circle ${checked ? 'on' : ''}`}
                        aria-label={`${checked ? 'Desmarcar' : 'Marcar'} ${text}`}
                        aria-pressed={checked}
                        disabled={busy.includes(b.id)}
                        onClick={() => mark(b.id, !checked)}
                      >
                        {checked && <Icon name="check" size={14} color="#fff" />}
                      </button>
                      <button type="button" className={`n-row n-todo ${checked ? 'n-done' : ''}`} disabled={busy.includes(b.id)} onClick={() => mark(b.id, !checked)}>
                        {text}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {adding === 'to_do' && canAdd && <Append pageId={pageId} type="to_do" before={page.markdown} label="Agregar paso" actions={actions} onDone={load} />}
            </section>
          )}

          {!note && (rest.length > 0 || audios.length > 0 || adding === 'paragraph') && (
            <section className="n-content" aria-label="Notas">
              <div className="n-section">
                <h3>Notas</h3>
              </div>
              {(rest.length > 0 || audios.length > 0) && (
                <div className="r-bluebox">
                  <Icon name="clip" size={20} />
                  <div>{body}</div>
                </div>
              )}
              {adding === 'paragraph' && canAdd && <Append pageId={pageId} type="paragraph" before={page.markdown} label="Agregar nota" actions={actions} onDone={load} />}
            </section>
          )}

          {note && middle}

          {(files.length > 0 || (note && canAdd)) && (
            <section className="r-files">
              <h3>Adjuntos ({files.length})</h3>
              {files.map((f) => (
                <div className="r-file" key={f.id}>
                  <a href={f.url} target="_blank" rel="noreferrer">
                    <Icon name="clip" size={22} /> <span>{f.name}</span>
                  </a>
                  <button type="button" className="r-icon" aria-label={`Quitar ${f.name}`} onClick={() => remove(f)}>
                    <Icon name="x" size={18} />
                  </button>
                </div>
              ))}
              {note && canAdd && (
                <label className="r-attach">
                  <Icon name="plus" size={18} /> Adjuntar archivo
                  <input
                    type="file"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void attach(actions, pageId, file, 'file').then(load);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}
            </section>
          )}
          {page.truncated && <p className="n-banner">La página no llegó completa: mírala en Notion.</p>}
        </>
      )}
    </>
  );
}
