import { friendlyDate } from '../domain/dates';
import { localTime, type NotionSchema } from '../notion/model';
import type { Item, Kind } from '../notion/sources';
import { ColorIcon } from '../ui/color';
import { Icon } from '../ui/icons';
import { complete } from './actions';
import type { Actions } from './context';
import { iconFor, priorityClass } from './look';

export const KIND: Record<Kind, { label: string; icon: string }> = {
  tarea: { label: 'Tarea', icon: 'task' },
  evento: { label: 'Evento', icon: 'calendar' },
  proyecto: { label: 'Proyecto', icon: 'box' },
  pendiente: { label: 'Pendiente', icon: 'checkbox' },
  receta: { label: 'Receta', icon: 'list' },
  nota: { label: 'Nota', icon: 'text' },
  fila: { label: 'Fila', icon: 'database' },
};

export const timeOf = (item: Item) => {
  const date = item.page.properties[item.source.dateProp]?.date;
  return date ? localTime(date.start) : null;
};

export interface RowProps {
  item: Item;
  today: string;
  schema?: NotionSchema;
  actions: Actions;
  onOpen: (id: string) => void;
}

/** El círculo para completar. Un proyecto se cierra desde su detalle, no con un toque. */
function Circle({ item, schema, actions }: Pick<RowProps, 'item' | 'schema' | 'actions'>) {
  if (item.source.kind === 'proyecto' || !schema) return <span className="r-circle off" />;
  return <button type="button" className="r-circle" aria-label={`Completar ${item.title}`} onClick={() => complete(actions, item, schema)} />;
}

/** Fila de la pantalla Tareas: título, prioridad, fecha y un icono. */
export function ItemRow({ item, today, schema, actions, onOpen }: RowProps) {
  const time = timeOf(item);
  const low = item.priority === 'Baja';
  const icon = iconFor(item.title, KIND[item.source.kind].icon);
  return (
    <li className="r-task">
      <Circle item={item} schema={schema} actions={actions} />
      <button type="button" className="r-task-body" onClick={() => onOpen(item.page.id)}>
        <span className="r-task-top">
          <span className="r-title">{item.title || 'Sin título'}</span>
          {item.priority && !low && <span className={`r-pill p-${item.priority.toLowerCase()}`}>{item.priority}</span>}
        </span>
        <span className="r-sub">
          <i className={priorityClass(item)} />
          {low && (
            <>
              <b>Baja</b>
              <i className="dot p-baja" />
            </>
          )}
          <span className={item.day && item.day < today ? 'late' : item.day === today && item.priority && !low ? `strong p-${item.priority.toLowerCase()}` : ''}>{item.day ? friendlyDate(item.day, today) : (item.tag ?? KIND[item.source.kind].label)}</span>
          {time && (
            <>
              <i className="dot p-baja" />
              {time}
            </>
          )}
        </span>
      </button>
      <span className="r-trail">
        {icon === 'package' ? <ColorIcon name="package" size={26} /> : <Icon name={icon} size={22} />}
      </span>
    </li>
  );
}

/** Fila corta de Prioridades en Inicio. */
export function PriorityRow({ item, today, schema, actions, onOpen }: RowProps) {
  return (
    <li className="r-priority">
      <Circle item={item} schema={schema} actions={actions} />
      <button type="button" className="r-priority-body" onClick={() => onOpen(item.page.id)}>
        <span className="r-title">{item.title || 'Sin título'}</span>
        {item.priority && <span className={`r-pill p-${item.priority.toLowerCase()}`}>{item.priority}</span>}
        <span className="r-sub">
          <i className={priorityClass(item)} />
          {item.day ? friendlyDate(item.day, today) : 'Sin fecha'}
        </span>
      </button>
    </li>
  );
}
