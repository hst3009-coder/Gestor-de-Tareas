import { friendlyDate } from '../domain/dates';
import { localDay, localTime } from '../notion/model';
import { Icon } from '../ui/icons';
import type { Due } from './reminders';
import { Sheet } from './Sheet';

/** Lo que abre la campana: los avisos que faltan. */
export function RemindersSheet({ due, onOpen, onClose }: { due: Due[]; onOpen: (id: string) => void; onClose: () => void }) {
  return (
    <Sheet title="Recordatorios" onClose={onClose}>
      <ul className="r-list">
        {due.map((d) => (
          <li key={d.id} className="r-line">
            <span className="r-line-icon">
              <Icon name="bell" size={20} />
            </span>
            <button type="button" onClick={() => onOpen(d.id)}>
              <span className="r-title">{d.title}</span>
              <span className="r-sub">{[friendlyDate(localDay(d.start)), localTime(d.start)].filter(Boolean).join(', ')}</span>
            </button>
          </li>
        ))}
      </ul>
      {due.length === 0 && <p className="empty">No hay recordatorios. Se ponen dentro de cada tarea o evento.</p>}
    </Sheet>
  );
}
