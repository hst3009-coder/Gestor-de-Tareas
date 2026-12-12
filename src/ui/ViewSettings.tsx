import { useState } from 'react';
import * as repo from '../data/repo';
import { newId } from '../domain/ids';
import { TODAY } from '../domain/query';
import type { Database, Filter, FilterOp, Property, Sort, View } from '../domain/types';
import { SPACE_PROP, TITLE_PROP } from '../domain/types';
import type { Workspace } from './hooks';
import { Icon } from './icons';
import { Popover } from './Popover';

type Kind = 'text' | 'number' | 'date' | 'select' | 'multi' | 'relation' | 'checkbox' | 'space';

interface Field {
  id: string;
  name: string;
  kind: Kind;
  prop?: Property;
}

function fieldsOf(database: Database): Field[] {
  const kinds: Record<string, Kind> = {
    text: 'text',
    number: 'number',
    date: 'date',
    select: 'select',
    multiSelect: 'multi',
    relation: 'relation',
    checkbox: 'checkbox',
  };
  return [
    { id: TITLE_PROP, name: database.titleLabel, kind: 'text' },
    { id: SPACE_PROP, name: 'Espacio', kind: 'space' },
    ...database.properties.filter((p) => p.type !== 'rollup').map((p) => ({ id: p.id, name: p.name, kind: kinds[p.type], prop: p })),
  ];
}

const OPS: Record<Kind, [FilterOp, string][]> = {
  text: [['contains', 'contiene'], ['isEmpty', 'está vacío'], ['isNotEmpty', 'no está vacío']],
  number: [['contains', 'contiene'], ['isEmpty', 'está vacío'], ['isNotEmpty', 'no está vacío']],
  date: [
    ['is', 'es'],
    ['onOrBefore', 'es o antes de'],
    ['before', 'antes de'],
    ['onOrAfter', 'es o después de'],
    ['after', 'después de'],
    ['isEmpty', 'está vacía'],
    ['isNotEmpty', 'no está vacía'],
  ],
  select: [['is', 'es'], ['isNot', 'no es'], ['isEmpty', 'está vacío'], ['isNotEmpty', 'no está vacío']],
  space: [['is', 'es'], ['isNot', 'no es'], ['isEmpty', 'está vacío'], ['isNotEmpty', 'no está vacío']],
  multi: [['is', 'incluye'], ['isNot', 'no incluye'], ['isEmpty', 'está vacío'], ['isNotEmpty', 'no está vacío']],
  relation: [['contains', 'contiene'], ['isEmpty', 'está vacía'], ['isNotEmpty', 'no está vacía']],
  checkbox: [['checked', 'marcada'], ['unchecked', 'sin marcar']],
};

const NO_VALUE: FilterOp[] = ['isEmpty', 'isNotEmpty', 'checked', 'unchecked'];

function FilterRule({ ws, fields, filter, onChange, onRemove }: { ws: Workspace; fields: Field[]; filter: Filter; onChange: (f: Filter) => void; onRemove: () => void }) {
  const field = fields.find((f) => f.id === filter.propertyId) ?? fields[0];
  const ops = OPS[field.kind];
  const needsValue = !NO_VALUE.includes(filter.op);
  let valueInput: React.ReactNode = <span />;
  if (needsValue) {
    if (field.kind === 'select' || field.kind === 'multi' || field.kind === 'space') {
      const opts = field.kind === 'space' ? ws.spaces.map((s) => ({ id: s.id, name: s.name })) : field.prop?.options ?? [];
      valueInput = (
        <select className="select" aria-label="Valor" value={(filter.value as string) ?? ''} onChange={(e) => onChange({ ...filter, value: e.target.value })}>
          <option value="">Elegir…</option>
          {opts.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      );
    } else if (field.kind === 'date') {
      const isToday = filter.value === TODAY;
      valueInput = (
        <span style={{ display: 'flex', gap: 4, minWidth: 0 }}>
          <select
            className="select"
            aria-label="Tipo de fecha"
            value={isToday ? 'hoy' : 'fecha'}
            onChange={(e) => onChange({ ...filter, value: e.target.value === 'hoy' ? TODAY : '' })}
            style={{ flex: 1 }}
          >
            <option value="hoy">Hoy</option>
            <option value="fecha">Una fecha</option>
          </select>
          {!isToday && (
            <input className="input" type="date" aria-label="Fecha" value={(filter.value as string) ?? ''} onChange={(e) => onChange({ ...filter, value: e.target.value })} style={{ flex: 1 }} />
          )}
        </span>
      );
    } else {
      valueInput = <input className="input" aria-label="Valor" value={(filter.value as string) ?? ''} onChange={(e) => onChange({ ...filter, value: e.target.value })} />;
    }
  }
  return (
    <div className="rule">
      <select
        className="select"
        aria-label="Propiedad"
        value={field.id}
        onChange={(e) => {
          const f = fields.find((x) => x.id === e.target.value)!;
          onChange({ ...filter, propertyId: f.id, op: OPS[f.kind][0][0], value: f.kind === 'date' ? TODAY : '' });
        }}
      >
        {fields.map((f) => (
          <option key={f.id} value={f.id}>
            {f.name}
          </option>
        ))}
      </select>
      <select className="select" aria-label="Condición" value={filter.op} onChange={(e) => onChange({ ...filter, op: e.target.value as FilterOp })}>
        {ops.map(([op, label]) => (
          <option key={op} value={op}>
            {label}
          </option>
        ))}
      </select>
      {valueInput}
      <button type="button" className="icon-btn" aria-label="Quitar filtro" onClick={onRemove}>
        <Icon name="x" size={16} />
      </button>
    </div>
  );
}

/** Botones Filtrar, Ordenar y Agrupar de una vista. Los cambios se guardan en la vista. */
export function ViewSettings({ ws, database, view }: { ws: Workspace; database: Database; view: View }) {
  const [open, setOpen] = useState<'filter' | 'sort' | 'group' | null>(null);
  const close = () => setOpen(null);
  const fields = fieldsOf(database);
  const sortable = [...fields, ...database.properties.filter((p) => p.type === 'rollup').map((p) => ({ id: p.id, name: p.name, kind: 'number' as Kind }))];
  const groupable = fields.filter((f) => ['select', 'multi', 'checkbox', 'space'].includes(f.kind));
  const setFilters = (filters: Filter[]) => repo.updateView(view.id, { filters });
  const setSorts = (sorts: Sort[]) => repo.updateView(view.id, { sorts });
  const dateProps = database.properties.filter((p) => p.type === 'date');

  return (
    <div className="row-gap">
      <div className="popover-anchor">
        <button type="button" className={`btn ${view.filters.length ? 'active-filter' : ''}`} onClick={() => setOpen(open === 'filter' ? null : 'filter')} aria-haspopup="dialog">
          <Icon name="filter" size={15} /> Filtrar{view.filters.length ? ` · ${view.filters.length}` : ''}
        </button>
        <Popover open={open === 'filter'} onClose={close} align="right">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 'min(520px, 86vw)', padding: 6 }}>
            <span className="section-title">Mostrar filas donde se cumplan todas estas reglas</span>
            {view.filters.length === 0 && <span className="small-muted">Sin filtros: se ven todas las filas.</span>}
            {view.filters.map((f) => (
              <FilterRule
                key={f.id}
                ws={ws}
                fields={fields}
                filter={f}
                onChange={(nf) => setFilters(view.filters.map((x) => (x.id === f.id ? nf : x)))}
                onRemove={() => setFilters(view.filters.filter((x) => x.id !== f.id))}
              />
            ))}
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                const status = database.roles.statusProperty;
                const first: Filter = status
                  ? { id: newId(), propertyId: status, op: 'isNot', value: database.roles.doneOption ?? '' }
                  : { id: newId(), propertyId: TITLE_PROP, op: 'contains', value: '' };
                void setFilters([...view.filters, first]);
              }}
            >
              + Agregar filtro
            </button>
          </div>
        </Popover>
      </div>

      <div className="popover-anchor">
        <button type="button" className={`btn ${view.sorts.length ? 'active-filter' : ''}`} onClick={() => setOpen(open === 'sort' ? null : 'sort')} aria-haspopup="dialog">
          <Icon name="sort" size={15} /> Ordenar{view.sorts.length ? ` · ${view.sorts.length}` : ''}
        </button>
        <Popover open={open === 'sort'} onClose={close} align="right">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 'min(380px, 86vw)', padding: 6 }}>
            {view.sorts.length === 0 && <span className="small-muted">Orden manual (como las creaste).</span>}
            {view.sorts.map((s, i) => (
              <div key={i} className="row-gap">
                <select
                  className="select"
                  aria-label="Ordenar por"
                  style={{ flex: 1 }}
                  value={s.propertyId}
                  onChange={(e) => setSorts(view.sorts.map((x, j) => (j === i ? { ...x, propertyId: e.target.value } : x)))}
                >
                  {sortable.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  aria-label="Dirección"
                  value={s.dir}
                  onChange={(e) => setSorts(view.sorts.map((x, j) => (j === i ? { ...x, dir: e.target.value as Sort['dir'] } : x)))}
                >
                  <option value="asc">Ascendente</option>
                  <option value="desc">Descendente</option>
                </select>
                <button type="button" className="icon-btn" aria-label="Quitar orden" onClick={() => setSorts(view.sorts.filter((_, j) => j !== i))}>
                  <Icon name="x" size={16} />
                </button>
              </div>
            ))}
            <button type="button" className="link-btn" onClick={() => setSorts([...view.sorts, { propertyId: database.roles.dateProperty ?? TITLE_PROP, dir: 'asc' }])}>
              + Agregar orden
            </button>
          </div>
        </Popover>
      </div>

      {view.type !== 'calendar' && view.type !== 'table' && (
        <div className="popover-anchor">
          <button type="button" className={`btn ${view.groupBy ? 'active-filter' : ''}`} onClick={() => setOpen(open === 'group' ? null : 'group')} aria-haspopup="dialog">
            <Icon name="group" size={15} /> Agrupar
          </button>
          <Popover open={open === 'group'} onClose={close} align="right">
            {view.type === 'list' && (
              <button type="button" className="menu-item" onClick={() => repo.updateView(view.id, { groupBy: null }).then(close)}>
                Sin agrupar {!view.groupBy && <span className="tick">✓</span>}
              </button>
            )}
            {groupable.map((f) => (
              <button key={f.id} type="button" className="menu-item" onClick={() => repo.updateView(view.id, { groupBy: f.id }).then(close)}>
                {f.name}
                {(view.groupBy ?? (view.type === 'board' ? database.roles.statusProperty : null)) === f.id && <span className="tick">✓</span>}
              </button>
            ))}
            {groupable.length === 0 && <span className="small-muted" style={{ padding: 8 }}>Agrega una propiedad de selección o casilla para agrupar.</span>}
          </Popover>
        </div>
      )}

      {view.type === 'calendar' && dateProps.length > 1 && (
        <select
          className="select"
          aria-label="Fecha del calendario"
          value={view.dateProperty ?? database.roles.dateProperty ?? dateProps[0].id}
          onChange={(e) => repo.updateView(view.id, { dateProperty: e.target.value })}
        >
          {dateProps.map((p) => (
            <option key={p.id} value={p.id}>
              Por {p.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
