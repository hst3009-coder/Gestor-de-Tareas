import Dexie, { type EntityTable } from 'dexie';
import type { Database, Row, Space, View } from '../domain/types';

/** `dirty` = 1 mientras el cambio no se ha subido a Firebase. */
export type Local<T> = T & { dirty: 0 | 1 };

export type TableName = 'spaces' | 'databases' | 'rows' | 'views';
export const TABLES: TableName[] = ['spaces', 'databases', 'rows', 'views'];

export class GestorDB extends Dexie {
  spaces!: EntityTable<Local<Space>, 'id'>;
  databases!: EntityTable<Local<Database>, 'id'>;
  rows!: EntityTable<Local<Row>, 'id'>;
  views!: EntityTable<Local<View>, 'id'>;
  meta!: EntityTable<{ key: string; value: unknown }, 'key'>;

  constructor(name = 'gestor-de-tareas') {
    super(name);
    this.version(1).stores({
      spaces: 'id, order, dirty',
      databases: 'id, spaceId, order, dirty',
      rows: 'id, databaseId, spaceId, order, dirty',
      views: 'id, databaseId, order, dirty',
      meta: 'key',
    });
  }
}

export const db = new GestorDB();
