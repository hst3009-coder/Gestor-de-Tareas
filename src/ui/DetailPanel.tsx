import { useEffect, useRef, useState } from 'react';
import * as repo from '../data/repo';
import type { ID, Property } from '../domain/types';
import { checklistProgress, isDone } from '../domain/values';
import type { Workspace } from './hooks';
import { Icon, PROPERTY_ICONS } from './icons';
import { ProgressBar, PropertyEditor } from './PropertyValue';
import { PropertyDialog } from './PropertyDialog';

/** Escribe y guarda al salir del campo (o con Enter). Mantiene lo que llega de la nube si no lo estás editando. */
function useDraft(value: string, commit: (v: string) => void) {
  const [draft, setDraft] = useState(value);
  const editing = useRef(false);
  useEffect(() => {
    if (!editing.current) setDraft(value);
  }, [value]);
  return {
    value: draft,
    onFocus: () => (editing.current = true),
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onBlur: () => {
      editing.current = false;
      if (draft !== value) commit(draft);
    },
  };
}

/** Panel con todo lo de una fila: título, espacio, propiedades, checklist y notas. En el celular ocupa la pantalla. */
export function DetailPanel({ ws, rowId, onClose, mobile }: { ws: Workspace; rowId: ID; onClose: () => void; mobile?: boolean }) {
  const row = ws.rowsById.get(rowId);
  const database = row ? ws.databasesById.get(row.databaseId) : undefined;
  const [editProp, setEditProp] = useState<Property | 'new' | null>(null);
  const [newItem, setNewItem] = useState('');
  const title = useDraft(row?.title ?? '', (t) => row && repo.updateRow(row.id, { title: t.trim() }));
  const notes = useDraft(row?.notes ?? '', (n) => row && repo.updateRow(row.id, { notes: n }));
  const titleRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [title.value]);

  useEffect(() => {
    if (row && !row.title) titleRef.current?.focus();
    // solo al abrir otra fila
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowId]);

  if (!row || !database) return null;
  const progress = checklistProgress(row);
  const done = isDone(row, database);
  const canComplete = !!database.roles.statusProperty && !!database.roles.doneOption;

  return (
    <aside className={mobile ? 'sheet' : 'detail'} aria-label="Detalle">
      <div className="detail-head">
        {mobile ? (
          <button type="button" className="btn ghost" onClick={onClose}>
            <Icon name="chevronLeft" size={18} /> Volver
          </button>
        ) : (
          <span className="small-muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Icon name="database" size={15} /> {database.name}
          </span>
        )}
        <span className="spacer" />
        {canComplete && (
          <button type="button" className={`btn ${done ? '' : 'primary'}`} onClick={() => repo.toggleDone(row.id)}>
            <Icon name="check" size={16} /> {done ? 'Reabrir' : 'Completar'}
          </button>
        )}
        <button
          type="button"
          className="icon-btn"
          aria-label="Borrar"
          title="Borrar"
          onClick={async () => {
            if (!window.confirm(`¿Borrar «${row.title || 'Sin título'}»?`)) return;
            await repo.deleteRow(row.id);
            onClose();
          }}
        >
          <Icon name="trash" />
        </button>
        {!mobile && (
          <button type="button" className="icon-btn" aria-label="Cerrar" onClick={onClose}>
            <Icon name="x" />
          </button>
        )}
      </div>

      <label className="sr-only" htmlFor="detail-title">
        {database.titleLabel}
      </label>
      <textarea
        id="detail-title"
        ref={titleRef}
        className="detail-title"
        rows={1}
        placeholder="Sin título"
        {...title}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
      />

      <div className="props">
        <div className="prop-row">
          <span className="prop-name">
            <Icon name="box" size={14} /> Espacio
          </span>
          <select
            className="select"
            aria-label="Espacio"
            value={row.spaceId ?? ''}
            onChange={(e) => repo.updateRow(row.id, { spaceId: e.target.value || null })}
          >
            <option value="">Sin espacio</option>
            {ws.spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        {database.properties.map((p) => (
          <div className="prop-row" key={p.id}>
            <button type="button" className="prop-name" title="Editar propiedad" onClick={() => setEditProp(p)}>
              <Icon name={PROPERTY_ICONS[p.type]} size={14} /> {p.name}
            </button>
            <div style={{ minWidth: 0 }}>
              <PropertyEditor row={row} prop={p} database={database} ws={ws} />
            </div>
          </div>
        ))}
        <button type="button" className="link-btn" style={{ alignSelf: 'flex-start', padding: '6px 0' }} onClick={() => setEditProp('new')}>
          + Agregar propiedad
        </button>
      </div>

      <div className="divider" />

      <section>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <span className="section-title">{database.kind === 'todo' ? 'To-do' : 'Subtareas'}</span>
          <span className="spacer" />
          {progress.total > 0 && <ProgressBar done={progress.done} total={progress.total} />}
        </div>
        <div className="checklist">
          {row.checklist.map((item) => (
            <ChecklistLine key={item.id} rowId={row.id} id={item.id} text={item.text} done={item.done} />
          ))}
          <form
            className="check-item"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newItem.trim()) return;
              await repo.addChecklistItem(row.id, newItem.trim());
              setNewItem('');
            }}
          >
            <Icon name="plus" size={16} color="var(--muted)" />
            <input aria-label="Nuevo punto" placeholder="Agregar un punto" value={newItem} onChange={(e) => setNewItem(e.target.value)} />
          </form>
        </div>
      </section>

      <section>
        <label className="section-title" htmlFor="detail-notes" style={{ display: 'block', marginBottom: 6 }}>
          Notas
        </label>
        <textarea id="detail-notes" className="notes" placeholder="Escribe lo que necesites recordar…" {...notes} />
      </section>

      {editProp && <PropertyDialog ws={ws} database={database} property={editProp === 'new' ? undefined : editProp} onClose={() => setEditProp(null)} />}
    </aside>
  );
}

function ChecklistLine({ rowId, id, text, done }: { rowId: ID; id: ID; text: string; done: boolean }) {
  const draft = useDraft(text, (t) => (t.trim() ? repo.renameChecklistItem(rowId, id, t.trim()) : repo.removeChecklistItem(rowId, id)));
  return (
    <div className={`check-item ${done ? 'done' : ''}`}>
      <button type="button" className={`box ${done ? 'on' : ''}`} role="checkbox" aria-checked={done} aria-label={text} onClick={() => repo.toggleChecklistItem(rowId, id)}>
        {done && <Icon name="check" size={13} stroke={3} color="#fff" />}
      </button>
      <input aria-label="Texto del punto" {...draft} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      <button type="button" className="icon-btn" aria-label="Quitar punto" onClick={() => repo.removeChecklistItem(rowId, id)}>
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}
