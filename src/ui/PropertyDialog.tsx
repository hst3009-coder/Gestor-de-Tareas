import { useState } from 'react';
import * as repo from '../data/repo';
import { chipColors, COLOR_NAMES } from '../domain/colors';
import { newId } from '../domain/ids';
import type { Database, Property, PropertyType, RollupFn, SelectOption } from '../domain/types';
import { COLORS } from '../domain/types';
import type { Workspace } from './hooks';
import { Icon } from './icons';
import { Dialog } from './Dialog';
import { useDark } from './theme-context';

export const TYPE_LABELS: Record<PropertyType, string> = {
  text: 'Texto',
  number: 'Número',
  date: 'Fecha',
  select: 'Selección',
  multiSelect: 'Etiquetas (varias)',
  checkbox: 'Casilla',
  relation: 'Relación con otra base',
  rollup: 'Resumen de una relación',
};

const ROLLUP_LABELS: Record<RollupFn, string> = {
  checklistProgress: 'Avance de sus casillas (to-do)',
  percentChecked: 'Porcentaje con una casilla marcada',
  countChecked: 'Cuántas tienen una casilla marcada',
  count: 'Cuántas filas hay ligadas',
  sum: 'Suma de un número',
};

/** Crear o editar una propiedad de una base de datos. */
export function PropertyDialog({ ws, database, property, onClose }: { ws: Workspace; database: Database; property?: Property; onClose: () => void }) {
  const dark = useDark();
  const editing = !!property;
  const [name, setName] = useState(property?.name ?? '');
  const [type, setType] = useState<PropertyType>(property?.type ?? 'text');
  const [options, setOptions] = useState<SelectOption[]>(property?.options ?? []);
  const [newOption, setNewOption] = useState('');
  const others = ws.databases;
  const [target, setTarget] = useState(property?.relation?.databaseId ?? others.find((d) => d.id !== database.id)?.id ?? database.id);
  const [reverseName, setReverseName] = useState(database.name);
  const relations = database.properties.filter((p) => p.type === 'relation');
  const [relProp, setRelProp] = useState(property?.rollup?.relationPropertyId ?? relations[0]?.id ?? '');
  const [fn, setFn] = useState<RollupFn>(property?.rollup?.fn ?? 'checklistProgress');
  const relTargetDb = ws.databasesById.get(relations.find((r) => r.id === relProp)?.relation?.databaseId ?? '');
  const targetProps = (relTargetDb?.properties ?? []).filter((p) => (fn === 'sum' ? p.type === 'number' : p.type === 'checkbox'));
  const [targetProp, setTargetProp] = useState(property?.rollup?.targetPropertyId ?? '');
  const needsTargetProp = fn === 'sum' || fn === 'percentChecked' || fn === 'countChecked';

  const addOption = () => {
    const n = newOption.trim();
    if (!n) return;
    setOptions((o) => [...o, { id: newId(), name: n, color: COLORS[o.length % COLORS.length] }]);
    setNewOption('');
  };

  const valid =
    name.trim() &&
    (type !== 'rollup' || (relProp && (!needsTargetProp || targetProp || targetProps[0]))) &&
    (type !== 'relation' || target);

  const save = async () => {
    if (!valid) return;
    const opts = type === 'select' || type === 'multiSelect' ? { options } : {};
    if (editing) {
      const patch: Partial<Property> = { name: name.trim(), ...opts };
      if (type === 'rollup') patch.rollup = { relationPropertyId: relProp, fn, targetPropertyId: needsTargetProp ? targetProp || targetProps[0]?.id : undefined };
      await repo.updateProperty(database.id, property!.id, patch);
    } else {
      const base: Omit<Property, 'id'> = { name: name.trim(), type, ...opts };
      if (type === 'relation') base.relation = { databaseId: target };
      if (type === 'rollup') base.rollup = { relationPropertyId: relProp, fn, targetPropertyId: needsTargetProp ? targetProp || targetProps[0]?.id : undefined };
      await repo.addProperty(database.id, base, reverseName);
    }
    onClose();
  };

  const remove = async () => {
    if (!property) return;
    const extra = property.type === 'relation' && property.relation?.reversePropertyId ? ' También se borra la relación de vuelta en la otra base.' : '';
    if (!window.confirm(`¿Borrar la propiedad «${property.name}» y sus valores?${extra}`)) return;
    await repo.deleteProperty(database.id, property.id);
    onClose();
  };

  const roleNote =
    property && (database.roles.statusProperty === property.id || database.roles.dateProperty === property.id)
      ? 'Esta propiedad se usa para Hoy, Próximas y para completar tareas.'
      : null;

  return (
    <Dialog title={editing ? 'Editar propiedad' : 'Nueva propiedad'} onClose={onClose}>
      <form
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label className="field">
          Nombre
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Prioridad, Monto, Responsable" />
        </label>
        <label className="field">
          Tipo
          <select value={type} disabled={editing} onChange={(e) => setType(e.target.value as PropertyType)}>
            {(Object.keys(TYPE_LABELS) as PropertyType[]).map((t) => (
              <option key={t} value={t} disabled={t === 'rollup' && relations.length === 0}>
                {TYPE_LABELS[t]}
                {t === 'rollup' && relations.length === 0 ? ' (primero agrega una relación)' : ''}
              </option>
            ))}
          </select>
        </label>
        {roleNote && <span className="hint">{roleNote}</span>}

        {(type === 'select' || type === 'multiSelect') && (
          <div className="field">
            Opciones
            {options.map((o, i) => {
              const c = chipColors(o.color, dark);
              return (
                <div key={o.id} className="row-gap">
                  <input
                    className="input"
                    style={{ flex: 1, background: c.bg, color: c.fg, fontWeight: 600 }}
                    value={o.name}
                    aria-label={`Opción ${i + 1}`}
                    onChange={(e) => setOptions((all) => all.map((x) => (x.id === o.id ? { ...x, name: e.target.value } : x)))}
                  />
                  <select
                    className="select"
                    aria-label="Color"
                    value={o.color}
                    onChange={(e) => setOptions((all) => all.map((x) => (x.id === o.id ? { ...x, color: e.target.value as never } : x)))}
                  >
                    {COLORS.map((c2) => (
                      <option key={c2} value={c2}>
                        {COLOR_NAMES[c2]}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="icon-btn" aria-label={`Quitar ${o.name}`} onClick={() => setOptions((all) => all.filter((x) => x.id !== o.id))}>
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              );
            })}
            <div className="row-gap">
              <input
                className="input"
                style={{ flex: 1 }}
                value={newOption}
                placeholder="Nueva opción"
                onChange={(e) => setNewOption(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addOption();
                  }
                }}
              />
              <button type="button" className="btn" onClick={addOption}>
                Agregar
              </button>
            </div>
          </div>
        )}

        {type === 'relation' && !editing && (
          <>
            <label className="field">
              Ligar con la base
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                {others.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                    {d.id === database.id ? ' (esta misma)' : ''}
                  </option>
                ))}
              </select>
            </label>
            {target !== database.id && (
              <label className="field">
                Nombre de la relación de vuelta en {ws.databasesById.get(target)?.name}
                <input value={reverseName} onChange={(e) => setReverseName(e.target.value)} />
                <span className="hint">Así la relación se ve desde las dos bases y se mantiene sola en los dos sentidos.</span>
              </label>
            )}
          </>
        )}

        {type === 'rollup' && (
          <>
            <label className="field">
              Relación que se resume
              <select value={relProp} onChange={(e) => setRelProp(e.target.value)}>
                {relations.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Qué calcular
              <select value={fn} onChange={(e) => setFn(e.target.value as RollupFn)}>
                {(Object.keys(ROLLUP_LABELS) as RollupFn[]).map((f) => (
                  <option key={f} value={f}>
                    {ROLLUP_LABELS[f]}
                  </option>
                ))}
              </select>
            </label>
            {needsTargetProp && (
              <label className="field">
                Propiedad de {relTargetDb?.name ?? 'la otra base'}
                <select value={targetProp || targetProps[0]?.id || ''} onChange={(e) => setTargetProp(e.target.value)}>
                  {targetProps.length === 0 && <option value="">No hay propiedades de ese tipo</option>}
                  {targetProps.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}

        <div className="dialog-actions">
          {editing && (
            <button type="button" className="btn danger" onClick={remove} style={{ marginRight: 'auto' }}>
              <Icon name="trash" size={16} /> Borrar
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn primary" disabled={!valid}>
            {editing ? 'Guardar' : 'Agregar propiedad'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
