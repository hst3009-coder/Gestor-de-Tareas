// Sincronización entre el dispositivo (Dexie) y Firestore, en users/{uid}/{tabla}/{id}.
// 1. Escucha los cambios de la nube y aplica los más nuevos (gana la última edición).
// 2. Cuando ya leyó lo que hay en la nube, sube lo pendiente (dirty = 1), y luego cada cambio local.

import { collection, doc, onSnapshot, writeBatch, type Firestore, type Unsubscribe } from 'firebase/firestore';
import { shouldApplyRemote } from '../domain/merge';
import type { Synced } from '../domain/types';
import { db, TABLES, type TableName } from './db';
import { onLocalChange } from './repo';
import { ensureSeed } from './seed';

export type SyncState = 'local' | 'connecting' | 'synced' | 'pending' | 'offline' | 'error';

let state: SyncState = 'local';
const subs = new Set<() => void>();
function setState(s: SyncState) {
  state = s;
  subs.forEach((fn) => fn());
}
export const syncStore = {
  get: () => state,
  subscribe: (fn: () => void) => {
    subs.add(fn);
    return () => subs.delete(fn);
  },
};

/** Firestore no acepta `undefined`: se limpia antes de subir. */
function toRemote<T extends { dirty?: number }>(item: T): Omit<T, 'dirty'> {
  const { dirty: _dirty, ...rest } = item;
  return JSON.parse(JSON.stringify(rest));
}

export async function applyRemote(table: TableName, remote: Synced): Promise<boolean> {
  return db.transaction('rw', db.table(table), async () => {
    const local = await db.table(table).get(remote.id);
    if (!shouldApplyRemote(local, remote)) return false;
    await db.table(table).put({ ...remote, dirty: 0 });
    return true;
  });
}

async function pushDirty(fs: Firestore, uid: string): Promise<void> {
  for (const table of TABLES) {
    const items = (await db.table(table).where('dirty').equals(1).toArray()) as (Synced & { dirty: number })[];
    for (let i = 0; i < items.length; i += 400) {
      const chunk = items.slice(i, i + 400);
      const batch = writeBatch(fs);
      for (const item of chunk) batch.set(doc(fs, 'users', uid, table, item.id), toRemote(item));
      await batch.commit();
      // Solo se limpia la marca si nadie editó la fila mientras subía.
      await db.transaction('rw', db.table(table), async () => {
        for (const item of chunk) {
          const cur = await db.table(table).get(item.id);
          if (cur && cur.updatedAt === item.updatedAt) await db.table(table).update(item.id, { dirty: 0 });
        }
      });
    }
  }
}

/**
 * Deja el dispositivo listo para la cuenta `uid` antes de sincronizar.
 * - Primera vez que se entra en este dispositivo: lo que ya había aquí pasa a esa cuenta (se sube).
 * - Misma cuenta de antes: no cambia nada.
 * - Otra cuenta: se borra lo local (era de la otra persona y ya está en su nube) y se baja lo de esta cuenta.
 * Devuelve true si tuvo que borrar.
 */
export async function prepareLocalFor(uid: string): Promise<boolean> {
  const owner = (await db.meta.get('owner'))?.value as string | undefined;
  if (owner === uid) return false;
  if (!owner) {
    await db.meta.put({ key: 'owner', value: uid });
    return false;
  }
  await db.transaction('rw', [...TABLES.map((t) => db.table(t)), db.meta], async () => {
    for (const t of TABLES) await db.table(t).clear();
    await db.meta.delete('seeded');
    await db.meta.put({ key: 'owner', value: uid });
  });
  await ensureSeed();
  return true;
}

/** Cambios hechos en este dispositivo que todavía no están en la nube. */
export async function pendingCount(): Promise<number> {
  let n = 0;
  for (const t of TABLES) n += await db.table(t).where('dirty').equals(1).count();
  return n;
}

export function startSync(fs: Firestore, uid: string): () => void {
  setState('connecting');
  let stopped = false;
  let stop: (() => void) | null = null;
  prepareLocalFor(uid)
    .then(() => {
      if (!stopped) stop = listen(fs, uid);
    })
    .catch((err) => {
      console.error('No se pudo preparar el dispositivo', err);
      setState('error');
    });
  return () => {
    stopped = true;
    stop?.();
    setState('local');
  };
}

function listen(fs: Firestore, uid: string): () => void {
  const loaded = new Set<TableName>();
  let ready = false;
  let pushing = false;
  let again = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const push = async () => {
    if (!ready) return;
    if (!navigator.onLine) return setState('offline');
    if (pushing) {
      again = true;
      return;
    }
    pushing = true;
    setState('pending');
    try {
      do {
        again = false;
        await pushDirty(fs, uid);
      } while (again);
      setState('synced');
    } catch (err) {
      console.error('No se pudo subir a Firebase', err);
      setState('error');
    } finally {
      pushing = false;
    }
  };
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(push, 600);
  };

  const unsubs: Unsubscribe[] = TABLES.map((table) =>
    onSnapshot(
      collection(fs, 'users', uid, table),
      { includeMetadataChanges: true },
      async (snap) => {
        for (const change of snap.docChanges()) {
          if (change.type === 'removed') continue; // los borrados viajan como deleted: true
          await applyRemote(table, change.doc.data() as Synced);
        }
        // Solo cuenta cuando la respuesta viene del servidor: así no se sube algo viejo encima de algo más nuevo.
        if (!snap.metadata.fromCache) loaded.add(table);
        if (!ready && loaded.size === TABLES.length) {
          ready = true;
          void push();
        }
      },
      (err) => {
        console.error('Error escuchando Firebase', err);
        setState('error');
      },
    ),
  );

  const offLocal = onLocalChange(schedule);
  const onOnline = () => (ready ? void push() : setState('connecting'));
  const onOffline = () => setState('offline');
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);

  return () => {
    clearTimeout(timer);
    unsubs.forEach((u) => u());
    offLocal();
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
  };
}
