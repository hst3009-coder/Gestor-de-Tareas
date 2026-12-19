import { addDays, fromISODate } from '../domain/dates';

/** Los siete días, de lunes a domingo, de la semana de `today`. */
export function weekOf(today: string): string[] {
  const monday = addDays(today, -((fromISODate(today).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
