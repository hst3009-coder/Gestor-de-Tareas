// El editor de la nota: lo nuevo se escribe con formato y se agrega al final de la página.
// Lo que ya está escrito en Notion no se toca.

import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type ReactNode } from 'react';
import { appendSafe, UncertainAppend } from '../notion/content';
import { lineText, parseEditor, TODO_MARK, toRichBlocks } from '../notion/rich';
import { Icon } from '../ui/icons';
import { errorText, type Actions } from './context';
import { attach } from './upload';

/** Sin quitarle el foco al texto, para que se aplique donde está el cursor. */
export const command = (name: string, value?: string) => {
  const editor = document.querySelector<HTMLElement>('.r-editor');
  if (editor && !editor.contains(document.activeElement)) editor.focus();
  document.execCommand?.(name, false, value);
};

const TOOLS = [
  { name: 'bold', label: 'Negrita', face: <b>B</b> },
  { name: 'italic', label: 'Cursiva', face: <i>I</i> },
  { name: 'underline', label: 'Subrayado', face: <u>U</u> },
  null,
  { name: 'insertUnorderedList', label: 'Viñetas', face: <Icon name="bullets" size={22} /> },
  { name: 'insertOrderedList', label: 'Lista numerada', face: <Icon name="numbers" size={22} /> },
  { name: 'todo', label: 'Casilla', face: <Icon name="list" size={22} /> },
];

interface Props {
  pageId: string;
  before: string;
  actions: Actions;
  onDone: () => Promise<void>;
  /** Lo ya escrito, que va entre la barra y la zona de escribir. */
  children: ReactNode;
}

export function Composer({ pageId, before, actions, onDone, children }: Props) {
  const key = `editor:${pageId}`;
  const editor = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  // El borrador vuelve si se salió sin guardar. Se escribe directo para no mover el cursor.
  useEffect(() => {
    if (editor.current) editor.current.innerHTML = localStorage.getItem(key) ?? '';
  }, [key]);

  const remember = () => {
    const el = editor.current!;
    if (el.textContent?.trim()) localStorage.setItem(key, el.innerHTML);
    else localStorage.removeItem(key);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const el = editor.current!;
    const lines = parseEditor(el);
    if (!lines.length || saving) return;
    setSaving(true);
    const html = el.innerHTML;
    // Un envío sin confirmar se recuerda aunque se cierre la nota, para no repetirlo.
    const unsure = JSON.parse(localStorage.getItem(`${key}:pending`) ?? 'null') as { html: string; before: string } | null;
    const retry = unsure?.html === html;
    const since = retry ? unsure.before : before;
    // Se anota antes de enviar, por si la app se cierra a medias.
    localStorage.setItem(`${key}:pending`, JSON.stringify({ html, before: since }));
    try {
      await appendSafe(actions.client, pageId, toRichBlocks(lines), lineText(lines[lines.length - 1]), since, retry);
      localStorage.removeItem(`${key}:pending`);
      el.innerHTML = '';
      localStorage.removeItem(key);
      setFailed(null);
      await onDone();
    } catch (err) {
      if (!(err instanceof UncertainAppend) && !retry) localStorage.removeItem(`${key}:pending`);
      setFailed(errorText(err));
    }
    setSaving(false);
  };

  // Solo texto: lo pegado desde otra app no trae código ni estilos.
  const paste = (e: ClipboardEvent) => {
    e.preventDefault();
    command('insertText', e.clipboardData.getData('text/plain'));
  };

  return (
    <form className="r-doc" onSubmit={submit}>
      <div className="r-toolbar" role="toolbar" aria-label="Formato">
        {TOOLS.map((t, i) =>
          t ? (
            <button type="button" key={t.name} aria-label={t.label} onMouseDown={(e) => e.preventDefault()} onClick={() => (t.name === 'todo' ? command('insertText', TODO_MARK) : command(t.name))}>
              {t.face}
            </button>
          ) : (
            <span key={i} className="r-sep" />
          ),
        )}
        <button type="button" className="r-push" aria-label="Insertar imagen" onClick={() => image.current?.click()}>
          <Icon name="image" size={22} />
        </button>
        <input
          ref={image}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void attach(actions, pageId, file, 'image').then(onDone);
            e.target.value = '';
          }}
        />
      </div>
      {children}
      {failed && <p className="n-banner">No se confirmó. {failed}</p>}
      <div ref={editor} className="r-editor" contentEditable={!saving} role="textbox" aria-multiline="true" aria-label="Escribir" data-placeholder="Escribe aquí…" onInput={remember} onPaste={paste} />
    </form>
  );
}
