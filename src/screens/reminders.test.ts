import { remindAt, upcoming } from './reminders';

describe('recordatorios', () => {
  it('avisa antes de la hora, o sobre las 9 si no hay hora', () => {
    expect(remindAt('2026-12-19T17:00:00', 15)).toEqual(new Date('2026-12-19T16:45:00'));
    expect(remindAt('2026-12-19', 0)).toEqual(new Date('2026-12-19T09:00:00'));
  });

  it('solo programa lo que tiene recordatorio, fecha y aún no pasó', () => {
    const open = [
      { id: 'a', title: 'A', start: '2026-12-20' },
      { id: 'b', title: 'B', start: '2026-12-01' },
      { id: 'c', title: 'C', start: null },
      { id: 'd', title: 'D', start: '2026-12-20' },
    ];
    expect(upcoming(open, { a: 0, b: 0, c: 0 }, new Date('2026-12-19T12:00:00')).map((d) => d.id)).toEqual(['a']);
  });
});
