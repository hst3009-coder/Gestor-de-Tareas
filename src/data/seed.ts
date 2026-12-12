// Primer arranque: crea los espacios y las dos bases de datos de partida (Tareas y Listas de to-do),
// ligadas entre sí. No crea tareas de ejemplo: las filas las pones tú.
//
// Los ids son fijos y la fecha de edición es 1, así que si abres la app en otro dispositivo y
// entras con la misma cuenta, estas piezas se juntan con las tuyas en vez de duplicarse, y
// cualquier cambio que hayas hecho gana.

import type { Database, Space, View } from '../domain/types';
import { db, type Local } from './db';
import { defaultView } from './repo';

const T0 = 1;
const base = { createdAt: T0, updatedAt: T0, dirty: 1 as const };

export const SEED = {
  spaces: { suplidora: 'sp-suplidora', banca: 'sp-banca', unphu: 'sp-unphu', personal: 'sp-personal' },
  tasks: 'db-tareas',
  todo: 'db-listas',
  p: {
    status: 'p-estado',
    date: 'p-fecha',
    priority: 'p-prioridad',
    tags: 'p-etiquetas',
    list: 'p-lista',
    progress: 'p-avance',
    task: 'p-tarea',
    archived: 'p-archivada',
  },
  o: { todo: 'o-pendiente', doing: 'o-en-curso', done: 'o-hecha', high: 'o-alta', mid: 'o-media', low: 'o-baja' },
};

export function seedData(): { spaces: Local<Space>[]; databases: Local<Database>[]; views: Local<View>[] } {
  const { p, o } = SEED;
  const spaces: Local<Space>[] = [
    { ...base, id: SEED.spaces.suplidora, name: 'Suplidora', color: 'orange', icon: 'S', order: 1 },
    { ...base, id: SEED.spaces.banca, name: 'Banca', color: 'green', icon: 'B', order: 2 },
    { ...base, id: SEED.spaces.unphu, name: 'UNPHU', color: 'blue', icon: 'U', order: 3 },
    { ...base, id: SEED.spaces.personal, name: 'Personal', color: 'pink', icon: 'P', order: 4 },
  ];

  const tasks: Local<Database> = {
    ...base,
    id: SEED.tasks,
    name: 'Tareas',
    spaceId: null,
    icon: 'check',
    color: 'purple',
    titleLabel: 'Tarea',
    description: 'Cada fila es una tarea con sus propiedades.',
    kind: 'tasks',
    order: 1,
    properties: [
      {
        id: p.status,
        name: 'Estado',
        type: 'select',
        options: [
          { id: o.todo, name: 'Pendiente', color: 'gray' },
          { id: o.doing, name: 'En curso', color: 'purple' },
          { id: o.done, name: 'Hecha', color: 'green' },
        ],
      },
      { id: p.date, name: 'Fecha', type: 'date' },
      {
        id: p.priority,
        name: 'Prioridad',
        type: 'select',
        options: [
          { id: o.high, name: 'Alta', color: 'orange' },
          { id: o.mid, name: 'Media', color: 'yellow' },
          { id: o.low, name: 'Baja', color: 'gray' },
        ],
      },
      { id: p.tags, name: 'Etiquetas', type: 'multiSelect', options: [] },
      { id: p.list, name: 'Lista de to-do', type: 'relation', relation: { databaseId: SEED.todo, reversePropertyId: p.task } },
      { id: p.progress, name: 'Avance', type: 'rollup', rollup: { relationPropertyId: p.list, fn: 'checklistProgress' } },
    ],
    roles: { dateProperty: p.date, statusProperty: p.status, doneOption: o.done, todoOption: o.todo },
  };

  const todo: Local<Database> = {
    ...base,
    id: SEED.todo,
    name: 'Listas de to-do',
    spaceId: null,
    icon: 'list',
    color: 'green',
    titleLabel: 'Lista',
    description: 'Cada fila es una lista de casillas que se puede ligar a una tarea.',
    kind: 'todo',
    order: 2,
    properties: [
      { id: p.task, name: 'Tarea relacionada', type: 'relation', relation: { databaseId: SEED.tasks, reversePropertyId: p.list } },
      { id: p.archived, name: 'Archivada', type: 'checkbox' },
    ],
    roles: {},
  };

  const v = (id: string, view: Omit<View, 'id' | 'createdAt' | 'updatedAt'>): Local<View> => ({ ...base, id, ...view });
  const byDate = [{ propertyId: p.date, dir: 'asc' as const }];
  const views: Local<View>[] = [
    v('v-tareas-lista', { ...defaultView(SEED.tasks, 'list'), sorts: byDate, order: 1 }),
    v('v-tareas-tablero', { ...defaultView(SEED.tasks, 'board'), groupBy: p.status, sorts: byDate, order: 2 }),
    v('v-tareas-calendario', { ...defaultView(SEED.tasks, 'calendar'), dateProperty: p.date, order: 3 }),
    v('v-tareas-tabla', { ...defaultView(SEED.tasks, 'table'), sorts: byDate, order: 4 }),
    v('v-listas-lista', {
      ...defaultView(SEED.todo, 'list'),
      filters: [{ id: 'f-no-archivada', propertyId: p.archived, op: 'unchecked' }],
      order: 1,
    }),
    v('v-listas-tabla', { ...defaultView(SEED.todo, 'table'), order: 2 }),
  ];

  return { spaces, databases: [tasks, todo], views };
}

/** Crea lo de partida solo si este dispositivo no tiene nada todavía. */
export async function ensureSeed(): Promise<void> {
  await db.transaction('rw', db.spaces, db.databases, db.views, db.meta, async () => {
    if (await db.meta.get('seeded')) return;
    const anything = (await db.spaces.count()) + (await db.databases.count());
    if (anything === 0) {
      const data = seedData();
      await db.spaces.bulkPut(data.spaces);
      await db.databases.bulkPut(data.databases);
      await db.views.bulkPut(data.views);
    }
    await db.meta.put({ key: 'seeded', value: true });
  });
}
