import { useState } from 'react';
import { friendlyDate, longDate, todayISO } from '../domain/dates';
import { localTime, type NotionSchema } from '../notion/model';
import { forToday, SOURCES, sortItems, type Item, type Kind } from '../notion/sources';
import { Icon } from '../ui/icons';
import { complete } from './actions';
import type { Actions } from './context';

const KIND: Record<Kind, { label: string; icon: string }> = {
  tarea: { label: 'Tarea', icon: 'task' },
  evento: { label: 'Evento', icon: 'calendar' },
  proyecto: { label: 'Proyecto', icon: 'box' },
  pendiente: { label: 'Pendiente', icon: 'checkbox' },
  receta: { label: 'Receta', icon: 'list' },
};

function when(item: Item, today: string): string {
  if (!item.day) return '';
  const date = item.page.properties[item.source.dateProp]?.date;
  const time = date ? localTime(date.start) : null;
  return `${friendlyDate(item.day, today)}${time ? ` · ${time}` : ''}`;
}

interface Props {
  items: Item[];
  schemas: Map<string, NotionSchema>;
  actions: Actions;
  loading: boolean;
  onOpen: (id: string) => void;
}

export function TodayScreen({ items, schemas, actions, loading, onOpen }: Props) {
  const [kind, setKind] = useState<Kind | null>(null);
  const today = todayISO();
  const sorted = sortItems(items);
  const current = forToday(sorted, today);
  const list = kind ? sorted.filter((i) => i.source.kind === kind) : sorted;

  return (
    <>
      <p className="n-date">{longDate(today)}</p>
      <section aria-label="Para hoy">
        {current.length === 0 ? (
          <p className="empty">{loading ? 'Cargando desde Notion…' : 'Nada para hoy.'}</p>
        ) : (
          <div className="n-carousel">
            {current.map((item) => (
              <button type="button" key={item.page.id} className={`n-card ${item.day! < today ? 'late' : ''}`} onClick={() => onOpen(item.page.id)}>
                <span className="n-kind">
                  <Icon name={KIND[item.source.kind].icon} size={15} />
                  {KIND[item.source.kind].label}
                </span>
                <strong>{item.title || 'Sin título'}</strong>
                <span className="n-meta">{when(item, today)}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <h2 className="n-h2">
        Abierto <span>{list.length}</span>
      </h2>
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
        {list.map((item) => {
          const schema = schemas.get(item.source.id);
          return (
            <li key={item.page.id}>
              {/* Un proyecto se cierra desde su detalle, para no terminarlo con un toque accidental. */}
              {item.source.kind !== 'proyecto' && schema ? (
                <button type="button" className="check" aria-label={`Completar ${item.title}`} onClick={() => complete(actions, item, schema)} />
              ) : (
                <span className="n-slot">
                  <Icon name={KIND[item.source.kind].icon} size={17} />
                </span>
              )}
              <button type="button" className="n-row" onClick={() => onOpen(item.page.id)}>
                <span className="n-title">{item.title || 'Sin título'}</span>
                <span className="n-meta">
                  {[KIND[item.source.kind].label, item.tag].filter(Boolean).join(' · ')}
                  {item.day && <span className={item.day < today ? 'n-late' : ''}> · {when(item, today)}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!loading && list.length === 0 && <p className="empty">No hay nada abierto aquí.</p>}
    </>
  );
}
