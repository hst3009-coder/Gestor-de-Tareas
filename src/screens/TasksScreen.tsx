import { useState } from 'react';
import { addDays, todayISO } from '../domain/dates';
import type { NotionSchema } from '../notion/model';
import { forToday, SOURCES, sortItems, type Item, type Kind } from '../notion/sources';
import type { Actions } from './context';
import { ItemRow } from './Row';

interface Props {
  items: Item[];
  schemas: Map<string, NotionSchema>;
  actions: Actions;
  loading: boolean;
  onOpen: (id: string) => void;
}

/** Todo lo abierto, filtrado por cuándo toca y por tipo. */
export function TasksScreen({ items, schemas, actions, loading, onOpen }: Props) {
  const [range, setRange] = useState<'todas' | 'hoy' | 'semana'>('todas');
  const [kind, setKind] = useState<Kind | null>(null);
  const today = todayISO();
  const sorted = sortItems(kind ? items.filter((i) => i.source.kind === kind) : items);
  const ranges = [
    { id: 'todas', label: 'Todas', list: sorted },
    { id: 'hoy', label: 'Hoy', list: forToday(sorted, today) },
    { id: 'semana', label: 'Esta semana', list: forToday(sorted, addDays(today, 6)) },
  ] as const;
  const list = ranges.find((r) => r.id === range)!.list;

  return (
    <>
      <div className="chips-scroll">
        {ranges.map((r) => (
          <button type="button" key={r.id} className={`chip-filter ${range === r.id ? 'on' : ''}`} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
            {r.label} ({r.list.length})
          </button>
        ))}
      </div>
      <div className="chips-scroll">
        {[null, ...SOURCES].map((s) => {
          const value = s?.kind ?? null;
          return (
            <button type="button" key={value ?? 'todo'} className={`chip-filter ${kind === value ? 'on' : ''}`} aria-pressed={kind === value} onClick={() => setKind(value)}>
              {s?.label ?? 'Todo'}
            </button>
          );
        })}
      </div>
      <ul className="n-list">
        {list.map((item) => (
          <ItemRow key={item.page.id} item={item} today={today} schema={schemas.get(item.source.id)} actions={actions} onOpen={onOpen} />
        ))}
      </ul>
      {list.length === 0 && <p className="empty">{loading ? 'Cargando desde Notion…' : 'No hay nada abierto aquí.'}</p>}
    </>
  );
}
