import { useEffect, useState } from 'react';
import { ensureSeed } from './data/seed';
import { todayISO } from './domain/dates';
import type { ID } from './domain/types';
import { AccountButton } from './ui/Account';
import { DatabasePage } from './ui/DatabasePage';
import { DetailPanel } from './ui/DetailPanel';
import { useAuth, useIsMobile, useSyncState, useTheme, useWorkspace } from './ui/hooks';
import { Icon } from './ui/icons';
import { QuickCapture } from './ui/QuickCapture';
import { DatabaseList, Sidebar, SpaceList, ThemeToggle, type Route } from './ui/Sidebar';
import { TodayPage, UpcomingPage } from './ui/SmartPages';
import { DarkContext } from './ui/theme-context';

export default function App() {
  const ws = useWorkspace();
  const [theme, toggleTheme] = useTheme();
  const dark = theme === 'dark';
  const mobile = useIsMobile();
  const { user } = useAuth();
  const sync = useSyncState();
  const [route, setRoute] = useState<Route>({ page: 'today' });
  const [spaceId, setSpaceId] = useState<ID | null>(null);
  const [selected, setSelected] = useState<ID | null>(null);
  const [capture, setCapture] = useState(false);

  useEffect(() => {
    void ensureSeed();
    // Atajos del ícono instalado (mantener pulsado en Android): "Agregar tarea" y "Hoy".
    const params = new URLSearchParams(window.location.search);
    if (params.get('agregar') === '1') setCapture(true);
    if (params.has('agregar') || params.has('pagina')) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  // Ctrl K / Cmd K abre la captura rápida desde cualquier pantalla.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCapture(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (r: Route) => {
    setRoute(r);
    if (mobile) setSelected(null);
  };

  // Si la base abierta se borra (aquí o en otro dispositivo), vuelve a Hoy.
  const currentDb = route.page === 'db' ? ws.databasesById.get(route.id) : undefined;
  useEffect(() => {
    if (ws.loaded && route.page === 'db' && !currentDb) setRoute({ page: 'today' });
  }, [ws.loaded, route, currentDb]);
  useEffect(() => {
    if (ws.loaded && selected && !ws.rowsById.has(selected)) setSelected(null);
  }, [ws.loaded, ws.rowsById, selected]);
  useEffect(() => {
    if (ws.loaded && spaceId && !ws.spacesById.has(spaceId)) setSpaceId(null);
  }, [ws.loaded, ws.spacesById, spaceId]);

  const page = (() => {
    switch (route.page) {
      case 'today':
        return <TodayPage ws={ws} spaceId={spaceId} selectedId={selected} onOpen={setSelected} mobile={mobile} userName={user?.displayName} onPickSpace={setSpaceId} />;
      case 'upcoming':
        return (
          <>
            <div className="page-head">
              <h1>Próximas</h1>
            </div>
            <UpcomingPage ws={ws} spaceId={spaceId} selectedId={selected} onOpen={setSelected} mobile={mobile} />
          </>
        );
      case 'db':
        return currentDb ? (
          <DatabasePage
            key={currentDb.id}
            ws={ws}
            database={currentDb}
            viewId={route.viewId ?? null}
            onPickView={(viewId) => setRoute({ page: 'db', id: currentDb.id, viewId })}
            spaceId={spaceId}
            selectedId={selected}
            onOpen={setSelected}
            onDeleted={() => setRoute({ page: 'today' })}
            mobile={mobile}
          />
        ) : null;
      case 'databases':
        return (
          <>
            <div className="page-head">
              <h1>Bases de datos</h1>
            </div>
            <div className="sidebar">
              <DatabaseList ws={ws} route={route} go={go} spaceId={spaceId} />
            </div>
          </>
        );
      case 'spaces':
        return (
          <>
            <div className="page-head">
              <h1>Espacios</h1>
            </div>
            <div className="sidebar">
              <SpaceList
                ws={ws}
                spaceId={spaceId}
                onPick={(id) => {
                  setSpaceId(id);
                  setRoute({ page: 'today' });
                }}
              />
              <div className="sidebar-foot">
                <ThemeToggle dark={dark} onToggle={toggleTheme} />
                <AccountButton user={user} sync={sync} />
              </div>
            </div>
          </>
        );
    }
  })();

  const captureDate = route.page === 'today' ? todayISO() : null;
  const captureDb = route.page === 'db' ? route.id : null;
  const overlays = (
    <>
      {selected && <DetailPanel key={selected} ws={ws} rowId={selected} onClose={() => setSelected(null)} mobile={mobile} />}
      {capture && (
        <QuickCapture
          ws={ws}
          spaceId={spaceId}
          databaseId={captureDb}
          defaultDate={captureDate}
          onClose={() => setCapture(false)}
          onCreated={(id) => !mobile && setSelected(id)}
        />
      )}
    </>
  );

  if (!ws.loaded) return null;

  return (
    <DarkContext.Provider value={dark}>
      {mobile ? (
        <div className="mobile">
          <main className="main">{page}</main>
          <button type="button" className="fab" aria-label="Agregar" onClick={() => setCapture(true)}>
            <Icon name="plus" size={26} stroke={2.4} color="#fff" />
          </button>
          <nav className="bottom-nav" aria-label="Secciones">
            {(
              [
                ['today', 'sun', 'Hoy'],
                ['upcoming', 'calendar', 'Próximas'],
                ['databases', 'database', 'Bases'],
                ['spaces', 'grid', 'Espacios'],
              ] as const
            ).map(([p, icon, label]) => {
              const active = route.page === p || (p === 'databases' && route.page === 'db');
              return (
                <button key={p} type="button" className={active ? 'active' : ''} aria-current={active ? 'page' : undefined} onClick={() => go({ page: p })}>
                  <Icon name={icon} size={22} />
                  {label}
                </button>
              );
            })}
          </nav>
          {overlays}
        </div>
      ) : (
        <div className="app">
          <Sidebar ws={ws} route={route} go={go} spaceId={spaceId} onPickSpace={setSpaceId} dark={dark} onToggleTheme={toggleTheme} user={user} sync={sync} />
          <main className="main">{page}</main>
          {overlays}
        </div>
      )}
    </DarkContext.Provider>
  );
}
