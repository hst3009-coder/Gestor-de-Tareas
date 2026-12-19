import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Block } from '../notion/client';
import { appendLines, UncertainAppend, withoutTodos, type LineType } from '../notion/content';
import { Icon } from '../ui/icons';
import { errorText, type Actions } from './context';

/** Texto de una línea, con los enlaces web como enlaces. */
function inline(text: string): ReactNode[] {
  return text.split(/(\[[^\]]*\]\(https?:\/\/[^)\s]+\))/).map((part, i) => {
    const link = part.match(/^\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
    return link ? (
      <a key={i} href={link[2]} target="_blank" rel="noreferrer">
        {link[1]}
      </a>
    ) : (
      part.replace(/\*\*|`/g, '').replace(/\\(.)/g, '$1')
    );
  });
}

function Line({ raw }: { raw: string }) {
  const image = raw.trim().match(/^!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/);
  if (image) return <img src={image[1]} alt="" />;
  if (/<unknown\b/.test(raw)) return <p className="n-meta">[Contenido que solo se ve en Notion]</p>;
  const clean = raw.replace(/<\/?[a-z][^>]*>/gi, '').trim();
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

export function PageContent({ pageId, actions, note }: { pageId: string; actions: Actions; note?: boolean }) {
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

  return (
    <>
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
          {page.blocks && (!note || todos.length > 0) && <section className="n-content" aria-label="Checklist">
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
            {/* Una página cortada no permite confirmar lo agregado: se hace en Notion. */}
            {!page.truncated && <Append pageId={pageId} type="to_do" before={page.markdown} label="Agregar paso" actions={actions} onDone={load} />}
          </section>}
          {/* En una nota sin pasos solo se ofrece empezar el checklist. */}
          {page.blocks && note && todos.length === 0 && !page.truncated && (
            <Append pageId={pageId} type="to_do" before={page.markdown} label="Agregar paso" actions={actions} onDone={load} />
          )}
          <section className={`n-content ${note ? 'r-doc' : ''}`} aria-label="Notas">
            {!note && (
              <div className="n-section">
                <h3>Notas</h3>
              </div>
            )}
            <div className={note ? '' : 'r-bluebox'}>
              {!note && <Icon name="clip" size={20} />}
              <div>
            {page.blocks?.map((b) => {
              const url = b.audio?.file?.url ?? b.audio?.external?.url;
              return url ? <audio key={b.id} controls preload="none" src={url} /> : null;
            })}
            {(page.blocks ? withoutTodos(page.markdown) : page.markdown)
              .split('\n')
              .map((line, i) => (
                <Line key={i} raw={line} />
              ))}
              </div>
            </div>
            {files.length > 0 && (
              <div className="r-files">
                <h3>Adjuntos ({files.length})</h3>
                {files.map((f) => (
                  <a key={f.id} href={f.url} target="_blank" rel="noreferrer">
                    <Icon name="clip" size={20} /> {f.name}
                  </a>
                ))}
              </div>
            )}
            {page.truncated && <p className="n-banner">La página no llegó completa: mírala en Notion.</p>}
            {!page.truncated && <Append pageId={pageId} type="paragraph" before={page.markdown} label="Agregar nota" actions={actions} onDone={load} />}
          </section>
        </>
      )}
    </>
  );
}
