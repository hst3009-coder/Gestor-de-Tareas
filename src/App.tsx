import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient, NotionError } from './notion/client';
import { titleOf, type NotionPage } from './notion/model';
import { todayISO } from './domain/dates';
import { EVENTS_ID, isOpen, LISTS_ID, NOTES, NOTES_ID, RECIPES, RECIPES_ID, SOURCES, TASKS_ID, todayProgress, toItem } from './notion/sources';
import { cache, clearCache, refresh } from './notion/store';
import { AddTask } from './screens/AddTask';
import { CalendarScreen } from './screens/CalendarScreen';
import { CaptureScreen } from './screens/CaptureScreen';
import { ProjectsScreen, PROJECTS, tasksOf } from './screens/ProjectsScreen';
import { useBack } from './screens/back';
import { errorText, type Actions, type Notify } from './screens/context';
import { ItemSheet } from './screens/ItemSheet';
import { ListsScreen, type ListRef } from './screens/ListsScreen';
import { Settings } from './screens/Settings';
import { Appearance } from './screens/Appearance';
import { usePrefs } from './screens/prefs';
import { syncNotifications, upcoming, useReminders } from './screens/reminders';
import { RemindersSheet } from './screens/RemindersSheet';
import { HomeScreen } from './screens/HomeScreen';
import { MoreScreen } from './screens/MoreScreen';
import { NotesScreen } from './screens/NotesScreen';
import { TasksScreen } from './screens/TasksScreen';
import { Icon } from './ui/icons';

const TOKEN_KEY = 'notion-token';
const ALL = [...SOURCES, NOTES, RECIPES];
/** En Inicio van estas cinco; en el resto, el botón de capturar ocupa el centro. */
const NAV = [
  { id: 'inicio', label: 'Inicio', icon: 'home' },
  { id: 'tareas', label: 'Tareas', icon: 'task' },
  { id: 'notas', label: 'Notas', icon: 'doc' },
  { id: 'calendario', label: 'Calendario', icon: 'calendarDots' },
  { id: 'mas', label: 'Más', icon: 'dots4' },
] as const;
const TITLES = { inicio: 'Inicio', tareas: 'Tareas', notas: 'Notas', mas: 'Más', listas: 'Listas', proyectos: 'Proyectos', calendario: 'Calendario', capturar: 'Capturar' };
/** Pantallas que se abren desde Más. */
const SUB = ['listas', 'proyectos'];
/** Estas pantallas no traen su propia cabecera. */
const WITH_HEADER = ['mas', 'listas'];
type Tab = keyof typeof TITLES;

export default function App() {
  const [prefs, setPrefs] = usePrefs();
  const [panel, setPanel] = useState<'apariencia' | 'avisos' | null>(null);
  const reminders = useReminders();
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) ?? '');
  const client = useMemo(() => createClient({ token }), [token]);
  const [settings, setSettings] = useState(!token);
  const [adding, setAdding] = useState<{ title?: string; date?: string; onCreated?: () => void } | null>(null);
  const [tab, setTab] = useState<Tab>('inicio');
  const [list, setList] = useState<ListRef>(null);
  const [project, setProject] = useState<string | null>(null);
  // Con una lista o un proyecto abierto, "atrás" lo cierra su propia pantalla.
  /** A dónde vuelve "atrás" desde Calendario o Capturar. */
  const [origin, setOrigin] = useState<Tab>('inicio');
  useBack(tab !== 'inicio' && !SUB.includes(tab), () => {
    setTab(origin);
    setOrigin('inicio');
  });
  useBack(SUB.includes(tab) && !(tab === 'listas' && list !== null) && !(tab === 'proyectos' && project !== null), () => setTab('mas'));
  const [selected, setSelected] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const notify = useCallback<Notify>((message, undo) => {
    window.clearTimeout(timer.current);
    setToast({ message, undo });
    timer.current = window.setTimeout(() => setToast(null), 6000);
  }, []);
  const actions: Actions = { client, notify };

  const sync = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    const failed: string[] = [];
    for (const source of ALL) {
      try {
        await refresh(client, source.id);
      } catch (err) {
        if (err instanceof NotionError && err.status === 401) {
          setSettings(true);
          failed.push('Notion rechazó el token.');
          break;
        }
        failed.push(`${source.label}: ${errorText(err)}`);
      }
    }
    setErrors(failed);
    setLoading(false);
  }, [client, token]);

  useEffect(() => {
    void sync();
    const onVisible = () => {
      // Al salir de la app se quita el foco para que lo escrito se guarde.
      if (document.visibilityState === 'hidden') (document.activeElement as HTMLElement | null)?.blur();
      else void sync();
    };
    const onNetwork = () => {
      setOnline(navigator.onLine);
      if (navigator.onLine) void sync();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onNetwork);
    window.addEventListener('offline', onNetwork);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onNetwork);
      window.removeEventListener('offline', onNetwork);
    };
  }, [sync]);

  const data = useLiveQuery(async () => {
    const [pages, schemas] = await Promise.all([cache.pages.toArray(), cache.schemas.toArray()]);
    return { pages, schemas: new Map(schemas.map((s) => [s.id, s])) };
  }, []);

  const schemas = data?.schemas ?? new Map();
  const all = (data?.pages ?? []).flatMap((row) => {
    const source = ALL.find((s) => s.id === row.ds);
    const schema = schemas.get(row.ds);
    return source && schema ? [{ source, schema, page: row.page }] : [];
  });
  const pagesOf = (id: string) => all.filter((x) => x.source.id === id).map((x) => x.page);
  const items = all.filter((x) => SOURCES.includes(x.source) && isOpen(x.source, x.page, x.schema)).map((x) => toItem(x.source, x.page));
  const titles = new Map(all.map((x) => [x.page.id, titleOf(x.page)]));
  const open = all.find((x) => x.page.id === selected);
  const due = upcoming(
    items.map((i) => ({ id: i.page.id, title: i.title, start: i.page.properties[i.source.dateProp]?.date?.start ?? null })),
    reminders,
  );
  const dueKey = JSON.stringify(due.map((d) => [d.id, d.title, d.at.getTime()]));
  const loaded = !!data;
  useEffect(() => {
    // Hasta leer la copia local no se sabe qué hay: no se cancela nada.
    if (loaded) void syncNotifications(due);
  }, [dueKey, loaded, reminders]);
  const tasksSchema = schemas.get(TASKS_ID);
  const relatedTasks = (note: NotionPage) => {
    const projectId = (note.properties['Proyecto'] as { relation?: { id: string }[] } | undefined)?.relation?.[0]?.id;
    return projectId ? tasksOf(pagesOf(TASKS_ID), projectId).map((p) => toItem(SOURCES[0], p)) : [];
  };

  const saveToken = (next: string) => {
    if (next === token) return;
    if (next) localStorage.setItem(TOKEN_KEY, next);
    else localStorage.removeItem(TOKEN_KEY);
    // Otro token puede ser otro Notion: la copia local se vuelve a bajar.
    void clearCache().then(() => setToken(next));
  };

  return (
    <div className="n-app">
      {WITH_HEADER.includes(tab) && (
        <header className="n-head">
          <h1>{TITLES[tab]}</h1>
        </header>
      )}

      <main>
        {!online && <p className="n-banner">Sin conexión: ves lo último que se leyó y no se puede guardar.</p>}
        {errors.map((e) => (
          <p className="n-banner" key={e}>
            {e}
          </p>
        ))}
        {!token ? (
          <p className="empty">
            Conecta tu Notion para ver tus cosas.{' '}
            <button type="button" className="btn primary" onClick={() => setSettings(true)}>
              Abrir Ajustes
            </button>
          </p>
        ) : tab === 'inicio' ? (
          <HomeScreen
            items={items}
            notes={pagesOf(NOTES_ID)}
            everything={all}
            progress={todayProgress(pagesOf(TASKS_ID), tasksSchema, todayISO())}
            schemas={schemas}
            actions={actions}
            loading={loading}
            onOpen={setSelected}
            onGo={setTab}
            onSettings={() => setSettings(true)}
            onCapture={() => setTab('capturar')}
            prefs={prefs}
          />
        ) : tab === 'capturar' ? (
          <CaptureScreen
            inbox={items.filter((i) => !i.day && (i.source.kind === 'tarea' || i.source.kind === 'pendiente'))}
            noteSchema={schemas.get(NOTES_ID)}
            eventSchema={schemas.get(EVENTS_ID)}
            actions={actions}
            onOpen={setSelected}
            onTask={(title, onCreated) => setAdding({ title, onCreated })}
            onAll={() => setTab('tareas')}
            onBell={() => setPanel('avisos')}
          />
        ) : tab === 'tareas' ? (
          <TasksScreen items={items} doneToday={todayProgress(pagesOf(TASKS_ID), tasksSchema, todayISO()).done} schemas={schemas} actions={actions} loading={loading} onOpen={setSelected} />
        ) : tab === 'notas' ? (
          <NotesScreen notes={pagesOf(NOTES_ID)} schema={schemas.get(NOTES_ID)} actions={actions} loading={loading} onOpen={setSelected} onNew={() => {
            setOrigin('notas');
            setTab('capturar');
          }} />
        ) : tab === 'mas' ? (
          <MoreScreen
            onProjects={() => {
              setProject(null);
              setTab('proyectos');
            }}
            onCalendar={() => {
              setOrigin('mas');
              setTab('calendario');
            }}
            loading={loading}
            onLists={() => {
              setList(null);
              setTab('listas');
            }}
            onRefresh={() => void sync()}
            onAppearance={() => setPanel('apariencia')}
            onSettings={() => setSettings(true)}
          />
        ) : tab === 'proyectos' ? (
          <ProjectsScreen
            current={project}
            onPick={setProject}
            projects={pagesOf(PROJECTS.id)}
            tasks={pagesOf(TASKS_ID)}
            projectSchema={schemas.get(PROJECTS.id)}
            taskSchema={tasksSchema}
            actions={actions}
            loading={loading}
            onOpen={setSelected}
          />
        ) : tab === 'calendario' ? (
          <CalendarScreen
            entries={all
              .filter((x) => SOURCES.includes(x.source) && (x.source.include?.(x.page) ?? true))
              .map((x) => ({ item: toItem(x.source, x.page), done: !isOpen(x.source, x.page, x.schema) }))
              .filter((e) => e.item.day)}
            loading={loading}
            onOpen={setSelected}
            onAdd={(date) => setAdding({ date })}
            dots={prefs.dots}
          />
        ) : (
          <ListsScreen
            current={list}
            onPick={setList}
            lists={pagesOf(LISTS_ID)}
            recipes={pagesOf(RECIPES_ID)}
            listSchema={schemas.get(LISTS_ID)}
            recipeSchema={schemas.get(RECIPES_ID)}
            actions={actions}
            loading={loading}
            onOpen={setSelected}
          />
        )}
      </main>

      <nav className="bottom-nav n-nav" aria-label="Secciones">
        {(tab === 'inicio' ? NAV : [NAV[0], NAV[1], NAV[3], NAV[2], NAV[4]]).map((t) => {
          if (t.id === 'calendario' && tab !== 'inicio') {
            return (
              <button type="button" key="capturar" className="n-plus" aria-label="Capturar" disabled={!token} onClick={() => {
                setOrigin(tab);
                setTab('capturar');
              }}>
                <Icon name="plus" size={28} stroke={2.4} color="#fff" />
              </button>
            );
          }
          const active = tab === t.id || (t.id === 'mas' && SUB.includes(tab)) || (t.id === 'inicio' && tab === 'capturar');
          return (
            <button type="button" key={t.id} className={`${active ? 'active' : ''} ${t.id}`} aria-current={active ? 'page' : undefined} onClick={() => {
              setOrigin('inicio');
              setTab(t.id);
            }}>
              <Icon name={t.icon} size={26} />
              {t.label}
            </button>
          );
        })}
      </nav>
      {open && (
        <ItemSheet
          key={open.page.id}
          item={toItem(open.source, open.page)}
          schema={open.schema}
          titles={titles}
          projects={pagesOf(PROJECTS.id).map((p) => ({ id: p.id, title: titleOf(p) }))}
          related={open.source.kind === 'nota' ? relatedTasks(open.page) : []}
          taskSchema={tasksSchema}
          actions={actions}
          onClose={() => setSelected(null)}
          onOpen={setSelected}
        />
      )}
      {adding && tasksSchema && <AddTask schema={tasksSchema} actions={actions} initialTitle={adding.title} initialDate={adding.date} onCreated={adding.onCreated} onClose={() => setAdding(null)} />}
      {panel === 'apariencia' && <Appearance prefs={prefs} onChange={setPrefs} actions={actions} onClose={() => setPanel(null)} />}
      {panel === 'avisos' && (
        <RemindersSheet
          due={due}
          onClose={() => setPanel(null)}
          onOpen={(id) => {
            setPanel(null);
            setSelected(id);
          }}
        />
      )}
      {settings && <Settings token={token} onSave={saveToken} onClose={() => setSettings(false)} />}
      {toast && (
        <div className="n-toast" role="status">
          <span>{toast.message}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo!();
                setToast(null);
              }}
            >
              Deshacer
            </button>
          )}
        </div>
      )}
    </div>
  );
}
