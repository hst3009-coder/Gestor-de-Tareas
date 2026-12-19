import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { appendLines, UncertainAppend } from '../notion/content';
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
  if (/<unknown\b/.test(raw)) return <p className="n-meta">[Contenido que solo se ve en Notion]</p>;
  const clean = raw.replace(/<\/?[a-z][^>]*>/gi, '').trim();
  if (!clean) return null;
  const heading = clean.match(/^#{1,4}\s+(.*)/);
  if (heading) return <h3>{inline(heading[1])}</h3>;
  const mark = clean.replace(/^- \[ \]\s*/, '☐ ').replace(/^- \[x\]\s*/i, '☑ ').replace(/^[-*]\s+/, '• ');
  return <p>{inline(mark)}</p>;
}

export function PageContent({ pageId, actions }: { pageId: string; actions: Actions }) {
  const { client } = actions;
  const [page, setPage] = useState<{ markdown: string; truncated: boolean } | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<{ text: string; uncertain: boolean; message: string } | null>(null);

  const load = useCallback(
    () =>
      client.pageMarkdown(pageId).then(
        (res) => {
          setPage(res);
          setError('');
        },
        (err) => setError(errorText(err)),
      ),
    [client, pageId],
  );
  useEffect(() => void load(), [load]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!page || !text.trim() || saving) return;
    setSaving(true);
    try {
      await appendLines(client, pageId, text, page.markdown, failed?.uncertain && failed.text === text);
      setText('');
      setFailed(null);
      await load();
    } catch (err) {
      setFailed({ text, uncertain: err instanceof UncertainAppend || (!!failed?.uncertain && failed.text === text), message: errorText(err) });
    }
    setSaving(false);
  };

  return (
    <section className="n-content" aria-label="Contenido">
      {error && (
        <p className="n-banner">
          No se pudo leer el contenido. {error}{' '}
          <button type="button" className="btn" onClick={() => void load()}>
            Reintentar
          </button>
        </p>
      )}
      {!page && !error && <p className="n-meta">Leyendo contenido…</p>}
      {page?.markdown.split('\n').map((line, i) => <Line key={i} raw={line} />)}
      {page?.truncated && <p className="n-banner">La página no llegó completa: mírala en Notion.</p>}
      {/* Una página cortada no permite confirmar lo agregado: se hace en Notion. */}
      {page && !page.truncated && (
        <form onSubmit={submit}>
          <label className="field">
            <span>Agregar al final</span>
            <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          {failed && <p className="n-banner">No se confirmó. {failed.message}</p>}
          <div className="n-actions">
            <button type="submit" className="btn" disabled={!text.trim() || saving}>
              {saving ? 'Guardando…' : 'Agregar'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
