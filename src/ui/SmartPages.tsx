import { useState } from 'react';
import * as repo from '../data/repo';
import { parseCapture } from '../domain/capture';
import { addDays, friendlyDate, greeting, longDate, todayISO } from '../domain/dates';
import type { Database, ID, Row } from '../domain/types';
import { isDone, rowDate } from '../domain/values';
import type { Workspace } from './hooks';
import { Icon } from './icons';
import { SpaceChip } from './PropertyValue';
import { TaskRow } from './TaskRow';
import { chipColors } from '../domain/colors';
import { useDark } from './theme-context';

/** Bases que tienen fecha y estado: sus filas cuentan como tareas para Hoy y Próximas. */
export function taskDatabases(ws: Workspace): Database[] {
  return ws.databases.filter((d) => d.roles.dateProperty && d.roles.statusProperty && d.roles.doneOption);
}

export function defaultTaskDatabase(ws: Workspace): Database | undefined {
  const tasks = taskDatabases(ws);
  return tasks.find((d) => d.kind === 'tasks') ?? tasks[0] ?? ws.databases[0];
}

interface Item {
  row: Row;
  db: Database;
  date: string | null;
  done: boolean;
}

function taskItems(ws: Workspace, spaceId: ID | null): Item[] {
  const dbs = new Map(taskDatabases(ws).map((d) => [d.id, d]));
  return ws.rows
    .filter((r) => dbs.has(r.databaseId) && (!spaceId || r.spaceId === spaceId))
    .map((row) => {
      const db = dbs.get(row.databaseId)!;
      return { row, db, date: rowDate(row, db), done: isDone(row, db) };
    });
}

export function todayCounts(ws: Workspace, spaceId: ID | null = null) {
  const today = todayISO();
  const items = taskItems(ws, spaceId).filter((i) => i.date === today);
  return { total: items.length, done: items.filter((i) => i.done).length };
}

export function openCountBySpace(ws: Workspace, spaceId: ID): number {
  return taskItems(ws, spaceId).filter((i) => !i.done).length;
}

export async function quickCreate(text: string, ws: Workspace, opts: { date?: string | null; spaceId?: ID | null; databaseId?: ID }): Promise<ID | null> {
  const db = (opts.databaseId && ws.databasesById.get(opts.databaseId)) || defaultTaskDatabase(ws);
  if (!db || !text.trim()) return null;
  const parsed = parseCapture(text, ws.spaces, todayISO());
  const date = parsed.date ?? opts.date ?? null;
  const values = db.roles.dateProperty && date ? { [db.roles.dateProperty]: date } : {};
  return repo.createRow(db.id, { title: parsed.title || text.trim(), spaceId: parsed.spaceId ?? opts.spaceId ?? db.spaceId, values });
}

export function QuickAdd({ ws, spaceId, defaultDate, onCreated }: { ws: Workspace; spaceId: ID | null; defaultDate?: string | null; onCreated?: (id: ID) => void }) {
  const [text, setText] = useState('');
  const parsed = text.trim() ? parseCapture(text, ws.spaces, todayISO()) : null;
  return (
    <form
      className="quick-add"
      onSubmit={async (e) => {
        e.preventDefault();
        const id = await quickCreate(text, ws, { date: defaultDate, spaceId });
        if (id) {
          setText('');
          onCreated?.(id);
        }
      }}
    >
      <Icon name="plus" color="var(--accent-text)" stroke={2.2} />
      <label className="sr-only" htmlFor="quick-add">
        Agregar tarea rápida
      </label>
      <input
        id="quick-add"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Escribe una tarea… ej. llamar al proveedor el lunes #suplidora"
        autoComplete="off"
      />
      {parsed && (parsed.date || parsed.spaceId) ? (
        <span className="capture-preview">
          {parsed.spaceId && <SpaceChip ws={ws} spaceId={parsed.spaceId} />}
          {parsed.date && <span className="tag">{friendlyDate(parsed.date)}</span>}
        </span>
      ) : (
        <span className="kbd">Ctrl K</span>
      )}
    </form>
  );
}

function Section({ title, items, ws, selectedId, onOpen, swipe }: { title: string; items: Item[]; ws: Workspace; selectedId: ID | null; onOpen: (id: ID) => void; swipe?: boolean }) {
  if (!items.length) return null;
  return (
    <section>
      <h2 className="group-title">
        {title} · {items.length}
      </h2>
      <div className={swipe ? 'mobile-list' : 'card-box'}>
        {items.map((i) => (
          <TaskRow key={i.row.id} row={i.row} database={i.db} ws={ws} selected={i.row.id === selectedId} onOpen={onOpen} swipe={swipe} />
        ))}
      </div>
    </section>
  );
}

const byOrder = (a: Item, b: Item) => Number(a.done) - Number(b.done) || (a.date ?? '').localeCompare(b.date ?? '') || a.row.createdAt - b.row.createdAt;

export function TodayPage({
  ws,
  spaceId,
  selectedId,
  onOpen,
  mobile,
  userName,
  onPickSpace,
}: {
  ws: Workspace;
  spaceId: ID | null;
  selectedId: ID | null;
  onOpen: (id: ID) => void;
  mobile?: boolean;
  userName?: string | null;
  onPickSpace: (id: ID | null) => void;
}) {
  const dark = useDark();
  const today = todayISO();
  const items = taskItems(ws, spaceId);
  const overdue = items.filter((i) => i.date && i.date < today && !i.done).sort(byOrder);
  const todays = items.filter((i) => i.date === today).sort(byOrder);
  const { total, done } = { total: todays.length, done: todays.filter((i) => i.done).length };
  const pct = total ? Math.round((done / total) * 100) : 0;
  const hasTaskDb = taskDatabases(ws).length > 0;

  return (
    <>
      <div className="page-head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="small-muted" style={{ fontSize: 13 }}>
            {longDate(today)}
          </span>
          <h1>{mobile ? 'Hoy' : `${greeting()}${userName ? `, ${userName.split(' ')[0]}` : ''}`}</h1>
        </div>
        {!mobile && total > 0 && (
          <div className="progress-wrap">
            <span>
              {done} de {total} hechas hoy
            </span>
            <span className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${pct}%` }} />
            </span>
          </div>
        )}
      </div>

      {mobile && (
        <div className="hero">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
            <span style={{ fontSize: 22, fontWeight: 800 }}>
              {done} de {total}
            </span>
            <span style={{ fontSize: 13, color: '#ECECFD' }}>tareas hechas hoy</span>
          </div>
          <span className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${pct}%` }} />
          </span>
        </div>
      )}

      {mobile && (
        <div className="chips-scroll" role="group" aria-label="Filtrar por espacio">
          <button type="button" className={`chip-filter all ${!spaceId ? 'on' : ''}`} onClick={() => onPickSpace(null)} aria-pressed={!spaceId}>
            Todos
          </button>
          {ws.spaces.map((s) => {
            const c = chipColors(s.color, dark);
            return (
              <button
                key={s.id}
                type="button"
                className={`chip-filter ${spaceId === s.id ? 'on' : ''}`}
                style={{ background: c.bg, color: c.fg }}
                aria-pressed={spaceId === s.id}
                onClick={() => onPickSpace(spaceId === s.id ? null : s.id)}
              >
                {s.name}
              </button>
            );
          })}
        </div>
      )}

      {!mobile && hasTaskDb && <QuickAdd ws={ws} spaceId={spaceId} defaultDate={today} onCreated={onOpen} />}

      {!hasTaskDb && (
        <div className="empty">Para ver tareas aquí, crea una base de datos con una propiedad de fecha y una de estado.</div>
      )}

      <Section title="Vencidas" items={overdue} ws={ws} selectedId={selectedId} onOpen={onOpen} swipe={mobile} />
      <Section title="Hoy" items={todays} ws={ws} selectedId={selectedId} onOpen={onOpen} swipe={mobile} />

      {hasTaskDb && overdue.length === 0 && todays.length === 0 && (
        <div className="empty">
          No tienes nada para hoy.
          <br />
          {mobile ? 'Toca + para agregar una tarea.' : 'Escribe una tarea arriba o pulsa Ctrl K.'}
        </div>
      )}
      {mobile && (overdue.length > 0 || todays.length > 0) && (
        <p className="small-muted" style={{ textAlign: 'center', margin: 0 }}>
          Desliza a la derecha para completar, a la izquierda para pasar a mañana
        </p>
      )}
    </>
  );
}

export function UpcomingPage({ ws, spaceId, selectedId, onOpen, mobile }: { ws: Workspace; spaceId: ID | null; selectedId: ID | null; onOpen: (id: ID) => void; mobile?: boolean }) {
  const today = todayISO();
  const items = taskItems(ws, spaceId).filter((i) => i.date && i.date > today && !i.done).sort(byOrder);
  const days = [...new Set(items.map((i) => i.date!))];
  const undated = taskItems(ws, spaceId).filter((i) => !i.date && !i.done).sort(byOrder);
  const hasTaskDb = taskDatabases(ws).length > 0;
  return (
    <>
      <div className="page-head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="small-muted" style={{ fontSize: 13 }}>
            Desde mañana
          </span>
          <h1>Próximas</h1>
        </div>
      </div>
      {!mobile && hasTaskDb && <QuickAdd ws={ws} spaceId={spaceId} defaultDate={addDays(today, 1)} onCreated={onOpen} />}
      {days.map((d) => (
        <Section key={d} title={friendlyDate(d)} items={items.filter((i) => i.date === d)} ws={ws} selectedId={selectedId} onOpen={onOpen} swipe={mobile} />
      ))}
      <Section title="Sin fecha" items={undated} ws={ws} selectedId={selectedId} onOpen={onOpen} swipe={mobile} />
      {days.length === 0 && undated.length === 0 && <div className="empty">No hay tareas pendientes para los próximos días.</div>}
    </>
  );
}
