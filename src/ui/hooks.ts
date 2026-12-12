import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { db } from '../data/db';
import { firebase } from '../data/firebase';
import { startSync, syncStore } from '../data/sync';
import type { Database, ID, Row, Space, View } from '../domain/types';
import type { RowContext } from '../domain/values';

export interface Workspace extends RowContext {
  spaces: Space[];
  databases: Database[];
  views: View[];
  rows: Row[];
  databasesById: Map<ID, Database>;
  loaded: boolean;
}

/** Todo lo guardado en el dispositivo, al día: cualquier cambio (local o de la nube) refresca la pantalla. */
export function useWorkspace(): Workspace {
  const data = useLiveQuery(async () => {
    const [spaces, databases, views, rows] = await Promise.all([
      db.spaces.orderBy('order').toArray(),
      db.databases.orderBy('order').toArray(),
      db.views.orderBy('order').toArray(),
      db.rows.toArray(),
    ]);
    const live = <T extends { deleted?: boolean }>(xs: T[]) => xs.filter((x) => !x.deleted);
    return { spaces: live(spaces), databases: live(databases), views: live(views), rows: live(rows) };
  }, []);
  return useMemo(() => {
    const d = data ?? { spaces: [], databases: [], views: [], rows: [] };
    return {
      ...d,
      loaded: !!data,
      rowsById: new Map(d.rows.map((r) => [r.id, r])),
      spacesById: new Map(d.spaces.map((s) => [s.id, s])),
      databasesById: new Map(d.databases.map((x) => [x.id, x])),
    };
  }, [data]);
}

export type ThemeChoice = 'light' | 'dark';

function initialTheme(): ThemeChoice {
  const saved = localStorage.getItem('theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useTheme(): [ThemeChoice, () => void] {
  const [theme, setTheme] = useState<ThemeChoice>(initialTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#17181C' : '#5B5BD6');
  }, [theme]);
  const toggle = () =>
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark';
      localStorage.setItem('theme', next);
      return next;
    });
  return [theme, toggle];
}

export function useIsMobile(breakpoint = 820): boolean {
  const query = `(max-width: ${breakpoint}px)`;
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(query);
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
  );
}

/** Sesión de Firebase. Al entrar, arranca la sincronización; al salir, la para. */
export function useAuth(): { user: User | null; ready: boolean } {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!firebase());
  useEffect(() => {
    const fb = firebase();
    if (!fb) return;
    return onAuthStateChanged(fb.auth, (u) => {
      setUser(u);
      setReady(true);
    });
  }, []);
  useEffect(() => {
    const fb = firebase();
    if (!fb || !user) return;
    return startSync(fb.firestore, user.uid);
  }, [user]);
  return { user, ready };
}

export function useSyncState() {
  return useSyncExternalStore(syncStore.subscribe, syncStore.get);
}
