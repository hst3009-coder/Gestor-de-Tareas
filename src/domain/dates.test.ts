import { addDays, friendlyDate, longDate, monthGrid, nextWeekday } from './dates';

describe('fechas', () => {
  const today = '2026-12-12'; // sábado

  it('dice Hoy, Mañana, Ayer y el día corto', () => {
    expect(friendlyDate(today, today)).toBe('Hoy');
    expect(friendlyDate('2026-12-13', today)).toBe('Mañana');
    expect(friendlyDate('2026-12-11', today)).toBe('Ayer');
    expect(friendlyDate('2026-12-14', today)).toBe('Lun 14');
    expect(friendlyDate('2027-01-04', today)).toBe('Lun 4 ene 2027');
  });

  it('escribe la fecha larga', () => {
    expect(longDate(today)).toBe('Sábado 12 de diciembre');
  });

  it('busca el próximo día de la semana, nunca hoy', () => {
    expect(nextWeekday(today, 1)).toBe('2026-12-14');
    expect(nextWeekday(today, 6)).toBe('2026-12-19');
  });

  it('cruza fin de mes y de año', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('arma las semanas del mes empezando en lunes', () => {
    const weeks = monthGrid(2026, 11);
    expect(weeks[0][0]).toBe('2026-11-30');
    expect(weeks.at(-1)!.at(-1)).toBe('2027-01-03');
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });
});
