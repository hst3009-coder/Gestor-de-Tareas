import { useState, type ReactNode } from 'react';
import { friendlyDate, fromISODate, MONTHS, todayISO } from '../domain/dates';
import { localDay, localTime, titleOf, type NotionPage, type NotionSchema } from '../notion/model';
import { byPriority, isOpen, SOURCES, type Item, type Source } from '../notion/sources';
import { Logo } from '../ui/art';
import { ColorIcon } from '../ui/color';
import { Icon } from '../ui/icons';
import { complete } from './actions';
import type { Dated } from './CalendarScreen';
import type { Actions } from './context';
import type { Prefs } from './prefs';
import { PROJECT_LOOK, PROJECTS, tasksOf } from './ProjectsScreen';
import { KIND, timeOf } from './Row';
import { weekOf } from './week';

export type NewKind = 'tarea' | 'nota' | 'evento' | 'proyecto';

interface Props {
  items: Item[];
  notes: NotionPage[];
  tasks: NotionPage[];
  taskSchema?: NotionSchema;
  projects: NotionPage[];
  projectSchema?: NotionSchema;
  /** Todo lo que tiene fecha, terminado o no. */
  entries: Dated[];
  /** Todo lo leído, para buscar. */
  everything: { source: Source; page: NotionPage }[];
  schemas: Map<string, NotionSchema>;
  actions: Actions;
  loading: boolean;
  prefs: Prefs;
  onOpen: (id: string) => void;
  onGo: (tab: 'tareas' | 'notas' | 'calendario' | 'proyectos') => void;
  onNew: (kind: NewKind) => void;
  onSettings: () => void;
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const TASKS = SOURCES[0];

const QUICK: { kind: NewKind; label: string; icon: string }[] = [
  { kind: 'tarea', label: 'Nueva Tarea', icon: 'taskTile' },
  { kind: 'nota', label: 'Nueva Nota', icon: 'note' },
  { kind: 'evento', label: 'Nuevo Evento', icon: 'eventTile' },
  { kind: 'proyecto', label: 'Nuevo Proyecto', icon: 'folder' },
];

function Card({ tone, icon, title, onOpen, link, children }: { tone: string; icon: string; title: string; onOpen: () => void; link: string; children: ReactNode }) {
  return (
    <section className={`r-home-card ${tone}`}>
      <button type="button" className="r-home-head" onClick={onOpen}>
        <ColorIcon name={icon} size={24} />
        <h2>{title}</h2>
        <Icon name="chevronRight" size={16} />
      </button>
      {children}
      <button type="button" className="r-home-link" onClick={onOpen}>
        {link} →
      </button>
    </section>
  );
}

export function HomeScreen(props: Props) {
  const { items, notes, tasks, taskSchema, projects, projectSchema, entries, everything, schemas, actions, loading, prefs, onOpen, onGo, onNew, onSettings } = props;
  const [query, setQuery] = useState<string | null>(null);
  const today = todayISO();
  const now = fromISODate(today);

  const openTasks = items.filter((i) => i.source.kind === 'tarea');
  const top = byPriority(openTasks).slice(0, 3);
  const doneShare = tasks.length ? Math.round(((tasks.length - openTasks.length) / tasks.length) * 100) : 0;
  const recent = [...notes].sort((a, b) => b.created_time.localeCompare(a.created_time)).slice(0, 3);
  const startOf = (item: Item) => (timeOf(item) ? Date.parse(item.page.properties[item.source.dateProp]!.date!.start) : 0);
  const agenda = entries
    .filter((e) => e.item.day === today && !e.done)
    .sort((a, b) => startOf(a.item) - startOf(b.item))
    .slice(0, 2);
  const active = projectSchema ? projects.filter((p) => isOpen(PROJECTS, p, projectSchema)) : [];
  const percent = (id: string) => {
    const all = tasksOf(tasks, id);
    return all.length && taskSchema ? Math.round((all.filter((t) => !isOpen(TASKS, t, taskSchema)).length / all.length) * 100) : 0;
  };
  // Notion no guarda cuándo se terminó: se cuentan las tareas hechas según su fecha límite.
  const doneOn = (day: string) => entries.filter((e) => e.done && e.item.source.kind === 'tarea' && e.item.day === day).length;

  const found = query?.trim() ? everything.filter((x) => plain(titleOf(x.page)).includes(plain(query.trim()))).slice(0, 30) : null;
  const noteWhen = (page: NotionPage) => {
    const day = localDay(page.created_time);
    return day === today ? `Hoy, ${localTime(page.created_time)}` : friendlyDate(day, today);
  };

  return (
    <div className="r-home">
      <header className="r-home-top">
        <span className="r-logo-tile">
          <Logo size={48} />
        </span>
        <div>
          <h1>Gestor de Tareas</h1>
          <p>Piensa. Organiza. Avanza.</p>
        </div>
        <button type="button" className="r-icon" aria-label="Buscar" aria-pressed={query !== null} onClick={() => setQuery(query === null ? '' : null)}>
          <Icon name="search" size={26} />
        </button>
        <button type="button" className="r-icon" aria-label="Ajustes" onClick={onSettings}>
          <Icon name="gear" size={26} />
        </button>
      </header>
      {query !== null && <input className="r-input" type="search" autoFocus aria-label="Buscar" placeholder="Buscar tareas, notas o ideas..." value={query} onChange={(e) => setQuery(e.target.value)} />}

      {found ? (
        <ul className="r-list">
          {found.map(({ source, page }) => (
            <li key={page.id} className="r-line">
              <span className="r-line-icon">
                <Icon name={KIND[source.kind].icon} size={20} />
              </span>
              <button type="button" onClick={() => onOpen(page.id)}>
                <span className="r-title">{titleOf(page) || 'Sin título'}</span>
                <span className="r-sub">{page.properties['Lista']?.select?.name ?? source.label}</span>
              </button>
            </li>
          ))}
          {found.length === 0 && <li className="empty">Nada con ese nombre.</li>}
        </ul>
      ) : (
        <>
          <div className="r-greet">
            {prefs.cover && <img src={prefs.cover} alt="" />}
            <h2>Hola{prefs.name.trim() ? `, ${prefs.name.trim()}` : ''} 👋</h2>
            <p>Que tengas un gran día.</p>
            {!prefs.cover && (
              <svg viewBox="0 0 150 90" aria-hidden="true">
                <circle cx="26" cy="32" r="18" fill="#4b8df8" />
                <path d="M18 32l6 6 11-12" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="52" y="62" width="18" height="18" rx="3" fill="#6ea3f9" />
                <rect x="77" y="50" width="18" height="30" rx="3" fill="#3b7ef5" />
                <rect x="102" y="34" width="18" height="46" rx="3" fill="#5b95f8" />
                <path d="M50 48C76 42 96 28 114 10M102 8l14-1-1 14" fill="none" stroke="#1668f0" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>

          <div className="r-quick">
            {QUICK.map((q) => (
              <button type="button" key={q.kind} onClick={() => onNew(q.kind)}>
                <ColorIcon name={q.icon} size={34} />
                <span>{q.label}</span>
              </button>
            ))}
          </div>

          <div className="r-home-grid">
            {prefs.priorities && (
              <Card tone="plain" icon="done" title="Tareas" link="Ver todas" onOpen={() => onGo('tareas')}>
                <strong className="r-big">{openTasks.length}</strong>
                <span className="r-caption">Pendientes</span>
                <span className="r-bar accent">
                  <span style={{ width: `${doneShare}%` }} />
                </span>
                <ul className="r-mini">
                  {top.map((item) => {
                    const schema = schemas.get(item.source.id);
                    return (
                      <li key={item.page.id}>
                        <button type="button" className="r-circle" aria-label={`Completar ${item.title}`} disabled={!schema} onClick={() => schema && complete(actions, item, schema)} />
                        <button type="button" className="r-mini-text" onClick={() => onOpen(item.page.id)}>
                          {item.title || 'Sin título'}
                        </button>
                        {item.priority && <span className={`r-pill p-${item.priority.toLowerCase()}`}>{item.priority}</span>}
                      </li>
                    );
                  })}
                </ul>
                {top.length === 0 && <p className="r-caption">{loading ? 'Cargando…' : 'Nada pendiente.'}</p>}
              </Card>
            )}

            {prefs.recent && (
              <Card tone="yellow" icon="note" title="Notas" link="Ver todas" onOpen={() => onGo('notas')}>
                <strong className="r-big">{notes.length}</strong>
                <span className="r-caption">Notas guardadas</span>
                <ul className="r-mini r-notelist">
                  {recent.map((page) => (
                    <li key={page.id}>
                      <span className="r-doc-icon">
                        <Icon name="text" size={16} />
                      </span>
                      <button type="button" className="r-mini-text" onClick={() => onOpen(page.id)}>
                        {titleOf(page) || 'Sin título'}
                        <small>{noteWhen(page)}</small>
                      </button>
                    </li>
                  ))}
                </ul>
                {recent.length === 0 && <p className="r-caption">{loading ? 'Cargando…' : 'Aún no hay notas.'}</p>}
              </Card>
            )}

            <Card tone="plain" icon="eventTile" title="Calendario" link="Ver calendario" onOpen={() => onGo('calendario')}>
              <div className="r-today">
                <div>
                  <strong>Hoy</strong>
                  <span>
                    {cap(MONTHS[now.getMonth()].slice(0, 3))}. {now.getDate()}, {now.getFullYear()}
                  </span>
                </div>
                <span className="r-daytile">
                  {DAYS[now.getDay()]}
                  <b>{now.getDate()}</b>
                </span>
              </div>
              <ul className="r-mini agenda">
                {agenda.map(({ item }) => (
                  <li key={item.page.id}>
                    <i className={`dot ${item.source.kind === 'evento' ? 'p-verde' : 'p-baja'}`} />
                    <span className="r-hour">{timeOf(item) ?? 'Hoy'}</span>
                    <button type="button" className="r-mini-text" onClick={() => onOpen(item.page.id)}>
                      {item.title || 'Sin título'}
                    </button>
                  </li>
                ))}
              </ul>
              {agenda.length === 0 && <p className="r-caption">Nada para hoy.</p>}
            </Card>

            <Card tone="green" icon="folder" title="Proyectos" link="Ver todas" onOpen={() => onGo('proyectos')}>
              <p className="r-actives">
                <strong>{active.length}</strong> {active.length === 1 ? 'Activo' : 'Activos'}
              </p>
              <ul className="r-mini projects">
                {active.slice(0, 3).map((p) => {
                  const look = PROJECT_LOOK(p);
                  return (
                    <li key={p.id}>
                      <ColorIcon name={look.icon} size={18} />
                      <button type="button" className="r-mini-text" onClick={() => onOpen(p.id)}>
                        <span>
                          <span className="r-clip">{titleOf(p) || 'Sin título'}</span>
                          <span>{percent(p.id)}%</span>
                        </span>
                        <span className={`r-bar ${look.color}`}>
                          <span style={{ width: `${percent(p.id)}%` }} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>

          <section className="r-home-card plain r-summary">
            <button type="button" className="r-home-head" onClick={() => onGo('calendario')}>
              <Icon name="chart" size={22} stroke={3.4} />
              <h2>Resumen de la Semana</h2>
              <Icon name="chevronRight" size={16} />
            </button>
            <ol>
              {weekOf(today).map((day) => {
                const done = doneOn(day);
                return (
                  <li key={day} className={day === today ? 'sel' : ''} aria-label={`${friendlyDate(day, today)}: ${done} hechas`}>
                    <span>{DAYS[fromISODate(day).getDay()]}</span>
                    <span>{Number(day.slice(8))}</span>
                    <span className="r-done">
                      {done > 0 ? (
                        <i className="ok">
                          <Icon name="check" size={9} stroke={4} color="#fff" />
                        </i>
                      ) : (
                        <i />
                      )}
                      {done}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
