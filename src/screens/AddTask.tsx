import { useState, type FormEvent } from 'react';
import { todayISO } from '../domain/dates';
import { patch, todoName, type NotionSchema, type PropertyPatch } from '../notion/model';
import { TASKS_ID } from '../notion/sources';
import { create } from '../notion/store';
import { errorText, type Actions } from './context';
import { Sheet } from './Sheet';

interface Props {
  schema: NotionSchema;
  actions: Actions;
  onClose: () => void;
  initialTitle?: string;
  initialDate?: string;
  onCreated?: () => void;
}

export function AddTask({ schema, actions, onClose, initialTitle = '', initialDate, onCreated }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [date, setDate] = useState(initialDate ?? todayISO());
  const [area, setArea] = useState('');
  const [priority, setPriority] = useState('');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState('');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = title.trim();
    if (!name || saving) return;
    setSaving(true);
    const props: Record<string, PropertyPatch> = { Estado: patch.status(todoName(schema.properties['Estado'])) };
    if (date) props['Fecha límite'] = patch.date({ start: date, end: null });
    if (area) props['Área'] = patch.select(area);
    if (priority) props['Prioridad'] = patch.select(priority);
    try {
      await create(actions.client, TASKS_ID, 'Tarea', name, props);
      actions.notify(`Creada: ${name}`);
      onCreated?.();
      onClose();
    } catch (err) {
      setFailed(errorText(err));
      setSaving(false);
    }
  };

  const options = (name: string) => schema.properties[name]?.select?.options ?? [];

  return (
    <Sheet title="Nueva tarea" onClose={onClose}>
      <form onSubmit={submit}>
        <label className="field">
          <span>Tarea</span>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>Fecha límite</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>Área</span>
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">—</option>
            {options('Área').map((o) => (
              <option key={o.name}>{o.name}</option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Prioridad</span>
          <select value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="">—</option>
            {options('Prioridad').map((o) => (
              <option key={o.name}>{o.name}</option>
            ))}
          </select>
        </label>
        {failed && <p className="n-banner">No se pudo crear. {failed}</p>}
        <div className="n-actions">
          <button type="submit" className="btn primary" disabled={!title.trim() || saving}>
            {saving ? 'Guardando…' : failed ? 'Reintentar' : 'Crear'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
