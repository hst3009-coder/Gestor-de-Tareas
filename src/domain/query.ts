import { todayISO } from './dates';
import type { Database, Filter, ID, Row, Sort, View } from './types';
import { SPACE_PROP } from './types';
import { findProperty, isEmptyValue, plainValue, type RowContext } from './values';

/** Valor de filtro que siempre significa "la fecha de hoy". */
export const TODAY = '@hoy';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function rawValue(row: Row, propId: ID) {
  if (propId === SPACE_PROP) return row.spaceId;
  return row.values[propId];
}

export function matchesFilter(row: Row, f: Filter, db: Database, ctx: RowContext): boolean {
  const raw = rawValue(row, f.propertyId);
  const plain = plainValue(row, f.propertyId, db, ctx);
  switch (f.op) {
    case 'isEmpty':
      return isEmptyValue(plain as never);
    case 'isNotEmpty':
      return !isEmptyValue(plain as never);
    case 'checked':
      return raw === true;
    case 'unchecked':
      return raw !== true;
    case 'is':
    case 'isNot': {
      if (f.value === TODAY) return (plain === todayISO()) === (f.op === 'is');
      // Para select/espacio se compara el id guardado; para listas, si contiene ese id.
      const hit = Array.isArray(raw) ? raw.includes(f.value as string) : raw === f.value || plain === f.value;
      return f.op === 'is' ? hit : !hit;
    }
    case 'contains': {
      const needle = norm(String(f.value ?? ''));
      if (!needle) return true;
      const hay = Array.isArray(plain) ? plain.join(' ') : String(plain ?? '');
      return norm(hay).includes(needle);
    }
    case 'before':
    case 'onOrBefore':
    case 'after':
    case 'onOrAfter': {
      const value = f.value === TODAY ? todayISO() : f.value;
      if (typeof plain !== 'string' || typeof value !== 'string' || !value) return false;
      if (f.op === 'before') return plain < value;
      if (f.op === 'onOrBefore') return plain <= value;
      if (f.op === 'after') return plain > value;
      return plain >= value;
    }
  }
}

function compare(a: unknown, b: unknown): number {
  const ea = a === null || a === undefined || a === '' || (Array.isArray(a) && a.length === 0);
  const eb = b === null || b === undefined || b === '' || (Array.isArray(b) && b.length === 0);
  if (ea && eb) return 0;
  if (ea) return 1; // vacíos al final
  if (eb) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  const sa = Array.isArray(a) ? a.join(', ') : String(a);
  const sb = Array.isArray(b) ? b.join(', ') : String(b);
  return sa.localeCompare(sb, 'es', { sensitivity: 'base', numeric: true });
}

/** Orden de una propiedad de selección: el orden de sus opciones, no el alfabético. */
function selectRank(row: Row, propId: ID, db: Database): number | null {
  const prop = findProperty(db, propId);
  if (prop?.type !== 'select') return null;
  const idx = prop.options?.findIndex((o) => o.id === row.values[propId]) ?? -1;
  return idx === -1 ? Number.MAX_SAFE_INTEGER : idx;
}

export function sortRows(rows: Row[], sorts: Sort[], db: Database, ctx: RowContext): Row[] {
  const out = [...rows];
  out.sort((a, b) => {
    for (const s of sorts) {
      const ra = selectRank(a, s.propertyId, db);
      const rb = selectRank(b, s.propertyId, db);
      const c = ra !== null && rb !== null ? ra - rb : compare(plainValue(a, s.propertyId, db, ctx), plainValue(b, s.propertyId, db, ctx));
      if (c !== 0) return s.dir === 'asc' ? c : -c;
    }
    return a.order - b.order || a.createdAt - b.createdAt;
  });
  return out;
}

export interface Group {
  key: string;
  /** Id de la opción, espacio o valor que se guarda al soltar una tarjeta en el grupo. */
  value: string | boolean | null;
  label: string;
  color?: string;
  rows: Row[];
}

/** Agrupa por select, espacio o casilla. Los grupos siguen el orden de las opciones e incluyen los vacíos. */
export function groupRows(rows: Row[], groupBy: ID | null, db: Database, ctx: RowContext): Group[] {
  if (!groupBy) return [{ key: 'all', value: null, label: '', rows }];
  if (groupBy === SPACE_PROP) {
    const spaces = [...ctx.spacesById.values()].filter((s) => !s.deleted).sort((a, b) => a.order - b.order);
    const groups: Group[] = spaces.map((s) => ({ key: s.id, value: s.id, label: s.name, color: s.color, rows: [] }));
    const none: Group = { key: 'none', value: null, label: 'Sin espacio', rows: [] };
    for (const r of rows) (groups.find((g) => g.value === r.spaceId) ?? none).rows.push(r);
    return [...groups, none].filter((g) => g.rows.length || g.key !== 'none');
  }
  const prop = findProperty(db, groupBy);
  if (!prop) return [{ key: 'all', value: null, label: '', rows }];
  if (prop.type === 'checkbox') {
    return [
      { key: 'no', value: false, label: `${prop.name}: no`, rows: rows.filter((r) => r.values[prop.id] !== true) },
      { key: 'si', value: true, label: `${prop.name}: sí`, rows: rows.filter((r) => r.values[prop.id] === true) },
    ];
  }
  if (prop.type === 'select' || prop.type === 'multiSelect') {
    const opts = prop.options ?? [];
    const groups: Group[] = opts.map((o) => ({ key: o.id, value: o.id, label: o.name, color: o.color, rows: [] }));
    const none: Group = { key: 'none', value: null, label: `Sin ${prop.name.toLowerCase()}`, rows: [] };
    for (const r of rows) {
      const v = r.values[prop.id];
      const ids = Array.isArray(v) ? v : typeof v === 'string' ? [v] : [];
      const hits = groups.filter((g) => ids.includes(g.value as string));
      if (hits.length) hits.forEach((g) => g.rows.push(r));
      else none.rows.push(r);
    }
    return [...groups, none].filter((g) => g.rows.length || g.key !== 'none');
  }
  // Otros tipos: un grupo por valor distinto.
  const map = new Map<string, Group>();
  for (const r of rows) {
    const pv = plainValue(r, prop.id, db, ctx);
    const label = Array.isArray(pv) ? pv.join(', ') : pv === null ? '' : String(pv);
    const key = label || 'none';
    if (!map.has(key)) map.set(key, { key, value: null, label: label || `Sin ${prop.name.toLowerCase()}`, rows: [] });
    map.get(key)!.rows.push(r);
  }
  return [...map.values()].sort((a, b) => (a.key === 'none' ? 1 : b.key === 'none' ? -1 : compare(a.label, b.label)));
}

/** Filtra (todas las reglas a la vez), opcionalmente por espacio, y ordena según la vista. */
export function applyView(rows: Row[], view: Pick<View, 'filters' | 'sorts'>, db: Database, ctx: RowContext, spaceId?: ID | null): Row[] {
  const visible = rows.filter(
    (r) => !r.deleted && r.databaseId === db.id && (!spaceId || r.spaceId === spaceId) && view.filters.every((f) => matchesFilter(r, f, db, ctx)),
  );
  return sortRows(visible, view.sorts, db, ctx);
}
