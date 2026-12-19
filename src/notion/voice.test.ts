import 'fake-indexeddb/auto';
import type { NotionClient } from './client';
import { audios, sendVoice, voiceTitle } from './voice';

const note = { title: voiceTitle(new Date(2026, 11, 19, 10, 5, 9)), type: 'audio/mp4', data: new ArrayBuffer(4) };

// Respuestas simuladas: solo existen dentro de las pruebas.
function fake(existing: unknown[], create: () => Promise<unknown>) {
  const calls = { upload: 0, create: 0 };
  const client = {
    query: async () => ({ pages: existing, complete: true }),
    uploadFile: async () => {
      calls.upload++;
      return 'file';
    },
    createPage: async () => {
      calls.create++;
      return create();
    },
  } as unknown as NotionClient;
  return { client, calls };
}

describe('notas de voz', () => {
  beforeEach(async () => {
    await audios.notes.clear();
    await audios.notes.put(note);
  });

  it('si falla la subida, la grabación se queda en el teléfono', async () => {
    const { client } = fake([], () => Promise.reject(new Error('sin red')));
    await expect(sendVoice(client, note, 'Nota')).rejects.toThrow('sin red');
    expect(await audios.notes.count()).toBe(1);
  });

  it('si ya está en Notion no la sube otra vez', async () => {
    const { client, calls } = fake([{ id: 'x' }], async () => ({}));
    await sendVoice(client, note, 'Nota');
    expect(calls).toEqual({ upload: 0, create: 0 });
    expect(await audios.notes.count()).toBe(0);
  });

  it('si se pierde la respuesta, no vuelve a subir enseguida', async () => {
    const { client, calls } = fake([], () => Promise.reject(new Error('sin respuesta')));
    await expect(sendVoice(client, note, 'Nota')).rejects.toThrow('sin respuesta');
    await expect(sendVoice(client, note, 'Nota')).rejects.toThrow('un minuto');
    expect(calls.create).toBe(1);
  });

  it('dos toques seguidos suben una sola vez', async () => {
    const { client, calls } = fake([], async () => ({}));
    await Promise.all([sendVoice(client, note, 'Nota'), sendVoice(client, note, 'Nota')]);
    expect(calls).toEqual({ upload: 1, create: 1 });
  });
});
