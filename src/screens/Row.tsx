import { friendlyDate } from '../domain/dates';
import { localTime, type NotionSchema } from '../notion/model';
import type { Item, Kind } from '../notion/sources';
import { Icon } from '../ui/icons';
import { complete } from './actions';
import type { Actions } from './context';

export const KIND: Record<Kind, { label: string; icon: string }> = {
  tarea: { label: 'Tarea', icon: 'task' },
  evento: { label: 'Evento', icon: 'calendar' },
  proyecto: { label: 'Proyecto', icon: 'box' },
  pendiente: { label: 'Pendiente', icon: 'checkbox' },
  receta: { label: 'Receta', icon: 'list' },
  nota: { label: 'Nota', icon: 'text' },
};

export function when(item: Item, today: string): string {
  if (!item.day) return '';
  const date = item.page.properties[item.source.dateProp]?.date;
  const time = date ? localTime(date.start) : null;
  return `${friendlyDate(item.day, today)}${time ? ` · ${time}` : ''}`;
}

export interface RowProps {
  item: Item;
  today: string;
  schema?: NotionSchema;
  actions: Actions;
  onOpen: (id: string) => void;
}

export function ItemRow({ item, today, schema, actions, onOpen }: RowProps) {
  return (
    <li>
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
      {item.priority && <span className={`n-pill p-${item.priority.toLowerCase()}`}>{item.priority}</span>}
    </li>
  );
}
