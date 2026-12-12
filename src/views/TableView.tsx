import { useState } from 'react';
import * as repo from '../data/repo';
import type { Property } from '../domain/types';
import { SPACE_PROP } from '../domain/types';
import { Icon, PROPERTY_ICONS } from '../ui/icons';
import { OptionPicker, Popover } from '../ui/Popover';
import { PropertyDialog } from '../ui/PropertyDialog';
import { PropertyEditor, SpaceChip } from '../ui/PropertyValue';
import type { ViewProps } from './common';

function TitleCell({ id, title }: { id: string; title: string }) {
  const [draft, setDraft] = useState(title);
  const [last, setLast] = useState(title);
  if (title !== last) {
    setLast(title);
    setDraft(title);
  }
  return (
    <input
      className="cell-input"
      style={{ fontWeight: 600 }}
      value={draft}
      placeholder="Sin título"
      aria-label="Título"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== title && repo.updateRow(id, { title: draft })}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

function SpaceCell({ ws, rowId, spaceId }: { ws: ViewProps['ws']; rowId: string; spaceId: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="popover-anchor">
      <button type="button" className="cell-btn" aria-label="Espacio: cambiar" onClick={() => setOpen((o) => !o)}>
        {spaceId && ws.spacesById.get(spaceId) ? <SpaceChip ws={ws} spaceId={spaceId} /> : <span className="placeholder">Vacío</span>}
      </button>
      <Popover open={open} onClose={() => setOpen(false)}>
        <OptionPicker
          options={ws.spaces.map((s) => ({ id: s.id, label: s.name, color: s.color }))}
          selected={spaceId ? [spaceId] : []}
          onChange={(ids) => {
            void repo.setValue(rowId, SPACE_PROP, ids[0] ?? null);
            setOpen(false);
          }}
        />
      </Popover>
    </div>
  );
}

/** Tabla editable: cada celda se edita en su sitio. Clic en el nombre de una columna para editarla. */
export function TableView({ ws, database, rows, spaceId, selectedId, onOpen }: ViewProps) {
  const [editProp, setEditProp] = useState<Property | 'new' | null>(null);
  return (
    <>
      <div className="table-wrap">
        <table className="grid">
          <thead>
            <tr>
              <th scope="col">
                <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  <Icon name="text" size={14} /> {database.titleLabel}
                </span>
              </th>
              <th scope="col">
                <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                  <Icon name="grid" size={14} /> Espacio
                </span>
              </th>
              {database.properties.map((p) => (
                <th key={p.id} scope="col">
                  <button type="button" onClick={() => setEditProp(p)} title="Editar propiedad">
                    <Icon name={PROPERTY_ICONS[p.type]} size={14} /> {p.name}
                  </button>
                </th>
              ))}
              <th scope="col">
                <button type="button" onClick={() => setEditProp('new')}>
                  <Icon name="plus" size={14} /> Propiedad
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.id === selectedId ? 'selected' : ''}>
                <td className="title-cell">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <TitleCell id={r.id} title={r.title} />
                    <button type="button" className="open-btn" onClick={() => onOpen(r.id)}>
                      Abrir
                    </button>
                  </div>
                </td>
                <td>
                  <SpaceCell ws={ws} rowId={r.id} spaceId={r.spaceId} />
                </td>
                {database.properties.map((p) => (
                  <td key={p.id}>
                    <PropertyEditor row={r} prop={p} database={database} ws={ws} />
                  </td>
                ))}
                <td />
              </tr>
            ))}
          </tbody>
        </table>
        <button
          type="button"
          className="add-row"
          onClick={async () => onOpen(await repo.createRow(database.id, { title: '', spaceId: spaceId ?? database.spaceId }))}
        >
          + Nueva fila
        </button>
      </div>
      {editProp && (
        <PropertyDialog ws={ws} database={database} property={editProp === 'new' ? undefined : editProp} onClose={() => setEditProp(null)} />
      )}
    </>
  );
}
