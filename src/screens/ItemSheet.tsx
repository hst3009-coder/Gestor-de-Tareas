import { useEffect, useRef, useState } from 'react';
import { isPlainText, localDay, moveDate, patch, type NotionSchema, type PropertyPatch, type PropertyValue, type SchemaProperty } from '../notion/model';
import { isOpen, type Item } from '../notion/sources';
import { trash, write } from '../notion/store';
import { complete } from './actions';
import { errorText, type Actions } from './context';
import { PageContent } from './PageContent';
import { Sheet } from './Sheet';

const EDITABLE = ['title', 'rich_text', 'select', 'status', 'date', 'checkbox', 'number', 'url'];

const plain = (v: PropertyValue) => (v.title ?? v.rich_text ?? []).map((t) => t.plain_text).join('');

/** Lo que no se puede editar aquí, en texto. `null` si no hay nada que mostrar. */
function readOnlyText(v: PropertyValue, titles: Map<string, string>): string | null {
  if (v.type === 'title' || v.type === 'rich_text') return plain(v) || null;
  if (v.type === 'multi_select') return v.multi_select?.map((o) => o.name).join(', ') || null;
  const raw = (v as unknown as Record<string, unknown>)[v.type];
  if (v.type === 'relation' && Array.isArray(raw)) {
    if (!raw.length) return null;
    // Nombres si están en la copia local; si falta alguno, solo la cantidad.
    const names = raw.map((r: { id: string }) => titles.get(r.id));
    return names.every(Boolean) ? names.join(', ') : `${raw.length} relacionadas`;
  }
  if (v.type === 'formula' && raw && typeof raw === 'object') {
    const formula = raw as Record<string, unknown> & { type: string };
    const out = formula[formula.type];
    return out === null || out === undefined || typeof out === 'object' ? null : String(out);
  }
  return null;
}

function TextInput({ current, type, onSave }: { current: string; type: string; onSave: (next: string) => void }) {
  const [text, setText] = useState(current);
  /** Valor que había al entrar al campo; `null` si no tiene el foco. */
  const base = useRef<string | null>(null);
  useEffect(() => {
    if (base.current === null) setText(current);
  }, [current]);
  return (
    <input
      type={type}
      value={text}
      onFocus={() => (base.current = current)}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const before = base.current;
        base.current = null;
        if (text === before) setText(current);
        else if (text !== current) onSave(text);
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  );
}

function Field({ value, schema, onSave }: { value: PropertyValue; schema: SchemaProperty; onSave: (change: PropertyPatch) => void }) {
  const text = value.type === 'title' || value.type === 'rich_text';
  if (text || value.type === 'number' || value.type === 'url') {
    const current = text ? plain(value) : String((value.type === 'number' ? value.number : value.url) ?? '');
    const save = (next: string) => {
      if (value.type === 'title') onSave(patch.title(next));
      else if (value.type === 'rich_text') onSave(patch.text(next));
      else if (value.type === 'url') onSave(patch.url(next));
      else onSave(patch.number(next === '' ? null : Number(next)));
    };
    return <TextInput current={current} type={value.type === 'number' ? 'number' : 'text'} onSave={save} />;
  }
  if (value.type === 'checkbox') {
    return <input type="checkbox" checked={!!value.checkbox} onChange={(e) => onSave(patch.checkbox(e.target.checked))} />;
  }
  if (value.type === 'date') {
    return (
      <span className="n-date-field">
        <input
          type="date"
          value={value.date ? localDay(value.date.start) : ''}
          onChange={(e) => e.target.value >= '1900' && onSave(patch.date(moveDate(value.date, e.target.value)))}
        />
        {value.date && (
          <button type="button" className="btn" onClick={() => onSave(patch.date(null))}>
            Quitar fecha
          </button>
        )}
      </span>
    );
  }
  const options = (value.type === 'status' ? schema.status?.options : schema.select?.options) ?? [];
  const current = (value.type === 'status' ? value.status : value.select)?.name ?? '';
  return (
    <select value={current} onChange={(e) => onSave(value.type === 'status' ? patch.status(e.target.value) : patch.select(e.target.value || null))}>
      {(value.type === 'select' || !current) && (
        <option value="" disabled={value.type === 'status'}>
          —
        </option>
      )}
      {options.map((o) => (
        <option key={o.name}>{o.name}</option>
      ))}
    </select>
  );
}

interface Props {
  item: Item;
  schema: NotionSchema;
  titles: Map<string, string>;
  actions: Actions;
  onClose: () => void;
}

export function ItemSheet({ item, schema, titles, actions, onClose }: Props) {
  const { client, notify } = actions;
  const id = item.page.id;
  const draftKey = (name: string) => `draft:${id}:${name}`;
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.keys(item.page.properties).flatMap((name) => {
      const text = localStorage.getItem(draftKey(name));
      return text === null ? [] : [[name, text]];
    })),
  );
  const setDraft = (name: string, text: string | null) => {
    if (text === null) localStorage.removeItem(draftKey(name));
    else localStorage.setItem(draftKey(name), text);
    setDrafts((all) => {
      const next = { ...all };
      if (text === null) delete next[name];
      else next[name] = text;
      return next;
    });
  };

  const save = (name: string, change: PropertyPatch, typed?: string) => {
    write(client, id, { [name]: change }).then(
      () => {
        if (typed !== undefined) setDraft(name, null);
      },
      (err) => {
        // Lo escrito no se pierde: queda como borrador hasta que se guarde.
        if (typed !== undefined) setDraft(name, typed);
        notify(`No se guardó. ${errorText(err)}`);
      },
    );
  };

  const remove = () => {
    if (!window.confirm(`¿Mandar "${item.title}" a la papelera de Notion?`)) return;
    trash(client, id).then(onClose, (err) => notify(`No se borró. ${errorText(err)}`));
  };

  const entries = Object.entries(item.page.properties).sort(([, a], [, b]) => Number(b.type === 'title') - Number(a.type === 'title'));

  return (
    <Sheet title={item.page.properties['Lista']?.select?.name ?? item.source.label} onClose={onClose}>
      {item.priority && <span className={`n-pill p-${item.priority.toLowerCase()}`}>{item.priority}</span>}
      {Object.entries(drafts).map(([name, text]) => (
        <p className="n-banner" key={name}>
          No se guardó {name}: "{text}".{' '}
          <button type="button" className="btn" onClick={() => save(name, item.page.properties[name].type === 'title' ? patch.title(text) : patch.text(text), text)}>
            Guardar ahora
          </button>
        </p>
      ))}
      {entries.map(([name, value]) => {
        const prop = schema.properties[name];
        const formatted = (value.type === 'title' || value.type === 'rich_text') && !isPlainText(value.title ?? value.rich_text);
        const editable = !!prop && EDITABLE.includes(value.type) && !formatted;
        const shown = editable ? null : readOnlyText(value, titles);
        if (!editable && !shown) return null;
        return (
          <label className={`field ${value.type === 'title' ? 'n-titlefield' : 'n-prop'}`} key={name}>
            <span>{name}</span>
            {editable ? (
              <Field
                value={value}
                schema={prop}
                onSave={(change) => {
                  const parts = (change.title ?? change.rich_text) as { text: { content: string } }[] | undefined;
                  const typed = parts?.map((t) => t.text.content).join('');
                  save(name, change, typed);
                }}
              />
            ) : (
              <span className="n-readonly">
                {shown}
                {formatted && <small> Tiene formato: edítalo en Notion.</small>}
              </span>
            )}
          </label>
        );
      })}
      <PageContent pageId={id} actions={actions} />
      {(item.source.statusProp || item.source.checkboxProp) && isOpen(item.source, item.page, schema) && (
        <button
          type="button"
          className="btn primary n-wide"
          onClick={() => {
            complete(actions, item, schema);
            onClose();
          }}
        >
          Marcar como terminado
        </button>
      )}
      <div className="n-actions">
        {item.page.properties['URL']?.url?.startsWith('http') && (
          <a className="btn" href={item.page.properties['URL'].url} target="_blank" rel="noreferrer">
            Abrir enlace
          </a>
        )}
        {item.page.url && (
          <a className="btn" href={item.page.url} target="_blank" rel="noreferrer">
            Ver en Notion
          </a>
        )}
        <button type="button" className="btn danger" onClick={remove}>
          Borrar
        </button>
      </div>
    </Sheet>
  );
}
