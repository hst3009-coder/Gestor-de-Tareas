import type { CellValue, Database, ID, Property, Row, Space } from './types';
import { SPACE_PROP, TITLE_PROP } from './types';

export interface RowContext {
  rowsById: Map<ID, Row>;
  spacesById: Map<ID, Space>;
}

export type RollupResult =
  | { kind: 'progress'; done: number; total: number }
  | { kind: 'number'; value: number }
  | { kind: 'empty' };

export function findProperty(db: Database, id: ID): Property | undefined {
  return db.properties.find((p) => p.id === id);
}

export function relatedRows(row: Row, relationPropId: ID, ctx: RowContext): Row[] {
  const ids = row.values[relationPropId];
  if (!Array.isArray(ids)) return [];
  return ids.map((id) => ctx.rowsById.get(id)).filter((r): r is Row => !!r && !r.deleted);
}

export function computeRollup(row: Row, prop: Property, ctx: RowContext): RollupResult {
  const cfg = prop.rollup;
  if (!cfg) return { kind: 'empty' };
  const rel = relatedRows(row, cfg.relationPropertyId, ctx);
  switch (cfg.fn) {
    case 'count':
      return { kind: 'number', value: rel.length };
    case 'checklistProgress': {
      const items = rel.flatMap((r) => r.checklist);
      if (items.length === 0) return { kind: 'empty' };
      return { kind: 'progress', done: items.filter((i) => i.done).length, total: items.length };
    }
    case 'percentChecked':
    case 'countChecked': {
      if (!cfg.targetPropertyId || rel.length === 0) return { kind: 'empty' };
      const done = rel.filter((r) => r.values[cfg.targetPropertyId!] === true).length;
      return cfg.fn === 'countChecked'
        ? { kind: 'number', value: done }
        : { kind: 'progress', done, total: rel.length };
    }
    case 'sum': {
      if (!cfg.targetPropertyId) return { kind: 'empty' };
      const value = rel.reduce((acc, r) => {
        const v = r.values[cfg.targetPropertyId!];
        return acc + (typeof v === 'number' ? v : 0);
      }, 0);
      return { kind: 'number', value };
    }
  }
}

/** Progreso propio de las casillas de una fila (subtareas o puntos de la lista). */
export function checklistProgress(row: Row): { done: number; total: number } {
  return { done: row.checklist.filter((i) => i.done).length, total: row.checklist.length };
}

export function isEmptyValue(v: CellValue | undefined): boolean {
  return v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
}

/**
 * Valor plano para filtrar, ordenar y agrupar.
 * select → nombre de la opción; multiSelect y relation → lista de nombres; rollup → número (porcentaje o cantidad).
 */
export function plainValue(row: Row, propId: ID, db: Database, ctx: RowContext): string | number | boolean | string[] | null {
  if (propId === TITLE_PROP) return row.title;
  if (propId === SPACE_PROP) return row.spaceId ? ctx.spacesById.get(row.spaceId)?.name ?? null : null;
  const prop = findProperty(db, propId);
  if (!prop) return null;
  const v = row.values[propId];
  switch (prop.type) {
    case 'select':
      return typeof v === 'string' ? prop.options?.find((o) => o.id === v)?.name ?? null : null;
    case 'multiSelect':
      return Array.isArray(v) ? v.map((id) => prop.options?.find((o) => o.id === id)?.name).filter((n): n is string => !!n) : [];
    case 'relation':
      return Array.isArray(v) ? v.map((id) => ctx.rowsById.get(id)?.title).filter((n): n is string => !!n) : [];
    case 'checkbox':
      return v === true;
    case 'rollup': {
      const r = computeRollup(row, prop, ctx);
      if (r.kind === 'progress') return r.total ? r.done / r.total : 0;
      if (r.kind === 'number') return r.value;
      return null;
    }
    case 'number':
      return typeof v === 'number' ? v : null;
    default:
      return typeof v === 'string' && v !== '' ? v : null;
  }
}

/** ¿La fila está completada según el papel de estado de su base? */
export function isDone(row: Row, db: Database): boolean {
  const { statusProperty, doneOption } = db.roles;
  if (!statusProperty || !doneOption) return false;
  return row.values[statusProperty] === doneOption;
}

export function rowDate(row: Row, db: Database): string | null {
  const p = db.roles.dateProperty;
  const v = p ? row.values[p] : null;
  return typeof v === 'string' && v ? v : null;
}
