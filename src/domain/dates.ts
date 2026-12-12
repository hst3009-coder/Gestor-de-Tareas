// Fechas como texto AAAA-MM-DD en la hora local del dispositivo, para que "hoy" sea el hoy de quien usa la app.

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}

export function addDays(iso: string, days: number): string {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function isISODate(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

const DAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export { DAYS_SHORT, MONTHS };

/** "Hoy", "Mañana", "Ayer", "Lun 14" o "Lun 14 ene" si es de otro mes. */
export function friendlyDate(iso: string, today: string = todayISO()): string {
  if (iso === today) return 'Hoy';
  if (iso === addDays(today, 1)) return 'Mañana';
  if (iso === addDays(today, -1)) return 'Ayer';
  const d = fromISODate(iso);
  const t = fromISODate(today);
  const base = `${DAYS_SHORT[d.getDay()]} ${d.getDate()}`;
  if (d.getMonth() === t.getMonth() && d.getFullYear() === t.getFullYear()) return base;
  const withMonth = `${base} ${MONTHS_SHORT[d.getMonth()]}`;
  return d.getFullYear() === t.getFullYear() ? withMonth : `${withMonth} ${d.getFullYear()}`;
}

/** "Sábado 12 de diciembre" */
export function longDate(iso: string): string {
  const d = fromISODate(iso);
  const day = DAYS_LONG[d.getDay()];
  return `${day[0].toUpperCase()}${day.slice(1)} ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Buenos días';
  if (h < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

/** Próxima fecha (a partir de mañana) que cae en ese día de la semana (0 = domingo). */
export function nextWeekday(today: string, weekday: number): string {
  const d = fromISODate(today);
  let diff = (weekday - d.getDay() + 7) % 7;
  if (diff === 0) diff = 7;
  return addDays(today, diff);
}

/** Las semanas (de lunes a domingo) que cubren un mes, para el calendario. */
export function monthGrid(year: number, month: number): string[][] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7; // lunes = 0
  let cursor = toISODate(new Date(year, month, 1 - offset));
  const weeks: string[][] = [];
  do {
    const week: string[] = [];
    for (let i = 0; i < 7; i++) {
      week.push(cursor);
      cursor = addDays(cursor, 1);
    }
    weeks.push(week);
  } while (fromISODate(cursor).getMonth() === month);
  return weeks;
}
