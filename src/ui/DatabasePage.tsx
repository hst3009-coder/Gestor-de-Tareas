import { useState } from 'react';
import * as repo from '../data/repo';
import { applyView } from '../domain/query';
import type { Database, ID, View, ViewType } from '../domain/types';
import { READY_VIEWS, SOON_VIEWS } from '../domain/types';
import { BoardView } from '../views/BoardView';
import { CalendarView } from '../views/CalendarView';
import { ListView } from '../views/ListView';
import { TableView } from '../views/TableView';
import { DatabaseDialog } from './DatabaseDialog';
import type { Workspace } from './hooks';
import { Icon, VIEW_ICONS } from './icons';
import { Popover } from './Popover';
import { ViewSettings } from './ViewSettings';

const VIEW_NAMES: Record<ViewType, string> = {
  list: 'Lista',
  board: 'Tablero',
  calendar: 'Calendario',
  table: 'Tabla',
  gallery: 'Galería',
  timeline: 'Línea de tiempo',
  chart: 'Gráfico',
};

export function DatabasePage({
  ws,
  database,
  viewId,
  onPickView,
  spaceId,
  selectedId,
  onOpen,
  onDeleted,
  mobile,
}: {
  ws: Workspace;
  database: Database;
  viewId: ID | null;
  onPickView: (id: ID) => void;
  spaceId: ID | null;
  selectedId: ID | null;
  onOpen: (id: ID) => void;
  onDeleted: () => void;
  mobile?: boolean;
}) {
  const [menu, setMenu] = useState<'add' | 'view' | null>(null);
  const [editDb, setEditDb] = useState(false);
  const views = ws.views.filter((v) => v.databaseId === database.id);
  const view: View | undefined = views.find((v) => v.id === viewId) ?? views[0];
  const space = spaceId ? ws.spacesById.get(spaceId) : null;
  const owner = database.spaceId ? ws.spacesById.get(database.spaceId)?.name : 'Todos los espacios';
  const rows = view ? applyView(ws.rows, view, database, ws, spaceId) : [];

  const addView = async (type: ViewType) => {
    const extra: Partial<View> = {};
    if (type === 'board') extra.groupBy = database.roles.statusProperty ?? database.properties.find((p) => p.type === 'select')?.id ?? null;
    if (type === 'calendar') extra.dateProperty = database.roles.dateProperty ?? database.properties.find((p) => p.type === 'date')?.id ?? null;
    const id = await repo.createView(database.id, type, extra);
    setMenu(null);
    onPickView(id);
  };

  const props = { ws, database, rows, spaceId, selectedId, onOpen, mobile };

  return (
    <>
      <div className="page-head">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, flex: 1 }}>
          <span className="small-muted" style={{ fontSize: 13 }}>
            Base de datos · {owner}
            {space ? ` · viendo solo ${space.name}` : ''}
          </span>
          <h1>{database.name}</h1>
          {database.description && <span style={{ fontSize: 13, color: 'var(--ink2)' }}>{database.description}</span>}
        </div>
        <button type="button" className="btn" onClick={() => setEditDb(true)}>
          <Icon name="settings" size={15} /> Ajustes de la base
        </button>
      </div>

      <div className="toolbar">
        <div className="tabs" role="tablist" aria-label="Vistas">
          {views.map((v) => (
            <button key={v.id} type="button" role="tab" aria-selected={v.id === view?.id} className={`tab ${v.id === view?.id ? 'active' : ''}`} onClick={() => onPickView(v.id)}>
              <Icon name={VIEW_ICONS[v.type]} size={15} />
              {v.name}
            </button>
          ))}
          {SOON_VIEWS.map((t) => (
            <button key={t} type="button" role="tab" className="tab" disabled aria-disabled="true" title="Próximamente">
              <Icon name={VIEW_ICONS[t]} size={15} />
              {VIEW_NAMES[t]} <span className="soon">Próximamente</span>
            </button>
          ))}
        </div>
        <div className="popover-anchor">
          <button type="button" className="link-btn" onClick={() => setMenu(menu === 'add' ? null : 'add')} aria-haspopup="dialog">
            + Vista
          </button>
          <Popover open={menu === 'add'} onClose={() => setMenu(null)}>
            {READY_VIEWS.map((t) => (
              <button key={t} type="button" className="menu-item" onClick={() => addView(t)}>
                <Icon name={VIEW_ICONS[t]} size={16} /> {VIEW_NAMES[t]}
              </button>
            ))}
          </Popover>
        </div>
        {view && (
          <div className="popover-anchor">
            <button type="button" className="icon-btn" aria-label="Opciones de la vista" onClick={() => setMenu(menu === 'view' ? null : 'view')}>
              <Icon name="more" />
            </button>
            <Popover open={menu === 'view'} onClose={() => setMenu(null)}>
              <button
                type="button"
                className="menu-item"
                onClick={async () => {
                  const name = window.prompt('Nombre de la vista', view.name);
                  if (name?.trim()) await repo.updateView(view.id, { name: name.trim() });
                  setMenu(null);
                }}
              >
                Cambiar nombre
              </button>
              <button
                type="button"
                className="menu-item"
                disabled={views.length <= 1}
                onClick={async () => {
                  if (window.confirm(`¿Borrar la vista «${view.name}»? Las filas no se borran.`)) await repo.deleteView(view.id);
                  setMenu(null);
                }}
              >
                Borrar vista{views.length <= 1 ? ' (es la única)' : ''}
              </button>
            </Popover>
          </div>
        )}
        <div className="spacer">{view && <ViewSettings ws={ws} database={database} view={view} />}</div>
      </div>

      {!view && <div className="empty">Esta base no tiene vistas. Agrega una con «+ Vista».</div>}
      {view?.type === 'list' && <ListView {...props} view={view} />}
      {view?.type === 'board' && <BoardView {...props} view={view} />}
      {view?.type === 'calendar' && <CalendarView {...props} view={view} />}
      {view?.type === 'table' && <TableView {...props} view={view} />}

      {editDb && <DatabaseDialog ws={ws} database={database} onClose={() => setEditDb(false)} onDeleted={onDeleted} />}
    </>
  );
}
