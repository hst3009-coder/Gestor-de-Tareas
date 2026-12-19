// Notas de voz: se guardan primero en el teléfono y se borran de aquí solo cuando Notion confirma.
// Van en una base local aparte para que cambiar de token o limpiar la copia no las borre.

import Dexie, { type Table } from 'dexie';
import { NotionError, type NotionClient } from './client';
import { patch } from './model';
import { NOTES_ID } from './sources';

export interface VoiceNote {
  title: string;
  type: string;
  data: ArrayBuffer;
  /** Cuándo se envió sin saber si Notion llegó a crear la página. */
  uncertainAt?: number;
}

class Audios extends Dexie {
  notes!: Table<VoiceNote, string>;
  constructor() {
    super('gestor-audios');
    this.version(1).stores({ notes: 'title' });
  }
}

export const audios = new Audios();

const EXT: Record<string, string> = { 'audio/mp4': 'm4a', 'audio/webm': 'weba', 'audio/ogg': 'ogg' };

/** El título lleva hasta los segundos: con él se reconoce si ya se subió. */
export function voiceTitle(now: Date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `Nota de voz ${two(now.getDate())}/${two(now.getMonth() + 1)}/${now.getFullYear()} ${two(now.getHours())}:${two(now.getMinutes())}:${two(now.getSeconds())}`;
}

const sending = new Map<string, Promise<void>>();

/** Sube la nota a la base Notas. Antes mira si ya está, para no duplicarla al reintentar. */
export function sendVoice(client: NotionClient, note: VoiceNote, titleProp: string): Promise<void> {
  const running = sending.get(note.title);
  if (running) return running;
  const run = (async () => {
    const { pages } = await client.query(NOTES_ID, { property: titleProp, title: { equals: note.title } });
    if (!pages.length) {
      // La consulta de Notion tarda en ver lo recién creado: no repetir todavía.
      const saved = await audios.notes.get(note.title);
      if (saved?.uncertainAt && Date.now() - saved.uncertainAt < 60_000) throw new Error('Puede que ya se haya subido. Intenta en un minuto.');
      const filename = `${note.title.replace(/[^\w]+/g, '-')}.${EXT[note.type] ?? 'm4a'}`;
      const upload = await client.uploadFile(new Blob([note.data], { type: note.type }), filename);
      // La página y su audio se crean en una sola petición: o quedan los dos o ninguno.
      try {
        await client.createPage(NOTES_ID, { [titleProp]: patch.title(note.title) }, [
          { object: 'block', type: 'audio', audio: { type: 'file_upload', file_upload: { id: upload } } },
        ]);
      } catch (err) {
        const status = err instanceof NotionError ? err.status : 0;
        if (status === 0 || status >= 500) await audios.notes.update(note.title, { uncertainAt: Date.now() });
        throw err;
      }
    }
    await audios.notes.delete(note.title);
  })().finally(() => sending.delete(note.title));
  sending.set(note.title, run);
  return run;
}
