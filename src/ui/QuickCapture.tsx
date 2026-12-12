import { useState } from 'react';
import { parseCapture } from '../domain/capture';
import { friendlyDate, todayISO } from '../domain/dates';
import type { ID } from '../domain/types';
import { Dialog } from './Dialog';
import type { Workspace } from './hooks';
import { SpaceChip } from './PropertyValue';
import { defaultTaskDatabase, quickCreate } from './SmartPages';

/**
 * Captura rápida (Ctrl K en la PC, botón + en el celular).
 * Entiende "hoy", "mañana", "el lunes" y "#espacio" dentro del texto.
 */
export function QuickCapture({
  ws,
  spaceId,
  databaseId,
  defaultDate,
  onClose,
  onCreated,
}: {
  ws: Workspace;
  spaceId: ID | null;
  databaseId?: ID | null;
  defaultDate?: string | null;
  onClose: () => void;
  onCreated: (id: ID) => void;
}) {
  const [text, setText] = useState('');
  const fallback = defaultTaskDatabase(ws)?.id ?? ws.databases[0]?.id ?? '';
  const [dbId, setDbId] = useState<ID>(databaseId && ws.databasesById.has(databaseId) ? databaseId : fallback);
  const parsed = text.trim() ? parseCapture(text, ws.spaces, todayISO()) : null;
  const db = ws.databasesById.get(dbId);

  return (
    <Dialog title="Agregar rápido" onClose={onClose}>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        onSubmit={async (e) => {
          e.preventDefault();
          const id = await quickCreate(text, ws, { spaceId, databaseId: dbId, date: defaultDate });
          if (id) {
            onCreated(id);
            onClose();
          }
        }}
      >
        <label className="field">
          Qué hay que hacer
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="ej. pagar la luz mañana #personal"
            autoComplete="off"
          />
        </label>
        <div className="capture-preview" aria-live="polite">
          {parsed?.spaceId ? <SpaceChip ws={ws} spaceId={parsed.spaceId} /> : spaceId && <SpaceChip ws={ws} spaceId={spaceId} />}
          {(parsed?.date ?? defaultDate) && db?.roles.dateProperty && <span className="tag">{friendlyDate((parsed?.date ?? defaultDate)!)}</span>}
          {!parsed && <span>Puedes escribir “hoy”, “mañana”, “el viernes” o #espacio.</span>}
        </div>
        {ws.databases.length > 1 && (
          <label className="field">
            Guardar en
            <select value={dbId} onChange={(e) => setDbId(e.target.value)}>
              {ws.databases.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn primary" disabled={!text.trim() || !db}>
            Agregar
          </button>
        </div>
      </form>
    </Dialog>
  );
}
