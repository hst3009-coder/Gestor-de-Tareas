import { useState } from 'react';
import * as repo from '../data/repo';
import { chipColors } from '../domain/colors';
import { DAYS_SHORT, fromISODate, monthGrid, MONTHS, todayISO } from '../domain/dates';
import { isDone } from '../domain/values';
import { Icon } from '../ui/icons';
import { useDark } from '../ui/theme-context';
import type { ViewProps } from './common';

const DOW = [1, 2, 3, 4, 5, 6, 0].map((d) => DAYS_SHORT[d]);

/** Mes completo. Arrastra una tarea a otro día para cambiar su fecha. */
export function CalendarView({ ws, database, view, rows, spaceId, onOpen }: ViewProps) {
  const dark = useDark();
  const today = todayISO();
  const [cursor, setCursor] = useState(() => {
    const t = fromISODate(today);
    return { y: t.getFullYear(), m: t.getMonth() };
  });
  const [over, setOver] = useState<string | null>(null);
  const dateProp = view.dateProperty ?? database.roles.dateProperty ?? database.properties.find((p) => p.type === 'date')?.id ?? null;
  if (!dateProp) return <div className="empty">Para usar el calendario, agrega una propiedad de fecha a esta base.</div>;

  const byDay = new Map<string, typeof rows>();
  for (const r of rows) {
    const v = r.values[dateProp];
    if (typeof v === 'string' && v) byDay.set(v, [...(byDay.get(v) ?? []), r]);
  }
  const undated = rows.filter((r) => !r.values[dateProp]).length;
  const weeks = monthGrid(cursor.y, cursor.m);
  const move = (delta: number) => setCursor(({ y, m }) => ({ y: m + delta < 0 ? y - 1 : m + delta > 11 ? y + 1 : y, m: (m + delta + 12) % 12 }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="cal-head">
        <h2>
          {MONTHS[cursor.m][0].toUpperCase() + MONTHS[cursor.m].slice(1)} {cursor.y}
        </h2>
        <button type="button" className="icon-btn" aria-label="Mes anterior" onClick={() => move(-1)}>
          <Icon name="chevronLeft" />
        </button>
        <button type="button" className="icon-btn" aria-label="Mes siguiente" onClick={() => move(1)}>
          <Icon name="chevronRight" />
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            const t = fromISODate(today);
            setCursor({ y: t.getFullYear(), m: t.getMonth() });
          }}
        >
          Hoy
        </button>
        {undated > 0 && <span className="small-muted spacer">{undated} sin fecha</span>}
      </div>
      <div className="calendar">
        {DOW.map((d) => (
          <span key={d} className="cal-dow">
            {d}
          </span>
        ))}
        {weeks.flat().map((day) => {
          const inMonth = fromISODate(day).getMonth() === cursor.m;
          const items = byDay.get(day) ?? [];
          return (
            <section
              key={day}
              className={`cal-day ${inMonth ? '' : 'other'} ${day === today ? 'today' : ''} ${over === day ? 'drop' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(day);
              }}
              onDragLeave={() => setOver((o) => (o === day ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = e.dataTransfer.getData('text/plain');
                if (id) void repo.setValue(id, dateProp, day);
              }}
            >
              <div className="cal-day-head">
                <span>{fromISODate(day).getDate()}</span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Agregar el ${day}`}
                  onClick={async () => onOpen(await repo.createRow(database.id, { title: '', spaceId: spaceId ?? database.spaceId, values: { [dateProp]: day } }))}
                >
                  <Icon name="plus" size={14} />
                </button>
              </div>
              {items.map((r) => {
                const s = r.spaceId ? ws.spacesById.get(r.spaceId) : null;
                const c = chipColors(s?.color ?? 'purple', dark);
                return (
                  <button
                    key={r.id}
                    type="button"
                    draggable
                    className={`cal-item ${isDone(r, database) ? 'done' : ''}`}
                    style={{ background: c.bg, color: c.fg }}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', r.id)}
                    onClick={() => onOpen(r.id)}
                    title={r.title}
                  >
                    {r.title || 'Sin título'}
                  </button>
                );
              })}
            </section>
          );
        })}
      </div>
      <p className="small-muted" style={{ margin: 0 }}>
        Arrastra una tarea a otro día para cambiar su fecha.
      </p>
    </div>
  );
}
