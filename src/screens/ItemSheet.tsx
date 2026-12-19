import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { isPlainText, localDay, localTime, moveDate, patch, type NotionSchema, type PropertyPatch, type PropertyValue, type SchemaProperty } from '../notion/model';
import { isOpen, type Item } from '../notion/sources';
import { trash, write } from '../notion/store';
import { complete } from './actions';
import { errorText, type Actions } from './context';
import { Icon } from '../ui/icons';
import { noteLook } from './look';
import { friendlyDate } from '../domain/dates';
import { PageContent } from './PageContent';
import { command } from './Composer';
import { OPTIONS, setReminder, useReminders } from './reminders';
import type { LineType } from '../notion/content';
import { Sheet } from './Sheet';

const EDITABLE = ['title', 'rich_text', 'select', 'status', 'multi_select', 'date', 'checkbox', 'number', 'url'];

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
  if (type === 'number') {
    return (
      <input
        type="number"
        value={text}
        onFocus={() => (base.current = current)}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const before = base.current;
          base.current = null;
          if (text === before) setText(current);
          else if (text !== current) onSave(text);
        }}
      />
    );
  }
  return (
    <textarea
      rows={1}
      data-type={type}
      value={text}
      onFocus={() => (base.current = current)}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const before = base.current;
        base.current = null;
        if (text === before) setText(current);
        else if (text !== current) onSave(text);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        e.currentTarget.blur();
      }}
    />
  );
}

function MultiSelect({ names, options, onSave }: { names: string[]; options: { name: string }[]; onSave: (change: PropertyPatch) => void }) {
  const [chosen, setChosen] = useState(names);
  const latest = useRef(names);
  const key = JSON.stringify(names);
  useEffect(() => {
    latest.current = JSON.parse(key) as string[];
    setChosen(latest.current);
  }, [key]);
  const toggle = (name: string) => {
    latest.current = latest.current.includes(name) ? latest.current.filter((n) => n !== name) : [...latest.current, name];
    setChosen(latest.current);
    onSave(patch.multi(latest.current));
  };
  return (
    <span className="r-multi">
      {options.map((o) => (
        <button type="button" key={o.name} className={chosen.includes(o.name) ? 'on' : ''} aria-pressed={chosen.includes(o.name)} onClick={() => toggle(o.name)}>
          {o.name}
        </button>
      ))}
    </span>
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
        <span aria-hidden="true">
          {value.date ? [friendlyDate(localDay(value.date.start)), localTime(value.date.start)].filter(Boolean).join(', ') : 'Sin fecha'}
        </span>
        <input
          type="date"
          value={value.date ? localDay(value.date.start) : ''}
          onChange={(e) => e.target.value >= '1900' && onSave(patch.date(moveDate(value.date, e.target.value)))}
        />
        {value.date && (
          <button type="button" aria-label="Quitar fecha" onClick={() => onSave(patch.date(null))}>
            ×
          </button>
        )}
      </span>
    );
  }
  if (value.type === 'multi_select') {
    return <MultiSelect names={value.multi_select?.map((o) => o.name) ?? []} options={schema.multi_select?.options ?? []} onSave={onSave} />;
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

const PROP_ICON: Record<string, string> = { date: 'calendar', select: 'tag', status: 'checkCircle', checkbox: 'checkbox', url: 'link', number: 'hash', relation: 'briefcase' };

interface Props {
  item: Item;
  schema: NotionSchema;
  titles: Map<string, string>;
  /** Para elegir el proyecto. */
  projects: { id: string; title: string }[];
  /** En una nota: las tareas de su mismo proyecto. */
  related: Item[];
  taskSchema?: NotionSchema;
  actions: Actions;
  onClose: () => void;
  onOpen: (id: string) => void;
}

export function ItemSheet({ item, schema, titles, projects, related, taskSchema, actions, onClose, onOpen }: Props) {
  const { client, notify } = actions;
  const id = item.page.id;
  const note = item.source.kind === 'nota';
  const [menu, setMenu] = useState(false);
  const [adding, setAdding] = useState<LineType | null>(null);
  const reminder = useReminders()[id];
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
  const saveText = (name: string) => (change: PropertyPatch) => {
    const parts = (change.title ?? change.rich_text) as { text: { content: string } }[] | undefined;
    save(name, change, parts?.map((t) => t.text.content).join(''));
  };

  const remove = () => {
    if (!window.confirm(`¿Mandar "${item.title}" a la papelera de Notion?`)) return;
    trash(client, id).then(onClose, (err) => notify(`No se borró. ${errorText(err)}`));
  };

  /** Guarda lo que quede a medio escribir; si hay algo en una caja de agregar, lo envía y no cierra. */
  const done = (e: MouseEvent<HTMLButtonElement>) => {
    (document.activeElement as HTMLElement | null)?.blur();
    const page = e.currentTarget.closest('.r-page');
    const unsent = [...(page?.querySelectorAll('form') ?? [])].filter((f) =>
      (f.querySelector('[contenteditable]')?.textContent ?? f.querySelector<HTMLInputElement>('input:not([type=file]), textarea')?.value ?? '').trim(),
    );
    if (unsent.length) unsent.forEach((f) => f.requestSubmit());
    else onClose();
  };

  const canComplete = !!(item.source.statusProp || item.source.checkboxProp) && isOpen(item.source, item.page, schema);
  const entries = Object.entries(item.page.properties);
  const titleEntry = entries.find(([, v]) => v.type === 'title');
  const priority = item.page.properties['Prioridad'];

  const control = (name: string, value: PropertyValue) => {
    const prop = schema.properties[name];
    if (value.type === 'relation' && name === 'Proyecto' && projects.length) {
      const ids = ((value as unknown as { relation?: { id: string }[] }).relation ?? []).map((r) => r.id);
      // Con más de uno, o uno que no está en la copia, se muestra sin permitir reemplazarlo.
      if (ids.length <= 1 && ids.every((x) => projects.some((p) => p.id === x))) {
        return (
          <select aria-label={name} value={ids[0] ?? ''} onChange={(e) => save(name, patch.relation(e.target.value ? [e.target.value] : []))}>
            <option value="">—</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        );
      }
    }
    const formatted = (value.type === 'title' || value.type === 'rich_text') && !isPlainText(value.title ?? value.rich_text);
    if (prop && EDITABLE.includes(value.type) && !formatted) return <Field value={value} schema={prop} onSave={saveText(name)} />;
    const shown = readOnlyText(value, titles);
    if (!shown) return null;
    return (
      <span className="n-readonly">
        {shown}
        {formatted && <small> Tiene formato: edítalo en Notion.</small>}
      </span>
    );
  };

  const title = titleEntry && (
    <div className={note ? 'r-notetitle' : 'r-bigtitle'}>
      {note && <span aria-hidden="true">{noteLook(item.tag ?? undefined).emoji}</span>}
      {control(titleEntry[0], titleEntry[1])}
    </div>
  );

  const remind = (value: string) => {
    setReminder(id, value === '' ? null : Number(value)).then(
      (ok) => {
        if (!ok) notify('Activa las notificaciones de esta app en los ajustes del teléfono.');
      },
      () => notify('No se pudo programar el aviso.'),
    );
    if (value !== '' && !item.page.properties[item.source.dateProp]?.date) notify('Ponle fecha para que te avise.');
  };

  const links = (
    <>
      {item.page.url && (
        <a href={item.page.url} target="_blank" rel="noreferrer">
          Ver en Notion
        </a>
      )}
      {item.page.properties['URL']?.url?.startsWith('http') && (
        <a href={item.page.properties['URL'].url} target="_blank" rel="noreferrer">
          Abrir enlace
        </a>
      )}
      <button type="button" onClick={remove}>
        Borrar
      </button>
    </>
  );

  const entriesShown = entries.filter(([name, v]) => v.type !== 'title' && !(note && (name === 'Tipo' || name === 'Proyecto')) && (name !== 'Prioridad' || item.source.kind === 'fila'));
  // Estado y Área no están en el diseño: se cambian desde el menú.
  // En una base cualquiera se ven todas sus columnas.
  const inMenu = ([name, v]: [string, PropertyValue]) => !note && item.source.kind !== 'fila' && (v.type === 'status' || name === 'Área' || name === 'Estado');
  const rows = entriesShown.filter((e) => !inMenu(e));
  // Fecha primero y proyecto al final, con el recordatorio en medio.
  const rank = ([name, v]: [string, PropertyValue]) => (v.type === 'date' ? 0 : name === 'Proyecto' ? 2 : 3);
  rows.sort((x, y) => rank(x) - rank(y));

  const row = ([name, value]: [string, PropertyValue]) => {
    const content = control(name, value);
    if (!content) return null;
    return (
      <label className={`r-prop ${name === 'Proyecto' ? 'project' : ''}`} key={name}>
        <Icon name={name === 'Recordatorio' ? 'bell' : (PROP_ICON[value.type] ?? 'text')} size={24} />
        <span>{name === 'Fecha límite' ? 'Fecha' : name}</span>
        {content}
        <Icon name="chevronRight" size={16} />
      </label>
    );
  };

  const reminderRow = !note && entries.some(([name]) => name === item.source.dateProp) && (
    <label className="r-prop">
      <Icon name="bell" size={24} />
      <span>Recordatorio</span>
      <select aria-label="Recordatorio" value={reminder ?? ''} onChange={(e) => remind(e.target.value)}>
        <option value="">Sin aviso</option>
        {OPTIONS.map((o) => (
          <option key={o.minutes} value={o.minutes}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="chevronRight" size={16} />
    </label>
  );

  const properties = (
    <div>
      {rows.filter((e) => rank(e) === 0).map(row)}
      {reminderRow}
      {rows.filter((e) => rank(e) > 0).map(row)}
    </div>
  );

  const relatedList = related.length > 0 && (
    <section>
      <div className="r-section">
        <h2 className="small">Tareas relacionadas</h2>
      </div>
      <ul className="r-list r-related">
        {related.map((t) => {
          const open = !!taskSchema && isOpen(t.source, t.page, taskSchema);
          return (
            <li key={t.page.id} className="r-line">
              {open ? (
                <button type="button" className="r-circle" aria-label={`Completar ${t.title}`} onClick={() => complete(actions, t, taskSchema!)} />
              ) : (
                <span className="r-circle on">
                  <Icon name="check" size={14} color="#fff" />
                </span>
              )}
              <button type="button" onClick={() => onOpen(t.page.id)}>
                <span className="r-title">{t.title || 'Sin título'}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );

  const tools = (
    <span className="r-tools">
      {note ? (
        <>
          <button type="button" className="r-icon" aria-label="Deshacer" onMouseDown={(e) => e.preventDefault()} onClick={() => command('undo')}>
            <Icon name="undo" size={26} />
          </button>
          <button type="button" className="r-icon" aria-label="Rehacer" onMouseDown={(e) => e.preventDefault()} onClick={() => command('redo')}>
            <Icon name="redo" size={26} />
          </button>
          <button type="button" className="r-save" onClick={done}>
            Guardar
          </button>
        </>
      ) : (
        <>
          {canComplete && (
            <button
              type="button"
              className="r-icon"
              aria-label="Marcar como terminado"
              onClick={() => {
                complete(actions, item, schema);
                onClose();
              }}
            >
              <Icon name="checkCircle" size={28} />
            </button>
          )}
          <button type="button" className="r-icon" aria-label="Más opciones" aria-expanded={menu} onClick={() => setMenu(!menu)}>
            <Icon name="more" size={28} stroke={3.4} />
          </button>
        </>
      )}
      {menu && (
        <span className="r-menu">
          {entriesShown.filter(inMenu).map(([name, value]) => (
            <label key={name}>
              <span>{name}</span>
              {control(name, value)}
            </label>
          ))}
          <button
            type="button"
            onClick={() => {
              setAdding('to_do');
              setMenu(false);
            }}
          >
            Agregar paso
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding('paragraph');
              setMenu(false);
            }}
          >
            Agregar nota
          </button>
          {links}
        </span>
      )}
    </span>
  );

  return (
    <Sheet full title={item.page.properties['Lista']?.select?.name ?? item.source.label} onClose={onClose} tools={tools}>
      {!note && item.source.kind !== 'fila' && priority && schema.properties['Prioridad']?.select && (
        <label className={`r-pill pick p-${(item.priority ?? 'ninguna').toLowerCase()}`}>
          <i className="dot" />
          {item.priority ?? 'Prioridad'}
          <select aria-label="Prioridad" value={item.priority ?? ''} onChange={(e) => save('Prioridad', patch.select(e.target.value || null))}>
            <option value="">—</option>
            {schema.properties['Prioridad'].select.options.map((o) => (
              <option key={o.name}>{o.name}</option>
            ))}
          </select>
        </label>
      )}
      {title}
      {Object.entries(drafts).map(([name, text]) => (
        <p className="n-banner" key={name}>
          No se guardó {name}: "{text}".{' '}
          <button type="button" className="btn" onClick={() => save(name, item.page.properties[name].type === 'title' ? patch.title(text) : patch.text(text), text)}>
            Guardar ahora
          </button>
        </p>
      ))}
      {note && rows.map(row)}

      <PageContent pageId={id} actions={actions} note={note} adding={adding} middle={note ? relatedList : properties} />

      {note ? (
        <>
          <section>
            <div className="r-section">
              <h2 className="small">Etiquetas</h2>
            </div>
            <div className="r-tags">
              {['Proyecto', 'Tipo'].map((name) => {
                const value = item.page.properties[name];
                return value ? (
                  <label key={name} className={name === 'Tipo' ? 'purple' : 'blue'}>
                    <Icon name={name === 'Tipo' ? 'tag' : 'briefcase'} size={16} />
                    {control(name, value)}
                  </label>
                ) : null;
              })}
            </div>
          </section>
          <div className="r-links">{links}</div>
        </>
      ) : (
        <button type="button" className="r-cta" onClick={done}>
          Guardar cambios
        </button>
      )}
    </Sheet>
  );
}
