import { useState } from 'react';
import { addDays, todayISO } from '../domain/dates';
import { titleOf, type NotionSchema } from '../notion/model';
import { byDayAndPriority, forToday, SOURCES, type Item, type Kind } from '../notion/sources';
import { Icon } from '../ui/icons';
import type { Actions } from './context';
import { ItemRow } from './Row';
import { IconButton, TopBar } from './TopBar';

interface Props {
  items: Item[];
  /** Tareas con fecha de hoy ya terminadas. */
  doneToday: number;
  schemas: Map<string, NotionSchema>;
  actions: Actions;
  loading: boolean;
  onOpen: (id: string) => void;
}

/** Todo lo abierto. Los proyectos tienen su pantalla y salen aquí solo si se eligen en el filtro. */
export function TasksScreen({ items, doneToday, schemas, actions, loading, onOpen }: Props) {
  const [range, setRange] = useState<'todas' | 'hoy' | 'semana'>('todas');
  const [kind, setKind] = useState<Kind | null>(null);
  const [filtering, setFiltering] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const today = todayISO();
  const sorted = byDayAndPriority(items.filter((i) => (kind ? i.source.kind === kind : i.source.kind !== 'proyecto'))).filter(
    (i) => !query || titleOf(i.page).toLowerCase().includes(query.toLowerCase()),
  );
  const ranges = [
    { id: 'todas', label: 'Todas', list: sorted },
    { id: 'hoy', label: 'Hoy', list: forToday(sorted, today) },
    { id: 'semana', label: 'Esta semana', list: forToday(sorted, addDays(today, 6)) },
  ] as const;
  const list = ranges.find((r) => r.id === range)!.list;

  return (
    <>
      <TopBar title="Tareas">
        <IconButton icon="search" label="Buscar tareas" on={query !== null} onClick={() => setQuery(query === null ? '' : null)} />
        <IconButton
          icon="filter"
          label="Filtrar por tipo"
          on={filtering}
          onClick={() => {
            setFiltering(!filtering);
            setKind(null);
          }}
        />
      </TopBar>
      {query !== null && <input className="r-input" type="search" autoFocus aria-label="Buscar" placeholder="Buscar tareas..." value={query} onChange={(e) => setQuery(e.target.value)} />}
      <div className="r-chips">
        {ranges.map((r) => (
          <button type="button" key={r.id} className={range === r.id ? 'on' : ''} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
            {r.label} ({r.list.length})
          </button>
        ))}
      </div>
      {filtering && (
        <div className="r-chips">
          {SOURCES.map((s) => (
            <button type="button" key={s.kind} className={kind === s.kind ? 'on' : ''} aria-pressed={kind === s.kind} onClick={() => setKind(kind === s.kind ? null : s.kind)}>
              {s.label}
            </button>
          ))}
        </div>
      )}
      <ul className="r-list">
        {list.map((item) => (
          <ItemRow key={item.page.id} item={item} today={today} schema={schemas.get(item.source.id)} actions={actions} onOpen={onOpen} />
        ))}
      </ul>
      {list.length === 0 && <p className="empty">{loading ? 'Cargando desde Notion…' : 'No hay nada abierto aquí.'}</p>}
      {doneToday > 0 && (
        <p className="r-praise">
          <span>
            <Icon name="check" size={16} stroke={3} color="#fff" />
          </span>
          ¡Excelente! {doneToday} {doneToday === 1 ? 'tarea completada' : 'tareas completadas'} hoy
        </p>
      )}
    </>
  );
}
