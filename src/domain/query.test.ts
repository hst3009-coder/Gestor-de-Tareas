import { applyView, groupRows, matchesFilter, TODAY } from './query';
import { todayISO } from './dates';
import type { Database, Row, Space } from './types';
import { SPACE_PROP } from './types';
import { computeRollup, type RowContext } from './values';

const now = 0;
const dbase: Database = {
  id: 'd', name: 'Tareas', spaceId: null, icon: '', color: 'gray', titleLabel: 'Tarea', description: '', kind: 'tasks', order: 0,
  createdAt: now, updatedAt: now,
  roles: { statusProperty: 'st', doneOption: 'hecha', todoOption: 'pend', dateProperty: 'f' },
  properties: [
    { id: 'st', name: 'Estado', type: 'select', options: [{ id: 'pend', name: 'Pendiente', color: 'gray' }, { id: 'curso', name: 'En curso', color: 'purple' }, { id: 'hecha', name: 'Hecha', color: 'green' }] },
    { id: 'f', name: 'Fecha', type: 'date' },
    { id: 'n', name: 'Monto', type: 'number' },
    { id: 'rel', name: 'Lista', type: 'relation', relation: { databaseId: 'l' } },
    { id: 'av', name: 'Avance', type: 'rollup', rollup: { relationPropertyId: 'rel', fn: 'checklistProgress' } },
  ],
};
const row = (id: string, title: string, values: Row['values'], extra: Partial<Row> = {}): Row => ({
  id, title, values, databaseId: 'd', spaceId: null, checklist: [], notes: '', order: 0, createdAt: now, updatedAt: now, ...extra,
});
const spaces: Space[] = [
  { id: 's1', name: 'Suplidora', color: 'orange', icon: 'S', order: 1, createdAt: 0, updatedAt: 0 },
  { id: 's2', name: 'Banca', color: 'green', icon: 'B', order: 2, createdAt: 0, updatedAt: 0 },
];

const rows = [
  row('a', 'Cuadre de caja', { st: 'pend', f: '2026-12-12', n: 10 }, { spaceId: 's1', order: 1 }),
  row('b', 'Reporte semanal', { st: 'curso', f: '2026-12-15', n: 3 }, { spaceId: 's2', order: 2 }),
  row('c', 'Pagar la luz', { st: 'hecha', n: 7 }, { order: 3 }),
];
const list = row('l1', 'Compras', {}, { databaseId: 'l', checklist: [{ id: '1', text: 'a', done: true }, { id: '2', text: 'b', done: false }, { id: '3', text: 'c', done: false }] });
const ctx: RowContext = { rowsById: new Map([...rows, list].map((r) => [r.id, r])), spacesById: new Map(spaces.map((s) => [s.id, s])) };

describe('filtros, orden y grupos', () => {
  it('filtra por estado distinto de Hecha', () => {
    const out = applyView(rows, { filters: [{ id: 'x', propertyId: 'st', op: 'isNot', value: 'hecha' }], sorts: [] }, dbase, ctx);
    expect(out.map((r) => r.id)).toEqual(['a', 'b']);
  });

  it('filtra fechas y texto', () => {
    expect(matchesFilter(rows[0], { id: 'x', propertyId: 'f', op: 'onOrBefore', value: '2026-12-12' }, dbase, ctx)).toBe(true);
    expect(matchesFilter(rows[1], { id: 'x', propertyId: 'f', op: 'onOrBefore', value: '2026-12-12' }, dbase, ctx)).toBe(false);
    expect(matchesFilter(rows[2], { id: 'x', propertyId: 'f', op: 'isEmpty' }, dbase, ctx)).toBe(true);
    expect(matchesFilter(rows[2], { id: 'x', propertyId: '__title', op: 'contains', value: 'LUZ' }, dbase, ctx)).toBe(true);
  });

  it('entiende el filtro de fecha "hoy" aunque pasen los días', () => {
    const r = row('h', 'x', { f: todayISO() });
    expect(matchesFilter(r, { id: 'x', propertyId: 'f', op: 'is', value: TODAY }, dbase, ctx)).toBe(true);
    expect(matchesFilter(r, { id: 'x', propertyId: 'f', op: 'before', value: TODAY }, dbase, ctx)).toBe(false);
    expect(matchesFilter(r, { id: 'x', propertyId: 'f', op: 'onOrBefore', value: TODAY }, dbase, ctx)).toBe(true);
  });

  it('ordena por número y deja vacíos al final al ordenar por fecha', () => {
    expect(applyView(rows, { filters: [], sorts: [{ propertyId: 'n', dir: 'desc' }] }, dbase, ctx).map((r) => r.id)).toEqual(['a', 'c', 'b']);
    expect(applyView(rows, { filters: [], sorts: [{ propertyId: 'f', dir: 'asc' }] }, dbase, ctx).map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });

  it('ordena una selección por el orden de sus opciones', () => {
    const out = applyView(rows, { filters: [], sorts: [{ propertyId: 'st', dir: 'desc' }] }, dbase, ctx);
    expect(out.map((r) => r.id)).toEqual(['c', 'b', 'a']);
  });

  it('filtra por espacio desde la barra lateral', () => {
    expect(applyView(rows, { filters: [], sorts: [] }, dbase, ctx, 's2').map((r) => r.id)).toEqual(['b']);
  });

  it('agrupa por estado siguiendo el orden de las opciones', () => {
    const groups = groupRows(rows, 'st', dbase, ctx);
    expect(groups.map((g) => [g.label, g.rows.length])).toEqual([['Pendiente', 1], ['En curso', 1], ['Hecha', 1]]);
  });

  it('agrupa por espacio y junta los que no tienen', () => {
    const groups = groupRows(rows, SPACE_PROP, dbase, ctx);
    expect(groups.map((g) => g.label)).toEqual(['Suplidora', 'Banca', 'Sin espacio']);
  });

  it('calcula el avance de la lista relacionada', () => {
    const t = row('t', 'Pedido', { rel: ['l1'] });
    expect(computeRollup(t, dbase.properties[4], ctx)).toEqual({ kind: 'progress', done: 1, total: 3 });
    expect(computeRollup(row('t2', 'x', {}), dbase.properties[4], ctx)).toEqual({ kind: 'empty' });
  });
});
