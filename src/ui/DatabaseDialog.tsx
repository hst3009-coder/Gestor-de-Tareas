import { useState } from 'react';
import * as repo from '../data/repo';
import { chipColors, COLOR_NAMES } from '../domain/colors';
import { newId } from '../domain/ids';
import type { Color, Database, DatabaseRoles, ID, Property } from '../domain/types';
import { COLORS } from '../domain/types';
import { Dialog } from './Dialog';
import type { Workspace } from './hooks';
import { Icon } from './icons';
import { useDark } from './theme-context';

type Template = 'empty' | 'tasks' | 'todo';

export function ColorSwatches({ value, onChange }: { value: Color; onChange: (c: Color) => void }) {
  const dark = useDark();
  return (
    <div className="swatches" role="radiogroup" aria-label="Color">
      {COLORS.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value === c}
          aria-label={COLOR_NAMES[c]}
          className={`swatch ${value === c ? 'on' : ''}`}
          style={{ background: chipColors(c, dark).dot }}
          onClick={() => onChange(c)}
        />
      ))}
    </div>
  );
}

/** Crear una base de datos (vacía o desde una plantilla) o cambiar sus ajustes. */
export function DatabaseDialog({
  ws,
  database,
  defaultSpaceId = null,
  onClose,
  onCreated,
  onDeleted,
}: {
  ws: Workspace;
  database?: Database;
  defaultSpaceId?: ID | null;
  onClose: () => void;
  onCreated?: (id: ID) => void;
  onDeleted?: () => void;
}) {
  const editing = !!database;
  const [name, setName] = useState(database?.name ?? '');
  const [spaceId, setSpaceId] = useState<ID | null>(database ? database.spaceId : defaultSpaceId);
  const [color, setColor] = useState<Color>(database?.color ?? 'purple');
  const [titleLabel, setTitleLabel] = useState(database?.titleLabel ?? 'Nombre');
  const [description, setDescription] = useState(database?.description ?? '');
  const [template, setTemplate] = useState<Template>('empty');
  const [roles, setRoles] = useState<DatabaseRoles>(database?.roles ?? {});
  const dateProps = database?.properties.filter((p) => p.type === 'date') ?? [];
  const selectProps = database?.properties.filter((p) => p.type === 'select') ?? [];
  const statusProp = selectProps.find((p) => p.id === roles.statusProperty);

  const save = async () => {
    if (!name.trim()) return;
    if (editing) {
      await repo.updateDatabase(database!.id, { name: name.trim(), spaceId, color, titleLabel: titleLabel.trim() || 'Nombre', description, roles });
      onClose();
      return;
    }
    let properties: Property[] = [];
    let newRoles: DatabaseRoles = {};
    if (template === 'tasks') {
      const [status, date, todo, doing, done] = [newId(), newId(), newId(), newId(), newId()];
      properties = [
        {
          id: status,
          name: 'Estado',
          type: 'select',
          options: [
            { id: todo, name: 'Pendiente', color: 'gray' },
            { id: doing, name: 'En curso', color: 'purple' },
            { id: done, name: 'Hecha', color: 'green' },
          ],
        },
        { id: date, name: 'Fecha', type: 'date' },
      ];
      newRoles = { statusProperty: status, dateProperty: date, doneOption: done, todoOption: todo };
    }
    const id = await repo.createDatabase({
      name,
      spaceId,
      color,
      titleLabel: titleLabel.trim() || (template === 'tasks' ? 'Tarea' : template === 'todo' ? 'Lista' : 'Nombre'),
      description,
      kind: template === 'empty' ? 'custom' : template,
      properties,
    });
    if (template === 'tasks') {
      await repo.updateDatabase(id, { roles: newRoles });
      await repo.createView(id, 'board', { groupBy: newRoles.statusProperty });
      await repo.createView(id, 'calendar', { dateProperty: newRoles.dateProperty });
    }
    onCreated?.(id);
    onClose();
  };

  const remove = async () => {
    if (!database) return;
    if (!window.confirm(`¿Borrar la base «${database.name}» con todas sus filas y vistas? Las relaciones que otras bases tengan con ella también se quitan.`)) return;
    await repo.deleteDatabase(database.id);
    onDeleted?.();
    onClose();
  };

  return (
    <Dialog title={editing ? 'Ajustes de la base de datos' : 'Nueva base de datos'} onClose={onClose}>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="field">
          Nombre
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Insumos por revisar, Clientes, Gastos" />
        </label>
        {!editing && (
          <label className="field">
            Empezar con
            <select
              value={template}
              onChange={(e) => {
                const t = e.target.value as Template;
                setTemplate(t);
                setTitleLabel(t === 'tasks' ? 'Tarea' : t === 'todo' ? 'Lista' : 'Nombre');
              }}
            >
              <option value="empty">Base vacía (tú pones las columnas)</option>
              <option value="tasks">Tareas (con estado y fecha, sale en Hoy)</option>
              <option value="todo">Listas de to-do (casillas)</option>
            </select>
          </label>
        )}
        <label className="field">
          Espacio
          <select value={spaceId ?? ''} onChange={(e) => setSpaceId(e.target.value || null)}>
            <option value="">Todos los espacios</option>
            {ws.spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Nombre de la columna principal
          <input value={titleLabel} onChange={(e) => setTitleLabel(e.target.value)} />
        </label>
        <label className="field">
          Descripción
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Opcional" />
        </label>
        <div className="field">
          Color
          <ColorSwatches value={color} onChange={setColor} />
        </div>

        {editing && (
          <div className="field">
            Para Hoy, Próximas y completar
            <span className="hint">Elige qué propiedad es la fecha y cuál es el estado. Así sus filas salen en Hoy y se pueden marcar como hechas.</span>
            <select aria-label="Propiedad de fecha" value={roles.dateProperty ?? ''} onChange={(e) => setRoles({ ...roles, dateProperty: e.target.value || undefined })}>
              <option value="">Sin fecha</option>
              {dateProps.map((p) => (
                <option key={p.id} value={p.id}>
                  Fecha: {p.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Propiedad de estado"
              value={roles.statusProperty ?? ''}
              onChange={(e) => {
                const p = selectProps.find((x) => x.id === e.target.value);
                setRoles({ ...roles, statusProperty: p?.id, doneOption: p?.options?.at(-1)?.id, todoOption: p?.options?.[0]?.id });
              }}
            >
              <option value="">Sin estado</option>
              {selectProps.map((p) => (
                <option key={p.id} value={p.id}>
                  Estado: {p.name}
                </option>
              ))}
            </select>
            {statusProp && (
              <div className="row-gap">
                <select aria-label="Opción de pendiente" className="select" style={{ flex: 1 }} value={roles.todoOption ?? ''} onChange={(e) => setRoles({ ...roles, todoOption: e.target.value })}>
                  {statusProp.options?.map((o) => (
                    <option key={o.id} value={o.id}>
                      Pendiente = {o.name}
                    </option>
                  ))}
                </select>
                <select aria-label="Opción de hecha" className="select" style={{ flex: 1 }} value={roles.doneOption ?? ''} onChange={(e) => setRoles({ ...roles, doneOption: e.target.value })}>
                  {statusProp.options?.map((o) => (
                    <option key={o.id} value={o.id}>
                      Hecha = {o.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <div className="dialog-actions">
          {editing && (
            <button type="button" className="btn danger" onClick={remove} style={{ marginRight: 'auto' }}>
              <Icon name="trash" size={16} /> Borrar base
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn primary" disabled={!name.trim()}>
            {editing ? 'Guardar' : 'Crear base'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
