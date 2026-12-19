import type { Item } from '../notion/sources';
import { widgetRows } from './widget';

const item = (title: string, day: string | null) =>
  ({ title, day, priority: null, source: { dateProp: 'F' }, page: { created_time: '', properties: {} } }) as unknown as Item;

describe('widget', () => {
  it('manda solo lo que tiene fecha, lo más antiguo primero', () => {
    expect(widgetRows([item('b', '2026-12-20'), item('sin fecha', null), item('a', '2026-12-18')]).map((r) => r.title)).toEqual(['a', 'b']);
  });
});
