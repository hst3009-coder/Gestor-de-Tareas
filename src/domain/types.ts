// Modelo de datos del gestor. Todo lo que se guarda (en el dispositivo y en Firebase)
// tiene `id`, fechas de creación/edición y un borrado suave (`deleted`) para poder sincronizar.

export type ID = string;

export interface Synced {
  id: ID;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

export const COLORS = ['orange', 'green', 'blue', 'pink', 'purple', 'teal', 'yellow', 'gray'] as const;
export type Color = (typeof COLORS)[number];

export interface Space extends Synced {
  name: string;
  color: Color;
  /** Una letra, emoji o palabra corta que se muestra en el cuadrito del espacio. */
  icon: string;
  order: number;
}

export type PropertyType =
  | 'text'
  | 'number'
  | 'date'
  | 'select'
  | 'multiSelect'
  | 'checkbox'
  | 'relation'
  | 'rollup';

export interface SelectOption {
  id: ID;
  name: string;
  color: Color;
}

/**
 * Cómo se resume una relación:
 * - checklistProgress: avance de las casillas (to-do) de las filas relacionadas.
 * - percentChecked / countChecked: sobre una propiedad de casilla de las filas relacionadas.
 * - count: cuántas filas relacionadas hay.
 * - sum: suma de una propiedad numérica de las filas relacionadas.
 */
export type RollupFn = 'checklistProgress' | 'percentChecked' | 'countChecked' | 'count' | 'sum';

export interface Property {
  id: ID;
  name: string;
  type: PropertyType;
  options?: SelectOption[];
  relation?: { databaseId: ID; reversePropertyId?: ID };
  rollup?: { relationPropertyId: ID; targetPropertyId?: ID; fn: RollupFn };
}

/** Papeles que una base de datos le da a algunas propiedades, para Hoy, completar y el calendario. */
export interface DatabaseRoles {
  dateProperty?: ID;
  statusProperty?: ID;
  doneOption?: ID;
  todoOption?: ID;
}

export type DatabaseKind = 'tasks' | 'todo' | 'custom';

export interface Database extends Synced {
  name: string;
  /** Espacio dueño de la base. `null` = sirve para todos los espacios. */
  spaceId: ID | null;
  icon: string;
  color: Color;
  /** Nombre de la columna del título (ej. "Tarea", "Lista"). */
  titleLabel: string;
  description: string;
  kind: DatabaseKind;
  properties: Property[];
  roles: DatabaseRoles;
  order: number;
}

/** text/date: string (fecha como AAAA-MM-DD) · number · select: id de opción · multiSelect y relation: ids · checkbox: boolean */
export type CellValue = string | number | boolean | string[] | null;

export interface ChecklistItem {
  id: ID;
  text: string;
  done: boolean;
}

export interface Row extends Synced {
  databaseId: ID;
  spaceId: ID | null;
  title: string;
  values: Record<ID, CellValue>;
  /** Casillas de la fila: subtareas de una tarea o puntos de una lista de to-do. */
  checklist: ChecklistItem[];
  notes: string;
  order: number;
}

export type ViewType = 'list' | 'board' | 'calendar' | 'table' | 'gallery' | 'timeline' | 'chart';

export const READY_VIEWS: ViewType[] = ['list', 'board', 'calendar', 'table'];
export const SOON_VIEWS: ViewType[] = ['gallery', 'timeline', 'chart'];

export type FilterOp =
  | 'is'
  | 'isNot'
  | 'contains'
  | 'isEmpty'
  | 'isNotEmpty'
  | 'checked'
  | 'unchecked'
  | 'before'
  | 'onOrBefore'
  | 'after'
  | 'onOrAfter';

export interface Filter {
  id: ID;
  propertyId: ID;
  op: FilterOp;
  value?: CellValue;
}

export interface Sort {
  propertyId: ID;
  dir: 'asc' | 'desc';
}

export interface View extends Synced {
  databaseId: ID;
  name: string;
  type: ViewType;
  filters: Filter[];
  sorts: Sort[];
  groupBy: ID | null;
  /** Propiedad de fecha que usa el calendario. */
  dateProperty: ID | null;
  order: number;
}

/** Propiedades "virtuales" que existen en toda base. */
export const TITLE_PROP = '__title';
export const SPACE_PROP = '__space';
