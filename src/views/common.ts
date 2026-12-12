import * as repo from '../data/repo';
import type { Group } from '../domain/query';
import type { CellValue, Database, ID, Property, View } from '../domain/types';
import { SPACE_PROP } from '../domain/types';
import type { Workspace } from '../ui/hooks';

export interface ViewProps {
  ws: Workspace;
  database: Database;
  view: View;
  rows: import('../domain/types').Row[];
  spaceId: ID | null;
  selectedId: ID | null;
  onOpen: (id: ID) => void;
  mobile?: boolean;
}

/** Valor que se guarda al poner una fila en un grupo (por ejemplo, al soltarla en una columna del tablero). */
export function groupValue(database: Database, groupBy: ID, group: Group): CellValue {
  if (groupBy === SPACE_PROP) return group.value as string | null;
  const prop = database.properties.find((p) => p.id === groupBy);
  if (prop?.type === 'multiSelect') return group.value ? [group.value as string] : [];
  return group.value;
}

export async function createInGroup(database: Database, view: View, group: Group | null, spaceId: ID | null, title: string): Promise<ID> {
  const values: Record<ID, CellValue> = {};
  let space = spaceId ?? database.spaceId;
  if (view.groupBy && group) {
    const v = groupValue(database, view.groupBy, group);
    if (view.groupBy === SPACE_PROP) space = (v as string | null) ?? null;
    else values[view.groupBy] = v;
  }
  return repo.createRow(database.id, { title, spaceId: space, values });
}

/** Propiedades que vale la pena mostrar en una lista o tarjeta (no la fecha ni el estado, que ya se ven aparte). */
export function cardProps(database: Database): Property[] {
  return database.properties.filter(
    (p) => p.id !== database.roles.dateProperty && p.id !== database.roles.statusProperty && p.type !== 'text' && p.type !== 'checkbox',
  );
}
