// Lo que muestra el widget de Android. La app lo deja en el teléfono; el widget no llama a Notion.

import { Capacitor, registerPlugin } from '@capacitor/core';
import { byDayAndPriority, type Item } from '../notion/sources';
import { timeOf } from './Row';

const plugin = registerPlugin<{ update(options: { items: string }): Promise<void> }>('GestorWidget');

/** Lo abierto con fecha, en orden. El widget se queda con lo de hoy y lo vencido. */
export const widgetRows = (items: Item[]) =>
  byDayAndPriority(items.filter((i) => i.day))
    .slice(0, 100)
    .map((i) => ({ title: i.title || 'Sin título', day: i.day!, time: timeOf(i) ?? '' }));

export async function syncWidget(rows: string): Promise<void> {
  if (Capacitor.getPlatform() !== 'android') return;
  await plugin.update({ items: rows }).catch(() => {});
}
