import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import type { NotionSchema } from '../notion/model';
import { NOTES_ID } from '../notion/sources';
import { refresh } from '../notion/store';
import { audios, sendVoice, voiceTitle, type VoiceNote } from '../notion/voice';
import { Icon } from '../ui/icons';
import { errorText, type Actions } from './context';

/** Con este límite el audio queda bajo los 5 MB que admite Notion gratis. */
const MAX_SECONDS = 15 * 60;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function VoiceNotes({ schema, actions }: { schema: NotionSchema; actions: Actions }) {
  const { client, notify } = actions;
  const titleProp = Object.keys(schema.properties).find((k) => schema.properties[k].type === 'title')!;
  const waiting = useLiveQuery(() => audios.notes.toArray(), []) ?? [];
  const [seconds, setSeconds] = useState<number | null>(null);
  const [busy, setBusy] = useState<string[]>([]);
  const recorder = useRef<MediaRecorder | null>(null);
  const starting = useRef(false);
  const mounted = useRef(true);

  const send = async (note: VoiceNote) => {
    setBusy((b) => [...b, note.title]);
    try {
      await sendVoice(client, note, titleProp);
      notify(`Se subió "${note.title}".`);
      await refresh(client, NOTES_ID).catch(() => {});
    } catch (err) {
      notify(`El audio quedó guardado en el teléfono. ${errorText(err)}`);
    }
    setBusy((b) => b.filter((t) => t !== note.title));
  };

  const stop = () => {
    if (recorder.current?.state === 'recording') recorder.current.stop();
  };

  const start = async () => {
    if (starting.current || recorder.current) return;
    starting.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const release = () => stream.getTracks().forEach((t) => t.stop());
      if (!mounted.current) return release();
      const mimeType = ['audio/mp4', 'audio/webm', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 });
      const chunks: Blob[] = [];
      const title = voiceTitle();
      rec.ondataavailable = (e) => chunks.push(e.data);
      // También corre si se sale de la pantalla: primero se guarda en el teléfono.
      rec.onstop = async () => {
        release();
        recorder.current = null;
        if (mounted.current) setSeconds(null);
        const type = (rec.mimeType || mimeType || 'audio/webm').split(';')[0];
        const note = { title, type, data: await new Blob(chunks, { type }).arrayBuffer() };
        if (!note.data.byteLength) return notify('No se grabó nada.');
        try {
          await audios.notes.put(note);
        } catch {
          return notify('No se pudo guardar el audio en el teléfono.');
        }
        await send(note);
      };
      recorder.current = rec;
      rec.start(1000);
      setSeconds(0);
    } catch {
      notify('No se pudo usar el micrófono. Revisa el permiso de la app.');
    } finally {
      starting.current = false;
    }
  };

  useEffect(() => {
    mounted.current = true;
    const hidden = () => document.visibilityState === 'hidden' && stop();
    document.addEventListener('visibilitychange', hidden);
    return () => {
      mounted.current = false;
      document.removeEventListener('visibilitychange', hidden);
      stop();
    };
  }, []);

  const recording = seconds !== null;
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setSeconds((s) => (s === null ? null : s + 1)), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);
  useEffect(() => {
    if (seconds !== null && seconds >= MAX_SECONDS) stop();
  }, [seconds]);

  return (
    <>
      <button type="button" aria-label={recording ? 'Detener y guardar' : 'Grabar nota de voz'} onClick={() => (recording ? stop() : void start())}>
        <span className={recording ? 'red' : 'sky'}>{recording ? '■' : <Icon name="mic" size={22} color="#fff" />}</span>
        {recording ? clock(seconds) : 'Voz'}
      </button>
      {waiting.map((note) => (
        <div className="n-banner r-waiting" key={note.title}>
          {note.title}: sin subir.{' '}
          <button type="button" className="btn" disabled={busy.includes(note.title)} onClick={() => void send(note)}>
            {busy.includes(note.title) ? 'Subiendo…' : 'Subir'}
          </button>{' '}
          <button
            type="button"
            className="btn danger"
            disabled={busy.includes(note.title)}
            onClick={() => window.confirm(`¿Borrar "${note.title}"? No se ha subido y no se puede recuperar.`) && void audios.notes.delete(note.title)}
          >
            Descartar
          </button>
        </div>
      ))}
    </>
  );
}
