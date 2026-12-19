import { useEffect, useState } from 'react';
import { todayISO } from '../domain/dates';
import { titleOf, type NotionPage, type NotionSchema } from '../notion/model';
import { isOpen, SOURCES, sortItems, toItem } from '../notion/sources';
import { ColorIcon } from '../ui/color';
import { Icon } from '../ui/icons';
import { useBack } from './back';
import type { Actions } from './context';
import { Add, Back } from './ListsScreen';
import { ItemRow } from './Row';
import { IconButton, TopBar } from './TopBar';

const TASKS = SOURCES.find((s) => s.kind === 'tarea')!;
export const PROJECTS = SOURCES.find((s) => s.kind === 'proyecto')!;

/** Color e icono de la tarjeta según el área del proyecto. */
const LOOK: Record<string, { color: string; icon: string }> = {
  Negocio: { color: 'blue', icon: 'briefcase' },
  Personal: { color: 'green', icon: 'user' },
  Universidad: { color: 'purple', icon: 'cap' },
};
const OTHER = { color: 'orange', icon: 'home' };
export const PROJECT_LOOK = (project: NotionPage) => LOOK[project.properties['Área']?.select?.name ?? ''] ?? OTHER;

interface Props {
  current: string | null;
  onPick: (id: string | null) => void;
  projects: NotionPage[];
  tasks: NotionPage[];
  projectSchema?: NotionSchema;
  taskSchema?: NotionSchema;
  actions: Actions;
  loading: boolean;
  onOpen: (id: string) => void;
}

/** Las tareas cuya relación `Proyecto` apunta a este. */
export const tasksOf = (tasks: NotionPage[], projectId: string) =>
  tasks.filter((t) => (t.properties['Proyecto'] as { relation?: { id: string }[] } | undefined)?.relation?.some((r) => r.id === projectId));

export function ProjectsScreen({ current, onPick, projects, tasks, projectSchema, taskSchema, actions, loading, onOpen }: Props) {
  const [query, setQuery] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  useBack(current !== null, () => onPick(null));
  // Si el proyecto abierto se borra, se vuelve a la lista (y "atrás" deja de apuntarle).
  useEffect(() => {
    if (current !== null && !projects.some((p) => p.id === current)) onPick(null);
  }, [current, projects, onPick]);
  const open = (p: NotionPage) => !!projectSchema && isOpen(PROJECTS, p, projectSchema);

  const progress = (id: string) => {
    const all = tasksOf(tasks, id);
    const done = taskSchema ? all.filter((t) => !isOpen(TASKS, t, taskSchema)).length : 0;
    const percent = all.length ? Math.round((done / all.length) * 100) : 0;
    return { percent, text: all.length ? `${all.length} ${all.length === 1 ? 'tarea' : 'tareas'} • ${percent}% completado` : 'Sin tareas' };
  };

  const selected = projects.find((p) => p.id === current);
  if (selected) {
    const today = todayISO();
    const all = tasksOf(tasks, selected.id).map((t) => toItem(TASKS, t));
    const pending = sortItems(all.filter((i) => taskSchema && isOpen(TASKS, i.page, taskSchema)));
    const finished = all.filter((i) => !pending.includes(i));
    const { percent, text } = progress(selected.id);
    return (
      <>
        <Back title={titleOf(selected) || 'Sin título'} label="Volver a Proyectos" onBack={() => onPick(null)} />
        <p className="r-sub">{text}</p>
        <span className="r-bar blue">
          <span style={{ width: `${percent}%` }} />
        </span>
        <ul className="r-list">
          {pending.map((item) => (
            <ItemRow key={item.page.id} item={item} today={today} schema={taskSchema} actions={actions} onOpen={onOpen} />
          ))}
        </ul>
        {pending.length === 0 && <p className="empty">No hay tareas pendientes en este proyecto.</p>}
        {finished.length > 0 && (
          <details>
            <summary>Hechas ({finished.length})</summary>
            <ul className="r-list">
              {finished.map((i) => (
                <li key={i.page.id} className="r-line">
                  <button type="button" onClick={() => onOpen(i.page.id)}>
                    <span className="r-title n-done">{i.title || 'Sin título'}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
        <button type="button" className="r-cta" onClick={() => onOpen(selected.id)}>
          Ver detalle del proyecto
        </button>
      </>
    );
  }

  const shown = projects
    .filter((p) => !query || titleOf(p).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => Number(open(b)) - Number(open(a)) || titleOf(a).localeCompare(titleOf(b)));
  return (
    <>
      <TopBar title="Proyectos">
        <IconButton icon="search" label="Buscar proyectos" on={query !== null} onClick={() => setQuery(query === null ? '' : null)} />
        <IconButton icon="plus" label="Nuevo proyecto arriba" onClick={() => setAdding(true)} />
      </TopBar>
      {query !== null && <input className="r-input" type="search" autoFocus aria-label="Buscar" placeholder="Buscar proyectos..." value={query} onChange={(e) => setQuery(e.target.value)} />}
      {adding && projectSchema && <Add ds={PROJECTS.id} schema={projectSchema} props={{}} label="Nombre del proyecto" actions={actions} />}
      {shown.map((p) => {
        const look = PROJECT_LOOK(p);
        const { percent, text } = progress(p.id);
        return (
          <button type="button" key={p.id} className={`r-project ${look.color}`} onClick={() => onPick(p.id)}>
            <span className="r-project-icon">
              <ColorIcon name={look.icon} size={40} />
            </span>
            <span className="r-project-text">
              <strong>{titleOf(p) || 'Sin título'}</strong>
              <span>{text}</span>
              <span className={`r-bar ${look.color}`}>
                <span style={{ width: `${percent}%` }} />
              </span>
            </span>
            <Icon name="chevronRight" size={20} />
          </button>
        );
      })}
      {shown.length === 0 && <p className="empty">{loading ? 'Cargando desde Notion…' : 'No hay proyectos.'}</p>}
      <button type="button" className="r-cta" onClick={() => setAdding(true)}>
        <Icon name="plus" size={22} /> Nuevo proyecto
      </button>
    </>
  );
}
