import type { Synced } from './types';

/**
 * Regla de sincronización: gana la última edición.
 * Un cambio remoto se aplica si no hay copia local o si es más nuevo que la copia local
 * (aunque esa copia tenga cambios sin subir, porque son más viejos).
 */
export function shouldApplyRemote(local: (Synced & { dirty?: number }) | undefined, remote: Synced): boolean {
  if (!local) return true;
  if (remote.updatedAt > local.updatedAt) return true;
  return false;
}
