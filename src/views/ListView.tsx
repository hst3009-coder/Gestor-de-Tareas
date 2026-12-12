import { useState } from 'react';
import { groupRows, type Group } from '../domain/query';
import { TaskRow } from '../ui/TaskRow';
import { cardProps, createInGroup, type ViewProps } from './common';

function InlineAdd({ onAdd, label }: { onAdd: (title: string) => void; label: string }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  if (!editing)
    return (
      <button type="button" className="add-row" onClick={() => setEditing(true)}>
        + {label}
      </button>
    );
  return (
    <form
      className="inline-add"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) onAdd(text.trim());
        setText('');
      }}
    >
      <input
        autoFocus
        value={text}
        aria-label={label}
        placeholder="Escribe y pulsa Enter"
        onChange={(e) => setText(e.target.value)}
        onBlur={() => !text.trim() && setEditing(false)}
        onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
      />
    </form>
  );
}

export { InlineAdd };

export function ListView({ ws, database, view, rows, spaceId, selectedId, onOpen, mobile }: ViewProps) {
  const groups: Group[] = groupRows(rows, view.groupBy, database, ws);
  const props = cardProps(database).slice(0, 3);
  const grouped = !!view.groupBy;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {groups.map((g) => (
        <section key={g.key}>
          {grouped && (
            <h2 className="group-title">
              {g.label} · {g.rows.length}
            </h2>
          )}
          <div className={mobile ? 'mobile-list' : 'card-box'}>
            {g.rows.map((r) => (
              <TaskRow key={r.id} row={r} database={database} ws={ws} selected={r.id === selectedId} onOpen={onOpen} props={props} swipe={mobile} />
            ))}
            {g.rows.length === 0 && !grouped && <div className="empty">No hay filas que mostrar.</div>}
            <InlineAdd label={`Nueva ${database.titleLabel.toLowerCase()}`} onAdd={(title) => createInGroup(database, view, g, spaceId, title)} />
          </div>
        </section>
      ))}
    </div>
  );
}
