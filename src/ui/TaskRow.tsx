import { useRef, useState } from 'react';
import * as repo from '../data/repo';
import { friendlyDate } from '../domain/dates';
import type { Database, Property, Row } from '../domain/types';
import { checklistProgress, isDone, rowDate } from '../domain/values';
import type { Workspace } from './hooks';
import { Icon } from './icons';
import { isOverdue, PropertyDisplay, SpaceChip } from './PropertyValue';

const SWIPE = 90;

/**
 * Una fila de tarea: casilla para completar, título, espacio y fecha.
 * Con `swipe`, en el celular se desliza a la derecha para completar y a la izquierda para pasar a mañana.
 */
export function TaskRow({
  row,
  database,
  ws,
  selected,
  onOpen,
  swipe,
  props = [],
  showSpace = true,
}: {
  row: Row;
  database: Database;
  ws: Workspace;
  selected?: boolean;
  onOpen: (id: string) => void;
  swipe?: boolean;
  props?: Property[];
  showSpace?: boolean;
}) {
  const done = isDone(row, database);
  const canComplete = !!database.roles.statusProperty && !!database.roles.doneOption;
  const date = rowDate(row, database);
  const own = checklistProgress(row);
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const content = (
    <div
      className={`task-row ${selected ? 'selected' : ''} ${done ? 'done' : ''}`}
      style={swipe ? { transform: `translateX(${dx}px)`, transition: start.current ? 'none' : 'transform .2s' } : undefined}
      onPointerDown={
        swipe
          ? (e) => {
              if (e.pointerType === 'mouse') return;
              start.current = { x: e.clientX, y: e.clientY, moved: false };
            }
          : undefined
      }
      onPointerMove={
        swipe
          ? (e) => {
              const s = start.current;
              if (!s) return;
              const mx = e.clientX - s.x;
              if (!s.moved && Math.abs(e.clientY - s.y) > Math.abs(mx)) {
                start.current = null; // es un desplazamiento vertical
                setDx(0);
                return;
              }
              if (Math.abs(mx) > 8) s.moved = true;
              setDx(Math.max(-140, Math.min(140, mx)));
            }
          : undefined
      }
      onPointerUp={
        swipe
          ? () => {
              const s = start.current;
              start.current = null;
              if (s?.moved && dx > SWIPE && canComplete) void repo.toggleDone(row.id);
              else if (s?.moved && dx < -SWIPE && database.roles.dateProperty) void repo.moveToTomorrow(row.id);
              setDx(0);
            }
          : undefined
      }
      onPointerCancel={() => {
        start.current = null;
        setDx(0);
      }}
    >
      {canComplete && (
        <button
          type="button"
          className={`check ${done ? 'on' : ''}`}
          aria-label={done ? 'Marcar como pendiente' : 'Completar tarea'}
          aria-pressed={done}
          onClick={() => repo.toggleDone(row.id)}
        >
          {done && <Icon name="check" size={12} stroke={3.5} color="#fff" />}
        </button>
      )}
      <button type="button" className="title-btn" onClick={() => onOpen(row.id)}>
        {row.title || 'Sin título'}
      </button>
      <span className="task-meta">
        {own.total > 0 && (
          <span className="small-muted" title="Casillas marcadas">
            {own.done}/{own.total}
          </span>
        )}
        {props.map((p) => (
          <PropertyDisplay key={p.id} row={row} prop={p} ws={ws} />
        ))}
        {showSpace && <SpaceChip ws={ws} spaceId={row.spaceId} />}
      </span>
      {database.roles.dateProperty && (
        <span className={`task-date ${isOverdue(date, row, database) ? 'overdue' : ''}`}>{date ? friendlyDate(date) : ''}</span>
      )}
    </div>
  );

  if (!swipe) return content;
  return (
    <div className="swipe">
      <div className={`swipe-bg ${dx < 0 ? 'left' : 'right'}`} aria-hidden="true">
        {dx >= 0 ? (
          <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Icon name="check" size={16} stroke={3} /> {done ? 'Pendiente' : 'Hecha'}
          </span>
        ) : (
          <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            Mañana <Icon name="tomorrow" size={16} stroke={3} />
          </span>
        )}
      </div>
      {content}
    </div>
  );
}
