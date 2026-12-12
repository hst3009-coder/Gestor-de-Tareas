import { vi } from 'vitest';

// Firestore falso en memoria: basta para probar la sincronización sin red ni credenciales.
const fake = vi.hoisted(() => {
  type Listener = { col: string; next: (snap: unknown) => void };
  const docs = new Map<string, Record<string, unknown>>();
  const listeners = new Set<Listener>();
  const colOf = (path: string) => path.split('/').slice(0, -1).join('/');
  const snap = (changes: { type: string; data: Record<string, unknown> }[]) => ({
    metadata: { fromCache: false },
    docChanges: () => changes.map((c) => ({ type: c.type, doc: { data: () => c.data } })),
  });
  return {
    docs,
    listeners,
    reset() {
      docs.clear();
      listeners.clear();
    },
    put(path: string, data: Record<string, unknown>) {
      docs.set(path, data);
      for (const l of listeners) if (l.col === colOf(path)) l.next(snap([{ type: 'modified', data }]));
    },
    collection: (_fs: unknown, ...p: string[]) => ({ path: p.join('/') }),
    doc: (_fs: unknown, ...p: string[]) => ({ path: p.join('/') }),
    onSnapshot(ref: { path: string }, _opts: unknown, next: (s: unknown) => void) {
      const l = { col: ref.path, next };
      listeners.add(l);
      const initial = [...docs].filter(([k]) => colOf(k) === ref.path).map(([, data]) => ({ type: 'added', data }));
      queueMicrotask(() => next(snap(initial)));
      return () => listeners.delete(l);
    },
    writeBatch() {
      const sets: [string, Record<string, unknown>][] = [];
      const self = {
        set(ref: { path: string }, data: Record<string, unknown>) {
          sets.push([ref.path, data]);
          return self;
        },
        async commit() {
          for (const [path, data] of sets) fake.put(path, data);
        },
      };
      return self;
    },
  };
});

vi.mock('firebase/firestore', () => ({
  collection: fake.collection,
  doc: fake.doc,
  onSnapshot: fake.onSnapshot,
  writeBatch: fake.writeBatch,
}));

import type { Firestore } from 'firebase/firestore';
import { db } from './db';
import * as repo from './repo';
import { ensureSeed, SEED } from './seed';
import { pendingCount, prepareLocalFor, startSync, syncStore } from './sync';

const fs = {} as Firestore;

beforeEach(async () => {
  fake.reset();
  await db.delete();
  await db.open();
  await ensureSeed();
});

describe('cuenta del dispositivo', () => {
  it('la primera cuenta que entra se queda con lo que ya había', async () => {
    const id = await repo.createRow(SEED.tasks, { title: 'Hecha sin cuenta' });
    expect(await prepareLocalFor('ana')).toBe(false);
    expect(await db.rows.get(id)).toBeTruthy();
    expect(await prepareLocalFor('ana')).toBe(false);
  });

  it('si entra otra cuenta, borra lo local de la anterior y vuelve a crear lo básico', async () => {
    await prepareLocalFor('ana');
    await repo.createRow(SEED.tasks, { title: 'De Ana' });
    expect(await prepareLocalFor('beto')).toBe(true);
    expect(await db.rows.count()).toBe(0);
    expect(await db.spaces.count()).toBe(4);
  });
});

describe('sincronización', () => {
  it('sube lo pendiente, baja lo de la nube y respeta la edición más nueva', async () => {
    const local = await repo.createRow(SEED.tasks, { title: 'Desde la PC' });
    fake.docs.set('users/ana/rows/r-celular', {
      id: 'r-celular',
      databaseId: SEED.tasks,
      spaceId: null,
      title: 'Desde el celular',
      values: {},
      checklist: [],
      notes: '',
      order: 1,
      createdAt: 5,
      updatedAt: Date.now() + 1000,
    });
    // Una versión vieja en la nube de un espacio que se editó aquí después.
    await repo.updateSpace(SEED.spaces.suplidora, { name: 'Suplidora H&A' });
    fake.docs.set(`users/ana/spaces/${SEED.spaces.suplidora}`, { ...(await db.spaces.get(SEED.spaces.suplidora))!, name: 'Viejo', updatedAt: 2, dirty: undefined });

    const stop = startSync(fs, 'ana');
    await vi.waitFor(() => expect(syncStore.get()).toBe('synced'), { timeout: 3000 });

    expect((await db.rows.get('r-celular'))?.title).toBe('Desde el celular');
    expect(fake.docs.get(`users/ana/rows/${local}`)?.title).toBe('Desde la PC');
    expect(fake.docs.get(`users/ana/rows/${local}`)).not.toHaveProperty('dirty');
    expect((await db.spaces.get(SEED.spaces.suplidora))?.name).toBe('Suplidora H&A');
    expect(fake.docs.get(`users/ana/spaces/${SEED.spaces.suplidora}`)?.name).toBe('Suplidora H&A');
    expect(await pendingCount()).toBe(0);

    // Un cambio local después de conectar también sube.
    await repo.updateRow(local, { title: 'Editada' });
    await vi.waitFor(() => expect(fake.docs.get(`users/ana/rows/${local}`)?.title).toBe('Editada'), { timeout: 3000 });

    // Y un cambio que llega de otro dispositivo se aplica aquí.
    fake.put('users/ana/rows/r-celular', { ...fake.docs.get('users/ana/rows/r-celular')!, title: 'Cambiada en el celular', updatedAt: Date.now() + 5000 });
    await vi.waitFor(async () => expect((await db.rows.get('r-celular'))?.title).toBe('Cambiada en el celular'));

    stop();
    expect(syncStore.get()).toBe('local');
  });
});
