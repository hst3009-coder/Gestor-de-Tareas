import { useState } from 'react';
import * as repo from '../data/repo';
import { chipColors } from '../domain/colors';
import { friendlyDate } from '../domain/dates';
import { groupRows } from '../domain/query';
import { SPACE_PROP } from '../domain/types';
import { rowDate } from '../domain/values';
import { PropertyDisplay, SpaceChip } from '../ui/PropertyValue';
import { useDark } from '../ui/theme-context';
import { InlineAdd } from './ListView';
import { cardProps, createInGroup, groupValue, type ViewProps } from './common';

/** Columnas por una propiedad de selección (o espacio). Arrastra una tarjeta a otra columna para cambiarla. */
export function BoardView({ ws, database, view, rows, spaceId, selectedId, onOpen }: ViewProps) {
  const dark = useDark();
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const groupBy =
    view.groupBy ?? database.roles.statusProperty ?? database.properties.find((p) => p.type === 'select')?.id ?? null;

  if (!groupBy) {
    return <div className="empty">Para usar el tablero, agrega una propiedad de selección (por ejemplo, Estado) y elige agrupar por ella.</div>;
  }
  const effectiveView = { ...view, groupBy };
  const groups = groupRows(rows, groupBy, database, ws);
  const props = cardProps(database).filter((p) => p.id !== groupBy).slice(0, 3);

  return (
    <div className="board">
      {groups.map((g) => (
        <section
          key={g.key}
          className={`column ${over === g.key ? 'drop' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(g.key);
          }}
          onDragLeave={() => setOver((o) => (o === g.key ? null : o))}
          onDrop={(e) => {
            e.preventDefault();
            const id = e.dataTransfer.getData('text/plain') || dragId;
            setOver(null);
            setDragId(null);
            if (id) void repo.setValue(id, groupBy, groupValue(database, groupBy, g));
          }}
        >
          <h2>
            <span className="dot" style={{ background: g.color ? chipColors(g.color as never, dark).dot : 'var(--check)' }} />
            {g.label} · {g.rows.length}
          </h2>
          {g.rows.map((r) => {
            const date = rowDate(r, database);
            return (
              <button
                key={r.id}
                type="button"
                draggable
                className={`board-card ${dragId === r.id ? 'dragging' : ''}`}
                style={r.id === selectedId ? { borderColor: 'var(--accent)' } : undefined}
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', r.id);
                  setDragId(r.id);
                }}
                onDragEnd={() => setDragId(null)}
                onClick={() => onOpen(r.id)}
              >
                <span className="card-title">{r.title || 'Sin título'}</span>
                <span className="card-props">
                  {groupBy !== SPACE_PROP && <SpaceChip ws={ws} spaceId={r.spaceId} />}
                  {props.map((p) => (
                    <PropertyDisplay key={p.id} row={r} prop={p} ws={ws} />
                  ))}
                  {date && <span className="small-muted">{friendlyDate(date)}</span>}
                </span>
              </button>
            );
          })}
          <InlineAdd label="Agregar" onAdd={(title) => createInGroup(database, effectiveView, g, spaceId, title)} />
        </section>
      ))}
    </div>
  );
}
