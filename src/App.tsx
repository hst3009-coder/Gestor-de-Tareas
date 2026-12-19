import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient, NotionError } from './notion/client';
import { isOpen, LISTS_ID, RECIPES, RECIPES_ID, SOURCES, TASKS_ID, toItem } from './notion/sources';
import { cache, clearCache, refresh } from './notion/store';
import { AddTask } from './screens/AddTask';
import { useBack } from './screens/back';
import { errorText, type Actions, type Notify } from './screens/context';
import { ItemSheet } from './screens/ItemSheet';
import { ListsScreen, type ListRef } from './screens/ListsScreen';
import { Settings } from './screens/Settings';
import { TodayScreen } from './screens/TodayScreen';
import { Icon } from './ui/icons';

const TOKEN_KEY = 'notion-token';
const ALL = [...SOURCES, RECIPES];
const TABS = [
  { id: 'hoy', label: 'Hoy', icon: 'sun' },
  { id: 'listas', label: 'Listas', icon: 'list' },
] as const;

function useTheme() {
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('theme');
    return saved ? saved === 'dark' : !!window.matchMedia?.('(prefers-color-scheme: dark)').matches;
  });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#17181C' : '#F6F5F2');
  }, [dark]);
  const toggle = () =>
    setDark((d) => {
      localStorage.setItem('theme', d ? 'light' : 'dark');
      return !d;
    });
  return [dark, toggle] as const;
}

export default function App() {
  const [dark, toggleTheme] = useTheme();
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) ?? '');
  const client = useMemo(() => createClient({ token }), [token]);
  const [settings, setSettings] = useState(!token);
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('hoy');
  const [list, setList] = useState<ListRef>(null);
  useBack(tab !== 'hoy' && !(tab === 'listas' && list !== null), () => setTab('hoy'));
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
  const items = all.filter((x) => x.source !== RECIPES && isOpen(x.source, x.page, x.schema)).map((x) => toItem(x.source, x.page));
  const open = all.find((x) => x.page.id === selected);
  const tasksSchema = schemas.get(TASKS_ID);

  const saveToken = (next: string) => {
    if (next === token) return;
    if (next) localStorage.setItem(TOKEN_KEY, next);
    else localStorage.removeItem(TOKEN_KEY);
    // Otro token puede ser otro Notion: la copia local se vuelve a bajar.
    void clearCache().then(() => setToken(next));
  };

  return (
    <div className="n-app">
      <header className="n-head">
        <h1>{TABS.find((t) => t.id === tab)!.label}</h1>
        <button type="button" className="btn ghost" aria-label="Actualizar" disabled={loading || !token} onClick={() => void sync()}>
          <Icon name="cloud" />
        </button>
        <button type="button" className="btn ghost" aria-label="Cambiar tema" onClick={toggleTheme}>
          <Icon name={dark ? 'sun' : 'moon'} />
        </button>
        <button type="button" className="btn ghost" aria-label="Ajustes" onClick={() => setSettings(true)}>
          <Icon name="settings" />
        </button>
      </header>

      <main>
        {!online && <p className="n-banner">Sin conexión: ves lo último que se leyó y no se puede guardar.</p>}
        {errors.map((e) => (
          <p className="n-banner" key={e}>
            {e}
          </p>
        ))}
        {!token ? (
          <p className="empty">Conecta tu Notion en Ajustes para ver tus cosas.</p>
        ) : tab === 'hoy' ? (
          <TodayScreen items={items} schemas={schemas} actions={actions} loading={loading} onOpen={setSelected} />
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
        {TABS.map((t) => (
          <button
            type="button"
            key={t.id}
            className={tab === t.id ? 'active' : ''}
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => {
              if (tab === t.id) setList(null);
              setTab(t.id);
            }}
          >
            <Icon name={t.icon} size={22} />
            {t.label}
          </button>
        ))}
      </nav>
      {token && tasksSchema && tab === 'hoy' && (
        <button type="button" className="fab" aria-label="Nueva tarea" onClick={() => setAdding(true)}>
          <Icon name="plus" size={26} stroke={2.4} color="#fff" />
        </button>
      )}
      {open && <ItemSheet key={open.page.id} item={toItem(open.source, open.page)} schema={open.schema} actions={actions} onClose={() => setSelected(null)} />}
      {adding && tasksSchema && <AddTask schema={tasksSchema} actions={actions} onClose={() => setAdding(false)} />}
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
