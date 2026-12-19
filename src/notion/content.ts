// El texto de una página: leerlo y agregar líneas al final. Nunca edita ni borra lo ya escrito.

import { NotionError, type NotionClient } from './client';
import { patch } from './model';

const flat = (s: string) => s.replace(/<\/?span[^>]*>/g, '').replace(/[\\*`]/g, '');
const count = (text: string, part: string) => flat(text).split(flat(part)).length - 1;

export const splitLines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

export type LineType = 'paragraph' | 'to_do';

export function toBlocks(lines: string[], type: LineType = 'paragraph') {
  return lines.map((line) => ({ object: 'block', type, [type]: patch.text(line) }));
}

/** El texto sin las casillas de primer nivel, que se muestran aparte como checklist. */
export const withoutTodos = (markdown: string) =>
  markdown
    .split('\n')
    // Una casilla con subpasos se queda también en las notas, para no separarlos de ella.
    .filter((line, i, all) => !/^- \[[ xX]\]/.test(line) || /^\s+\S/.test(all[i + 1] ?? ''))
    .join('\n');

/** No hubo respuesta y no se ve el texto en la página: puede que se haya guardado. */
export class UncertainAppend extends Error {}

/**
 * Agrega líneas al final. `before` es el contenido que se veía antes de agregar.
 * Con `check` (un reintento) primero mira si ya están, para no duplicarlas.
 */
export async function appendLines(client: NotionClient, pageId: string, text: string, before: string, check = false, type: LineType = 'paragraph'): Promise<void> {
  const lines = splitLines(text);
  if (!lines.length) return;
  await appendSafe(client, pageId, toBlocks(lines, type), lines[lines.length - 1], before, check);
}

/** `last` es el texto del último bloque: si aparece de más en la página, el envío sí llegó. */
export async function appendSafe(client: NotionClient, pageId: string, blocks: unknown[], last: string, before: string, check = false): Promise<void> {
  if (blocks.length > 100) throw new Error('Máximo 100 líneas de una vez.');
  const landed = async () => count((await client.pageMarkdown(pageId)).markdown, last) > count(before, last);
  if (check && (await landed())) return;
  try {
    await client.appendBlocks(pageId, blocks);
  } catch (err) {
    const status = err instanceof NotionError ? err.status : 0;
    if (status !== 0 && status < 500) throw err;
    if (await landed().catch(() => false)) return;
    throw new UncertainAppend((err as Error).message);
  }
}
