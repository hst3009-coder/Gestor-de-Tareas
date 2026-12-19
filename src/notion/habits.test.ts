import { lastDays, recordsOf, score } from './habits';
import type { NotionPage } from './model';

const page = (id: string, day: string, created: string, checked: string[] = []) =>
  ({
    id,
    created_time: created,
    properties: {
      Fecha: { type: 'date', date: { start: day, end: null } },
      Agua: { type: 'checkbox', checkbox: checked.includes('Agua') },
      Refresco: { type: 'checkbox', checkbox: checked.includes('Refresco') },
    },
  }) as NotionPage;

describe('hábitos', () => {
  it('con dos registros del mismo día, va primero el más antiguo', () => {
    const pages = [page('b', '2026-12-19', '2026-12-19T10:00'), page('a', '2026-12-19', '2026-12-19T00:00'), page('c', '2026-12-18', '2026-12-18T00:00')];
    expect(recordsOf(pages, '2026-12-19').map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('un hábito a evitar cuenta cuando NO está marcado', () => {
    expect(score(page('a', '2026-12-19', '', ['Agua']), ['Agua', 'Refresco'], ['Refresco'])).toEqual({ done: 2, total: 2, percent: 100 });
    expect(score(undefined, ['Agua'], [])).toEqual({ done: 0, total: 1, percent: 0 });
  });

  it('da los últimos siete días terminando hoy', () => {
    const days = lastDays('2026-12-19');
    expect([days.length, days[0], days[6]]).toEqual([7, '2026-12-13', '2026-12-19']);
  });
});
