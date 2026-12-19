import { useState } from 'react';
import { addDays, fromISODate, longDate, MONTHS, todayISO, toISODate } from '../domain/dates';
import { localTime } from '../notion/model';
import type { Item } from '../notion/sources';
import { Icon } from '../ui/icons';
import { priorityClass } from './look';
import { IconButton, TopBar } from './TopBar';

export interface Dated {
  item: Item;
  done: boolean;
}

type Mode = 'mes' | 'semana' | 'dia';
const MODES: { id: Mode; label: string }[] = [
  { id: 'mes', label: 'Mes' },
  { id: 'semana', label: 'Semana' },
  { id: 'dia', label: 'Día' },
];

const time = (item: Item) => {
  const date = item.page.properties[item.source.dateProp]?.date;
  return date ? localTime(date.start) : null;
};

/** Para ordenar por hora: lo de todo el día va primero. */
const at = (item: Item) => (time(item) ? new Date(item.page.properties[item.source.dateProp]!.date!.start).getTime() : 0);

/** Mueve la fecha un mes, una semana o un día. */
export function step(day: string, mode: Mode, by: 1 | -1): string {
  if (mode === 'semana') return addDays(day, 7 * by);
  if (mode === 'dia') return addDays(day, by);
  const d = fromISODate(day);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + by, 1));
}

/** Las semanas de domingo a sábado que cubren un mes. */
export function sundayGrid(year: number, month: number): string[][] {
  const first = new Date(year, month, 1);
  let cursor = toISODate(new Date(year, month, 1 - first.getDay()));
  const weeks: string[][] = [];
  do {
    const week: string[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(cursor);
      cursor = addDays(cursor, 1);
    }
    weeks.push(week);
  } while (fromISODate(cursor).getMonth() === month);
  return weeks;
}

export function CalendarScreen({ entries, loading, onOpen, onAdd, dots }: { entries: Dated[]; loading: boolean; onOpen: (id: string) => void; onAdd: (day: string) => void; dots: boolean }) {
  const busy = new Set(dots ? entries.filter((e) => !e.done).map((e) => e.item.day) : []);
  const today = todayISO();
  const [day, setDay] = useState(today);
  const [mode, setMode] = useState<Mode>('mes');
  const [query, setQuery] = useState<string | null>(null);
  const date = fromISODate(day);
  const weeks = sundayGrid(date.getFullYear(), date.getMonth());
  const shown = mode === 'mes' ? weeks : mode === 'semana' ? weeks.filter((w) => w.includes(day)) : [];
  // Buscando se ven todas las fechas; si no, solo el día elegido.
  const agenda = entries
    .filter((e) => (query ? e.item.title.toLowerCase().includes(query.toLowerCase()) : e.item.day === day))
    .sort((a, b) => (query ? (a.item.day ?? '').localeCompare(b.item.day ?? '') : 0) || at(a.item) - at(b.item) || a.item.title.localeCompare(b.item.title));
  const month = MONTHS[date.getMonth()].slice(0, 3);
  const short = `${date.getDate()} ${month[0].toUpperCase()}${month.slice(1)}`;

  return (
    <>
      <TopBar title="Calendario">
        <IconButton icon="search" label="Buscar en el calendario" on={query !== null} onClick={() => setQuery(query === null ? '' : null)} />
        <IconButton icon="plus" label="Nueva tarea en este día" onClick={() => onAdd(day)} />
      </TopBar>
      {query !== null && <input className="r-input" type="search" autoFocus aria-label="Buscar" placeholder="Buscar por nombre..." value={query} onChange={(e) => setQuery(e.target.value)} />}
      <div className="r-modes" role="group" aria-label="Vista">
        {MODES.map((m) => (
          <button type="button" key={m.id} className={mode === m.id ? 'on' : ''} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="r-month">
        <button type="button" className="r-icon" aria-label="Anterior" onClick={() => setDay(step(day, mode, -1))}>
          <Icon name="chevronLeft" size={26} />
        </button>
        <h2>
          {MONTHS[date.getMonth()].slice(0, 3)}. {date.getFullYear()}
        </h2>
        <button type="button" className="r-icon" aria-label="Siguiente" onClick={() => setDay(step(day, mode, 1))}>
          <Icon name="chevronRight" size={26} />
        </button>
      </div>
      {shown.length > 0 && (
        <div className="r-cal">
          {['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'].map((d) => (
            <span key={d}>{d}</span>
          ))}
          {shown.flat().map((d) => (
            <button
              type="button"
              key={d}
              className={[d === day ? 'sel' : '', d === today ? 'today' : '', fromISODate(d).getMonth() === date.getMonth() ? '' : 'out', busy.has(d) ? 'busy' : ''].join(' ')}
              aria-label={longDate(d)}
              aria-pressed={d === day}
              onClick={() => setDay(d)}
            >
              {Number(d.slice(8))}
            </button>
          ))}
        </div>
      )}
      <div className="r-section">
        <h2 className="small">{query ? 'Resultados' : day === today ? `Agenda de hoy (${short})` : `Agenda del ${short}`}</h2>
        {day !== today && !query && (
          <button type="button" onClick={() => setDay(today)}>
            Ir a hoy
          </button>
        )}
      </div>
      <ul className="r-agenda">
        {agenda.map(({ item, done }) => (
          <li key={item.page.id}>
            <button type="button" onClick={() => onOpen(item.page.id)}>
              <i className={priorityClass(item)} />
              <span className="r-hour">{query ? item.day!.slice(8) + '/' + item.day!.slice(5, 7) : (time(item) ?? 'Todo el día')}</span>
              <span className={done ? 'n-done' : ''}>{item.title || 'Sin título'}</span>
            </button>
          </li>
        ))}
      </ul>
      {agenda.length === 0 && <p className="empty">{loading ? 'Cargando desde Notion…' : 'Nada en este día.'}</p>}
    </>
  );
}
