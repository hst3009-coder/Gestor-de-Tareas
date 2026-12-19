// Cómo se ve cada cosa: icono según su título y color según su prioridad o tipo.

import type { Item } from '../notion/sources';

const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

const WORDS: [RegExp, string][] = [
  [/llamar|telefono|whatsapp/, 'phone'],
  [/comprar|super|pedido|insumo/, 'cart'],
  [/inventario|almacen|mercancia|caja/, 'package'],
  [/casa|hogar|luz|agua|limpieza|servicio/, 'home'],
  [/web|catalogo|internet|online|pagina/, 'globe'],
  [/reunion|semana|cita|fecha|planificar/, 'calendar'],
  [/leer|estudiar|clase|libro|universidad/, 'book'],
  [/pagar|pago|factura/, 'bolt'],
];

export function iconFor(title: string, fallback = 'doc'): string {
  const t = plain(title);
  return WORDS.find(([re]) => re.test(t))?.[1] ?? fallback;
}

/** Icono a color del Inbox de Captura. */
export function inboxLook(title: string): string | null {
  const name = iconFor(title, 'bulb');
  return name === 'bulb' || name === 'package' || name === 'bolt' ? name : name === 'calendar' ? 'agenda' : null;
}

export const priorityClass = (item: Item) => `dot p-${(item.priority ?? 'baja').toLowerCase()}`;

/** Color e icono de cada tipo de nota de Notion. */
export function noteLook(type: string | undefined): { color: string; emoji: string } {
  if (type === 'Idea') return { color: 'purple', emoji: '💡' };
  if (type === 'Reunión') return { color: 'green', emoji: '👥' };
  if (type === 'Referencia') return { color: 'yellow', emoji: '📚' };
  return { color: 'gray', emoji: '📝' };
}
