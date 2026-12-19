// Recordatorios: se guardan en este equipo y avisan con notificaciones del teléfono.
// Notion no interviene: la base de Tareas no tiene ese campo.

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { useSyncExternalStore } from 'react';

export const OPTIONS = [
  { minutes: 0, label: 'A la hora' },
  { minutes: 5, label: '5 min antes' },
  { minutes: 15, label: '15 min antes' },
  { minutes: 30, label: '30 min antes' },
  { minutes: 60, label: '1 hora antes' },
  { minutes: 1440, label: '1 día antes' },
];

export interface Due {
  id: string;
  title: string;
  /** Fecha de Notion: `2026-12-19` o con hora. */
  start: string;
  at: Date;
}

const KEY = 'reminders';
let cached: Record<string, number> | null = null;
const listeners = new Set<() => void>();

export function readReminders(): Record<string, number> {
  if (!cached) {
    try {
      cached = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>;
    } catch {
      cached = {};
    }
  }
  return cached;
}

export const useReminders = () =>
  useSyncExternalStore((notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
  }, readReminders);

export async function setReminder(pageId: string, minutes: number | null): Promise<boolean> {
  const next = { ...readReminders() };
  if (minutes === null) delete next[pageId];
  else next[pageId] = minutes;
  cached = next;
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((f) => f());
  if (minutes === null || !Capacitor.isNativePlatform()) return true;
  const permission = await LocalNotifications.requestPermissions();
  if (permission.display !== 'granted') return false;
  // Con el permiso recién dado, se vuelve a programar.
  cached = { ...next };
  listeners.forEach((f) => f());
  return true;
}

/** Cuándo avisar. Sin hora en Notion, se toma las 9:00 de la mañana. */
export function remindAt(start: string, minutes: number): Date {
  const base = start.length > 10 ? new Date(start) : new Date(`${start}T09:00:00`);
  return new Date(base.getTime() - minutes * 60000);
}

/** Número estable por página, que es lo que pide Android. */
export function noticeId(pageId: string): number {
  let hash = 0;
  for (const c of pageId) hash = (hash * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(hash) || 1;
}

/** Los avisos que faltan por sonar, para lo que sigue abierto y con fecha. */
export function upcoming(open: { id: string; title: string; start: string | null }[], reminders: Record<string, number>, now = new Date()): Due[] {
  return open
    .flatMap((x) => (x.start && x.id in reminders ? [{ id: x.id, title: x.title, start: x.start, at: remindAt(x.start, reminders[x.id]) }] : []))
    .filter((d) => d.at > now)
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

let queue: Promise<unknown> = Promise.resolve();

/** Deja programadas en el teléfono exactamente estas notificaciones. */
export function syncNotifications(due: Due[]): Promise<unknown> {
  if (!Capacitor.isNativePlatform()) return queue;
  queue = queue
    .then(async () => {
      // Sin permiso no se programa: pedirlo aquí abriría diálogos sin que nadie haya tocado nada.
      if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
      // Sin "alarmas exactas" el aviso puede atrasarse unos minutos, pero no abre los ajustes.
      const exact = (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted';
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
      if (!due.length) return;
      await LocalNotifications.schedule({
        notifications: due.slice(0, 60).map((d) => ({
          id: noticeId(d.id),
          title: d.title,
          body: 'Recordatorio',
          isExactNotification: exact,
          schedule: { at: d.at, allowWhileIdle: true },
        })),
      });
    })
    .catch(() => {});
  return queue;
}
