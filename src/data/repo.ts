// Todas las escrituras pasan por aquí: guardan primero en el dispositivo (Dexie) y marcan el cambio
// como pendiente de subir. La sincronización con Firebase lo sube cuando hay conexión.

import { addDays, todayISO } from '../domain/dates';
import { newId } from '../domain/ids';
import type {
  CellValue,
  ChecklistItem,
  Color,
  Database,
  DatabaseKind,
  ID,
  Property,
  Row,
  Space,
  View,
  ViewType,
} from '../domain/types';
import { SPACE_PROP, TITLE_PROP } from '../domain/types';
import { db, type Local } from './db';

type Listener = () => void;
const listeners = new Set<Listener>();
/** Avisa a la sincronización que hay cambios locales. */
export function onLocalChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const changed = () => listeners.forEach((fn) => fn());

function stamp<T extends object>(obj: T, now = Date.now()): T & { updatedAt: number; dirty: 1 } {
  return { ...obj, updatedAt: now, dirty: 1 };
}

function fresh<T extends object>(obj: T): T & { id: ID; createdAt: number; updatedAt: number; dirty: 1 } {
  const now = Date.now();
  return { id: newId(), createdAt: now, ...obj, updatedAt: now, dirty: 1 };
}

async function nextOrder(table: 'spaces' | 'databases' | 'views' | 'rows', where?: { key: string; value: ID }): Promise<number> {
  const items = where ? await db.table(table).where(where.key).equals(where.value).toArray() : await db.table(table).toArray();
  return items.reduce((max: number, i: { order: number }) => Math.max(max, i.order), 0) + 1;
}

// ───────────── Espacios ─────────────

export async function createSpace(input: { name: string; color: Color; icon?: string }): Promise<ID> {
  const space = fresh<Omit<Space, 'id' | 'createdAt' | 'updatedAt'>>({
    name: input.name.trim(),
    color: input.color,
    icon: (input.icon?.trim() || input.name.trim()[0] || '•').slice(0, 2).toUpperCase(),
    order: await nextOrder('spaces'),
  });
  await db.spaces.add(space as Local<Space>);
  changed();
  return space.id;
}

export async function updateSpace(id: ID, patch: Partial<Pick<Space, 'name' | 'color' | 'icon' | 'order'>>): Promise<void> {
  const cur = await db.spaces.get(id);
  if (!cur) return;
  await db.spaces.put(stamp({ ...cur, ...patch }));
  changed();
}

/** Borra el espacio; sus filas quedan "sin espacio" y sus bases pasan a servir para todos. */
export async function deleteSpace(id: ID): Promise<void> {
  await db.transaction('rw', db.spaces, db.rows, db.databases, async () => {
    const cur = await db.spaces.get(id);
    if (!cur) return;
    await db.spaces.put(stamp({ ...cur, deleted: true }));
    const now = Date.now();
    for (const r of await db.rows.where('spaceId').equals(id).toArray()) await db.rows.put(stamp({ ...r, spaceId: null }, now));
    for (const d of await db.databases.where('spaceId').equals(id).toArray()) await db.databases.put(stamp({ ...d, spaceId: null }, now));
  });
  changed();
}

// ───────────── Bases de datos ─────────────

export function defaultView(databaseId: ID, type: ViewType, extra: Partial<View> = {}): Omit<View, 'id' | 'createdAt' | 'updatedAt'> {
  const names: Record<ViewType, string> = {
    list: 'Lista',
    board: 'Tablero',
    calendar: 'Calendario',
    table: 'Tabla',
    gallery: 'Galería',
    timeline: 'Línea de tiempo',
    chart: 'Gráfico',
  };
  return { databaseId, name: names[type], type, filters: [], sorts: [], groupBy: null, dateProperty: null, order: 0, ...extra };
}

export async function createDatabase(input: {
  name: string;
  spaceId: ID | null;
  color: Color;
  icon?: string;
  titleLabel?: string;
  description?: string;
  kind?: DatabaseKind;
  properties?: Property[];
}): Promise<ID> {
  const base = fresh<Omit<Database, 'id' | 'createdAt' | 'updatedAt'>>({
    name: input.name.trim(),
    spaceId: input.spaceId,
    color: input.color,
    icon: input.icon ?? 'database',
    titleLabel: input.titleLabel?.trim() || 'Nombre',
    description: input.description ?? '',
    kind: input.kind ?? 'custom',
    properties: input.properties ?? [],
    roles: {},
    order: await nextOrder('databases'),
  });
  await db.transaction('rw', db.databases, db.views, async () => {
    await db.databases.add(base as Local<Database>);
    await db.views.add(fresh({ ...defaultView(base.id, 'table'), order: 1 }) as Local<View>);
    await db.views.add(fresh({ ...defaultView(base.id, 'list'), order: 2 }) as Local<View>);
  });
  changed();
  return base.id;
}

export async function updateDatabase(id: ID, patch: Partial<Omit<Database, 'id' | 'createdAt'>>): Promise<void> {
  const cur = await db.databases.get(id);
  if (!cur) return;
  await db.databases.put(stamp({ ...cur, ...patch }));
  changed();
}

/** Quita de las demás bases las relaciones (y sus resúmenes) que apuntan a la base borrada. */
export async function deleteDatabase(id: ID): Promise<void> {
  await db.transaction('rw', db.databases, db.rows, db.views, async () => {
    const cur = await db.databases.get(id);
    if (!cur) return;
    const now = Date.now();
    await db.databases.put(stamp({ ...cur, deleted: true }, now));
    for (const r of await db.rows.where('databaseId').equals(id).toArray()) await db.rows.put(stamp({ ...r, deleted: true }, now));
    for (const v of await db.views.where('databaseId').equals(id).toArray()) await db.views.put(stamp({ ...v, deleted: true }, now));
    for (const other of await db.databases.toArray()) {
      if (other.id === id || other.deleted) continue;
      const gone = other.properties.filter((p) => p.type === 'relation' && p.relation?.databaseId === id).map((p) => p.id);
      if (gone.length) await removeProps(other, gone, now);
    }
  });
  changed();
}

// ───────────── Propiedades ─────────────

/** Quita propiedades de una base, con los resúmenes que dependen de ellas y su uso en vistas. Llamar dentro de una transacción. */
async function removeProps(database: Local<Database>, propIds: ID[], now: number): Promise<void> {
  const ids = new Set(propIds);
  // Un resumen que usa una relación quitada también se quita.
  for (const p of database.properties) if (p.rollup && ids.has(p.rollup.relationPropertyId)) ids.add(p.id);
  const roles = { ...database.roles };
  if (roles.dateProperty && ids.has(roles.dateProperty)) delete roles.dateProperty;
  if (roles.statusProperty && ids.has(roles.statusProperty)) {
    delete roles.statusProperty;
    delete roles.doneOption;
    delete roles.todoOption;
  }
  await db.databases.put(stamp({ ...database, roles, properties: database.properties.filter((p) => !ids.has(p.id)) }, now));
  for (const v of await db.views.where('databaseId').equals(database.id).toArray()) {
    const next = {
      ...v,
      filters: v.filters.filter((f) => !ids.has(f.propertyId)),
      sorts: v.sorts.filter((s) => !ids.has(s.propertyId)),
      groupBy: v.groupBy && ids.has(v.groupBy) ? null : v.groupBy,
      dateProperty: v.dateProperty && ids.has(v.dateProperty) ? null : v.dateProperty,
    };
    if (JSON.stringify(next) !== JSON.stringify(v)) await db.views.put(stamp(next, now));
  }
  for (const r of await db.rows.where('databaseId').equals(database.id).toArray()) {
    if (propIds.some((p) => p in r.values)) {
      const values = { ...r.values };
      propIds.forEach((p) => delete values[p]);
      await db.rows.put(stamp({ ...r, values }, now));
    }
  }
}

/**
 * Agrega una propiedad. Si es una relación con otra base, crea también la relación de vuelta
 * en esa base (con el nombre `reverseName`), para que quede ligada en los dos sentidos.
 */
export async function addProperty(databaseId: ID, prop: Omit<Property, 'id'>, reverseName?: string): Promise<ID> {
  const id = newId();
  await db.transaction('rw', db.databases, async () => {
    const cur = await db.databases.get(databaseId);
    if (!cur) return;
    const now = Date.now();
    const property: Property = { ...prop, id };
    if (prop.type === 'relation' && prop.relation) {
      const targetId = prop.relation.databaseId;
      if (targetId === databaseId) {
        property.relation = { databaseId: targetId };
      } else {
        const target = await db.databases.get(targetId);
        if (target) {
          const reverseId = newId();
          property.relation = { databaseId: targetId, reversePropertyId: reverseId };
          const reverse: Property = {
            id: reverseId,
            name: reverseName?.trim() || cur.name,
            type: 'relation',
            relation: { databaseId, reversePropertyId: id },
          };
          await db.databases.put(stamp({ ...target, properties: [...target.properties, reverse] }, now));
        }
      }
    }
    await db.databases.put(stamp({ ...cur, properties: [...cur.properties, property] }, now));
  });
  changed();
  return id;
}

export async function updateProperty(databaseId: ID, propId: ID, patch: Partial<Omit<Property, 'id' | 'type' | 'relation'>>): Promise<void> {
  const cur = await db.databases.get(databaseId);
  if (!cur) return;
  await db.databases.put(stamp({ ...cur, properties: cur.properties.map((p) => (p.id === propId ? { ...p, ...patch } : p)) }));
  changed();
}

/** Borra una propiedad. Si es una relación de dos sentidos, borra también la de vuelta. */
export async function deleteProperty(databaseId: ID, propId: ID): Promise<void> {
  await db.transaction('rw', db.databases, db.views, db.rows, async () => {
    const cur = await db.databases.get(databaseId);
    const prop = cur?.properties.find((p) => p.id === propId);
    if (!cur || !prop) return;
    const now = Date.now();
    await removeProps(cur, [propId], now);
    const rel = prop.relation;
    if (prop.type === 'relation' && rel?.reversePropertyId && rel.databaseId !== databaseId) {
      const target = await db.databases.get(rel.databaseId);
      if (target) await removeProps(target, [rel.reversePropertyId], now);
    }
  });
  changed();
}

// ───────────── Filas ─────────────

export async function createRow(databaseId: ID, init: Partial<Pick<Row, 'title' | 'spaceId' | 'values' | 'checklist' | 'notes'>> = {}): Promise<ID> {
  const database = await db.databases.get(databaseId);
  const values = { ...(init.values ?? {}) };
  // Una tarea nueva arranca en "Pendiente" si la base tiene estado.
  if (database?.roles.statusProperty && database.roles.todoOption && values[database.roles.statusProperty] === undefined) {
    values[database.roles.statusProperty] = database.roles.todoOption;
  }
  const row = fresh<Omit<Row, 'id' | 'createdAt' | 'updatedAt'>>({
    databaseId,
    spaceId: init.spaceId ?? database?.spaceId ?? null,
    title: init.title?.trim() ?? '',
    values,
    checklist: init.checklist ?? [],
    notes: init.notes ?? '',
    order: await nextOrder('rows', { key: 'databaseId', value: databaseId }),
  });
  await db.transaction('rw', db.rows, db.databases, async () => {
    await db.rows.add(row as Local<Row>);
    // Si nace con relaciones, ligarlas también del otro lado.
    for (const [propId, v] of Object.entries(values)) {
      const prop = database?.properties.find((p) => p.id === propId);
      if (prop?.type === 'relation' && Array.isArray(v)) await syncReverse(row.id, prop, [], v);
    }
  });
  changed();
  return row.id;
}

export async function updateRow(id: ID, patch: Partial<Pick<Row, 'title' | 'spaceId' | 'notes' | 'order' | 'checklist'>>): Promise<void> {
  const cur = await db.rows.get(id);
  if (!cur) return;
  await db.rows.put(stamp({ ...cur, ...patch }));
  changed();
}

/** Mantiene la relación de vuelta al cambiar una relación. Llamar dentro de una transacción con rows y databases. */
async function syncReverse(rowId: ID, prop: Property, before: string[], after: string[]): Promise<void> {
  const rel = prop.relation;
  if (!rel?.reversePropertyId) return;
  const added = after.filter((x) => !before.includes(x));
  const removed = before.filter((x) => !after.includes(x));
  const now = Date.now();
  for (const otherId of [...added, ...removed]) {
    const other = await db.rows.get(otherId);
    if (!other) continue;
    const cur = Array.isArray(other.values[rel.reversePropertyId]) ? (other.values[rel.reversePropertyId] as string[]) : [];
    const next = added.includes(otherId) ? [...new Set([...cur, rowId])] : cur.filter((x) => x !== rowId);
    await db.rows.put(stamp({ ...other, values: { ...other.values, [rel.reversePropertyId]: next } }, now));
  }
}

export async function setValue(rowId: ID, propId: ID, value: CellValue): Promise<void> {
  if (propId === TITLE_PROP) return updateRow(rowId, { title: String(value ?? '') });
  if (propId === SPACE_PROP) return updateRow(rowId, { spaceId: (value as string) || null });
  await db.transaction('rw', db.rows, db.databases, async () => {
    const row = await db.rows.get(rowId);
    if (!row) return;
    const database = await db.databases.get(row.databaseId);
    const prop = database?.properties.find((p) => p.id === propId);
    if (prop?.type === 'rollup') return; // se calcula solo
    if (prop?.type === 'relation') {
      const before = Array.isArray(row.values[propId]) ? (row.values[propId] as string[]) : [];
      const after = Array.isArray(value) ? value : [];
      await db.rows.put(stamp({ ...row, values: { ...row.values, [propId]: after } }));
      await syncReverse(rowId, prop, before, after);
      return;
    }
    await db.rows.put(stamp({ ...row, values: { ...row.values, [propId]: value } }));
  });
  changed();
}

/** Borra la fila y la quita de las relaciones de otras filas. */
export async function deleteRow(id: ID): Promise<void> {
  await db.transaction('rw', db.rows, db.databases, async () => {
    const row = await db.rows.get(id);
    if (!row) return;
    const database = await db.databases.get(row.databaseId);
    for (const prop of database?.properties ?? []) {
      const v = row.values[prop.id];
      if (prop.type === 'relation' && Array.isArray(v)) await syncReverse(id, prop, v, []);
    }
    await db.rows.put(stamp({ ...row, deleted: true }));
  });
  changed();
}

/** Marca o desmarca como hecha usando el estado de la base (Hecha ↔ Pendiente). */
export async function toggleDone(rowId: ID): Promise<void> {
  const row = await db.rows.get(rowId);
  const database = row && (await db.databases.get(row.databaseId));
  const { statusProperty, doneOption, todoOption } = database?.roles ?? {};
  if (!row || !statusProperty || !doneOption) return;
  const isDone = row.values[statusProperty] === doneOption;
  await setValue(rowId, statusProperty, isDone ? todoOption ?? null : doneOption);
}

/** Pasa la fecha de la fila a mañana. */
export async function moveToTomorrow(rowId: ID): Promise<void> {
  const row = await db.rows.get(rowId);
  const database = row && (await db.databases.get(row.databaseId));
  const dateProp = database?.roles.dateProperty;
  if (!row || !dateProp) return;
  await setValue(rowId, dateProp, addDays(todayISO(), 1));
}

// ───────────── Casillas (to-do / subtareas) ─────────────

async function editChecklist(rowId: ID, fn: (items: ChecklistItem[]) => ChecklistItem[]): Promise<void> {
  const row = await db.rows.get(rowId);
  if (!row) return;
  await db.rows.put(stamp({ ...row, checklist: fn(row.checklist) }));
  changed();
}

export const addChecklistItem = (rowId: ID, text: string) =>
  editChecklist(rowId, (items) => [...items, { id: newId(), text: text.trim(), done: false }]);
export const toggleChecklistItem = (rowId: ID, itemId: ID) =>
  editChecklist(rowId, (items) => items.map((i) => (i.id === itemId ? { ...i, done: !i.done } : i)));
export const renameChecklistItem = (rowId: ID, itemId: ID, text: string) =>
  editChecklist(rowId, (items) => items.map((i) => (i.id === itemId ? { ...i, text } : i)));
export const removeChecklistItem = (rowId: ID, itemId: ID) =>
  editChecklist(rowId, (items) => items.filter((i) => i.id !== itemId));

// ───────────── Vistas ─────────────

export async function createView(databaseId: ID, type: ViewType, extra: Partial<View> = {}): Promise<ID> {
  const view = fresh({ ...defaultView(databaseId, type, extra), order: await nextOrder('views', { key: 'databaseId', value: databaseId }) });
  await db.views.add(view as Local<View>);
  changed();
  return view.id;
}

export async function updateView(id: ID, patch: Partial<Omit<View, 'id' | 'createdAt' | 'databaseId'>>): Promise<void> {
  const cur = await db.views.get(id);
  if (!cur) return;
  await db.views.put(stamp({ ...cur, ...patch }));
  changed();
}

export async function deleteView(id: ID): Promise<void> {
  const cur = await db.views.get(id);
  if (!cur) return;
  await db.views.put(stamp({ ...cur, deleted: true }));
  changed();
}
