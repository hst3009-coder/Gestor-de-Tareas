import type { User } from 'firebase/auth';
import { useState } from 'react';
import type { SyncState } from '../data/sync';
import { chipColors } from '../domain/colors';
import type { ID, Space } from '../domain/types';
import { AccountButton } from './Account';
import { DatabaseDialog } from './DatabaseDialog';
import type { Workspace } from './hooks';
import { Icon } from './icons';
import { openCountBySpace, todayCounts } from './SmartPages';
import { SpaceDialog } from './SpaceDialog';
import { useDark } from './theme-context';

export type Route = { page: 'today' } | { page: 'upcoming' } | { page: 'db'; id: ID; viewId?: ID | null } | { page: 'spaces' } | { page: 'databases' };

export function SpaceBadge({ space }: { space: Space }) {
  const dark = useDark();
  const c = chipColors(space.color, dark);
  return (
    <span className="space-badge" style={{ background: c.bg, color: c.fg }} aria-hidden>
      {space.icon || space.name[0]?.toUpperCase()}
    </span>
  );
}

/** Lista de bases de datos (para la barra lateral y la pantalla Bases del celular). */
export function DatabaseList({ ws, route, go, spaceId }: { ws: Workspace; route: Route; go: (r: Route) => void; spaceId: ID | null }) {
  const [creating, setCreating] = useState(false);
  const shown = ws.databases.filter((d) => !spaceId || !d.spaceId || d.spaceId === spaceId);
  return (
    <div className="nav-section">
      <div className="nav-label">Bases de datos</div>
      {shown.map((d) => {
        const c = chipColors(d.color, false);
        return (
          <button key={d.id} type="button" className={`nav-item ${route.page === 'db' && route.id === d.id ? 'active' : ''}`} onClick={() => go({ page: 'db', id: d.id })}>
            <Icon name={d.kind === 'todo' ? 'checkbox' : d.kind === 'tasks' ? 'task' : 'database'} size={17} color={c.dot} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.name}</span>
            <span className="count">{ws.rows.filter((r) => r.databaseId === d.id && (!spaceId || r.spaceId === spaceId)).length}</span>
          </button>
        );
      })}
      <button type="button" className="nav-item add" onClick={() => setCreating(true)}>
        <span className="dashed-badge">
          <Icon name="plus" size={13} />
        </span>
        Nueva base de datos
      </button>
      {creating && <DatabaseDialog ws={ws} defaultSpaceId={spaceId} onClose={() => setCreating(false)} onCreated={(id) => go({ page: 'db', id })} />}
    </div>
  );
}

/** Lista de espacios con sus tareas abiertas; "Todos" quita el filtro. */
export function SpaceList({ ws, spaceId, onPick }: { ws: Workspace; spaceId: ID | null; onPick: (id: ID | null) => void }) {
  const [editing, setEditing] = useState<Space | 'new' | null>(null);
  return (
    <div className="nav-section">
      <div className="nav-label">Espacios</div>
      <button type="button" className={`nav-item ${spaceId === null ? 'active' : ''}`} onClick={() => onPick(null)}>
        <span className="dashed-badge">
          <Icon name="grid" size={12} />
        </span>
        Todos
      </button>
      {ws.spaces.map((s) => (
        <div className="nav-row" key={s.id}>
          <button type="button" className={`nav-item ${spaceId === s.id ? 'active' : ''}`} onClick={() => onPick(s.id)}>
            <SpaceBadge space={s} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
            <span className="count">{openCountBySpace(ws, s.id) || ''}</span>
          </button>
          <button type="button" className="icon-btn more" aria-label={`Editar ${s.name}`} onClick={() => setEditing(s)}>
            <Icon name="more" size={16} />
          </button>
        </div>
      ))}
      <button type="button" className="nav-item add" onClick={() => setEditing('new')}>
        <span className="dashed-badge">
          <Icon name="plus" size={13} />
        </span>
        Nuevo espacio
      </button>
      {editing && (
        <SpaceDialog
          space={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onCreated={onPick}
          onDeleted={() => editing !== 'new' && spaceId === editing.id && onPick(null)}
        />
      )}
    </div>
  );
}

export function ThemeToggle({ dark, onToggle }: { dark: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="toggle-row" role="switch" aria-checked={dark} onClick={onToggle}>
      <Icon name={dark ? 'moon' : 'sun'} size={16} /> Modo oscuro
      <span className={`switch ${dark ? 'on' : ''}`} aria-hidden />
    </button>
  );
}

export function Sidebar({
  ws,
  route,
  go,
  spaceId,
  onPickSpace,
  dark,
  onToggleTheme,
  user,
  sync,
}: {
  ws: Workspace;
  route: Route;
  go: (r: Route) => void;
  spaceId: ID | null;
  onPickSpace: (id: ID | null) => void;
  dark: boolean;
  onToggleTheme: () => void;
  user: User | null;
  sync: SyncState;
}) {
  const counts = todayCounts(ws, spaceId);
  return (
    <nav className="sidebar" aria-label="Menú">
      <div className="brand">
        <span className="brand-mark">
          <Icon name="check" size={18} stroke={2.6} color="#fff" />
        </span>
        <span style={{ display: 'flex', flexDirection: 'column' }}>
          <span className="brand-name">Mis tareas</span>
          {user?.displayName && <span className="small-muted">{user.displayName}</span>}
        </span>
      </div>

      <div className="nav-section">
        <button type="button" className={`nav-item ${route.page === 'today' ? 'active' : ''}`} onClick={() => go({ page: 'today' })}>
          <Icon name="sun" size={17} /> Hoy
          <span className="count">{counts.total - counts.done || ''}</span>
        </button>
        <button type="button" className={`nav-item ${route.page === 'upcoming' ? 'active' : ''}`} onClick={() => go({ page: 'upcoming' })}>
          <Icon name="calendar" size={17} /> Próximas
        </button>
      </div>

      <DatabaseList ws={ws} route={route} go={go} spaceId={spaceId} />
      <SpaceList ws={ws} spaceId={spaceId} onPick={onPickSpace} />

      <div className="sidebar-foot">
        <ThemeToggle dark={dark} onToggle={onToggleTheme} />
        <AccountButton user={user} sync={sync} />
      </div>
    </nav>
  );
}
