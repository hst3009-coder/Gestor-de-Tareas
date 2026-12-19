import { useState } from 'react';
import { todayISO } from '../domain/dates';
import { patch, type NotionSchema, type PropertyPatch } from '../notion/model';
import { EVENTS_ID, NOTES_ID, type Item } from '../notion/sources';
import { create } from '../notion/store';
import { Logo } from '../ui/art';
import { ColorIcon } from '../ui/color';
import { Icon } from '../ui/icons';
import { errorText, type Actions } from './context';
import { iconFor, inboxLook } from './look';
import { VoiceNotes } from './VoiceNotes';

interface Props {
  /** Lo abierto que todavía no tiene fecha. */
  inbox: Item[];
  noteSchema?: NotionSchema;
  eventSchema?: NotionSchema;
  actions: Actions;
  onOpen: (id: string) => void;
  onTask: (title: string, clear: () => void) => void;
  onAll: () => void;
  onBell: () => void;
}

const titleProp = (schema: NotionSchema) => Object.keys(schema.properties).find((k) => schema.properties[k].type === 'title')!;

export function CaptureScreen({ inbox, noteSchema, eventSchema, actions, onOpen, onTask, onAll, onBell }: Props) {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async (ds: string, schema: NotionSchema, props: Record<string, PropertyPatch>, what: string) => {
    const title = text.trim();
    if (!title) return actions.notify(`Escribe arriba el texto de ${what}.`);
    if (saving) return;
    setSaving(true);
    try {
      const page = await create(actions.client, ds, titleProp(schema), title, props);
      setText('');
      actions.notify(`Guardado: ${title}`);
      onOpen(page.id);
    } catch (err) {
      actions.notify(`No se pudo guardar. ${errorText(err)}`);
    }
    setSaving(false);
  };

  return (
    <>
      <header className="r-brand">
        <Logo />
        <div>
          <h1>Gestor de Tareas</h1>
          <p>Piensa. Organiza. Avanza.</p>
        </div>
        <button type="button" className="r-icon" aria-label="Recordatorios" onClick={onBell}>
          <Icon name="bell" size={26} />
        </button>
      </header>

      <section className="r-capture">
        <h2>Captura rápida</h2>
        <input className="r-input" aria-label="Captura rápida" placeholder="Escribe una idea, tarea o nota..." value={text} onChange={(e) => setText(e.target.value)} />
        <div className="r-kinds">
          <button type="button" onClick={() => onTask(text.trim(), () => setText(''))}>
            <span>
              <ColorIcon name="check" size={30} />
            </span>
            Tarea
          </button>
          <button type="button" disabled={!noteSchema || saving} onClick={() => noteSchema && void save(NOTES_ID, noteSchema, {}, 'la nota')}>
            <span>
              <ColorIcon name="note" size={30} />
            </span>
            Nota
          </button>
          <button
            type="button"
            disabled={!eventSchema || saving}
            onClick={() => eventSchema && void save(EVENTS_ID, eventSchema, { Fecha: patch.date({ start: todayISO(), end: null }) }, 'el evento')}
          >
            <span>
              <ColorIcon name="calendar" size={30} />
            </span>
            Evento
          </button>
          {noteSchema && <VoiceNotes schema={noteSchema} actions={actions} />}
        </div>
      </section>

      <div className="r-section">
        <h2>
          Inbox <span className="r-count">{inbox.length}</span>
        </h2>
        <button type="button" onClick={onAll}>
          Ver todo <Icon name="chevronRight" size={14} />
        </button>
      </div>
      <ul className="r-list">
        {inbox.slice(0, 6).map((item) => (
          <li key={item.page.id} className="r-line">
            <span className="r-line-icon">
              {inboxLook(item.title) ? <ColorIcon name={inboxLook(item.title)!} size={24} /> : <Icon name={iconFor(item.title, 'bulb')} size={22} />}
            </span>
            <button type="button" onClick={() => onOpen(item.page.id)}>
              <span className="r-title">{item.title || 'Sin título'}</span>
            </button>
          </li>
        ))}
      </ul>
      {inbox.length === 0 && <p className="empty">Nada sin fecha.</p>}
    </>
  );
}
