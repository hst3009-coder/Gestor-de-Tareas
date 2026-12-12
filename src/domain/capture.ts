import { addDays, nextWeekday } from './dates';
import type { ID, Space } from './types';

export interface Capture {
  title: string;
  date: string | null;
  spaceId: ID | null;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const WEEKDAYS: Record<string, number> = {
  domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6,
};

/**
 * Lee una tarea escrita rápido, por ejemplo "llamar al proveedor el lunes #suplidora":
 * - "#nombre" elige el espacio (sin importar tildes ni mayúsculas; basta el inicio del nombre).
 * - "hoy", "mañana", "pasado mañana" o un día de la semana ("el lunes") pone la fecha.
 */
export function parseCapture(input: string, spaces: Space[], today: string): Capture {
  let text = ` ${input.trim()} `;
  let spaceId: ID | null = null;
  let date: string | null = null;

  text = text.replace(/\s#([\p{L}\p{N}_-]+)/gu, (match, tag: string) => {
    const t = norm(tag);
    const hit = spaces.find((s) => !s.deleted && norm(s.name).replace(/\s+/g, '') === t)
      ?? spaces.find((s) => !s.deleted && norm(s.name).replace(/\s+/g, '').startsWith(t));
    if (hit && !spaceId) {
      spaceId = hit.id;
      return ' ';
    }
    return match;
  });

  const rules: [RegExp, () => string][] = [
    [/\s(?:para\s+)?pasado\s+ma[ñn]ana(?=\s)/iu, () => addDays(today, 2)],
    [/\s(?:para\s+)?ma[ñn]ana(?=\s)/iu, () => addDays(today, 1)],
    [/\s(?:para\s+)?hoy(?=\s)/iu, () => today],
  ];
  for (const [re, value] of rules) {
    if (date) break;
    text = text.replace(re, () => {
      date = value();
      return ' ';
    });
  }
  if (!date) {
    text = text.replace(/\s(?:(?:para\s+)?el\s+)?(domingo|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado)(?=\s)/iu, (_m, day: string) => {
      date = nextWeekday(today, WEEKDAYS[norm(day)]);
      return ' ';
    });
  }

  return { title: text.replace(/\s+/g, ' ').trim(), date, spaceId };
}
