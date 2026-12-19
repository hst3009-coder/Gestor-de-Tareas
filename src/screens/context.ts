import type { NotionClient } from '../notion/client';

export type Notify = (message: string, undo?: () => void) => void;

export interface Actions {
  client: NotionClient;
  notify: Notify;
}

export const errorText = (err: unknown) => (err instanceof Error ? err.message : 'Algo salió mal.');
