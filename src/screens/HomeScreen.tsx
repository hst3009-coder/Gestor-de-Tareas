import { useState } from 'react';
import { todayISO } from '../domain/dates';
import { titleOf, type NotionPage, type NotionSchema } from '../notion/model';
import { byPriority, forToday, sortItems, type Item, type Source } from '../notion/sources';
import { ColorIcon } from '../ui/color';
import { Icon } from '../ui/icons';
import type { Actions } from './context';
import { noteLook } from './look';
import type { Prefs } from './prefs';
import { usePreview } from './preview';
import { KIND, PriorityRow } from './Row';

interface Props {
  items: Item[];
  notes: NotionPage[];
  /** Todo lo leído, para buscar. */
  everything: { source: Source; page: NotionPage }[];
  progress: { done: number; total: number };
  schemas: Map<string, NotionSchema>;
  actions: Actions;
  loading: boolean;
  onOpen: (id: string) => void;
  onGo: (tab: 'tareas' | 'notas') => void;
  onSettings: () => void;
  onCapture: () => void;
  prefs: Prefs;
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function RecentNote({ page, actions, onOpen }: { page: NotionPage; actions: Actions; onOpen: (id: string) => void }) {
  const preview = usePreview(actions.client, page.id);
  const type = page.properties['Tipo']?.select?.name;
  return (
    <button type="button" className="r-recent" onClick={() => onOpen(page.id)}>
      <span className="r-emoji" aria-hidden="true">
        {noteLook(type).emoji}
      </span>
      <span className="r-recent-text">
        <strong>{titleOf(page) || 'Sin título'}</strong>
        <span>{preview?.text || type || 'Nota'}</span>
      </span>
      {preview?.image && <img src={preview.image} alt="" />}
    </button>
  );
}

export function HomeScreen({ items, notes, everything, progress, schemas, actions, loading, onOpen, onGo, onSettings, onCapture, prefs }: Props) {
  const [query, setQuery] = useState('');
  const today = todayISO();
  const current = forToday(sortItems(items), today);
  const top = byPriority(items.filter((i) => i.source.kind !== 'proyecto')).slice(0, 3);
  const recent = [...notes].sort((a, b) => b.created_time.localeCompare(a.created_time)).slice(0, 1);
  const found = query.trim() ? everything.filter((x) => plain(titleOf(x.page)).includes(plain(query.trim()))).slice(0, 30) : null;

  return (
    <>
      <header className="r-hero">
        <img className="r-cover" src={prefs.cover || '/portada.jpg'} alt="" />
        <button type="button" className="r-icon r-gear" aria-label="Ajustes" onClick={onSettings}>
          <Icon name="gear" size={26} />
        </button>
        <h1>Hola{prefs.name.trim() ? `, ${prefs.name.trim()}` : ''} 👋</h1>
        <p>¿Listo para ser productivo hoy?</p>
        <label className="r-search">
          <Icon name="search" size={22} />
          <input type="search" aria-label="Buscar" placeholder="Buscar tareas, notas o ideas..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </header>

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
          <div className="r-stats">
            <button type="button" className="r-stat blue" onClick={() => onGo('tareas')}>
              <span className="r-stat-icon">
                <ColorIcon name="calendar" size={38} />
              </span>
              <span>
                <strong>Hoy</strong>
                {current.length} {current.length === 1 ? 'tarea' : 'tareas'}
              </span>
            </button>
            <div className="r-stat green">
              <span className="r-stat-icon">
                <Icon name="check" size={20} stroke={3} color="#fff" />
              </span>
              <span>
                <strong>Completadas</strong>
                {progress.done} de {progress.total}
              </span>
            </div>
          </div>

          {prefs.priorities && (
            <>
          <div className="r-section">
            <h2>Prioridades</h2>
            <button type="button" onClick={() => onGo('tareas')}>
              Ver todas <Icon name="chevronRight" size={14} />
            </button>
          </div>
          <ul className="r-list">
            {top.map((item) => (
              <PriorityRow key={item.page.id} item={item} today={today} schema={schemas.get(item.source.id)} actions={actions} onOpen={onOpen} />
            ))}
          </ul>
          {top.length === 0 && <p className="empty">{loading ? 'Cargando desde Notion…' : 'No hay nada pendiente.'}</p>}
            </>
          )}

          {prefs.recent && (
            <>
          <div className="r-section">
            <h2>Notas recientes</h2>
            <button type="button" onClick={() => onGo('notas')}>
              Ver todas <Icon name="chevronRight" size={14} />
            </button>
          </div>
          {recent.map((page) => (
            <RecentNote key={page.id} page={page} actions={actions} onOpen={onOpen} />
          ))}
          {recent.length === 0 && <p className="empty">{loading ? 'Cargando desde Notion…' : 'Aún no hay notas.'}</p>}
            </>
          )}

          <button type="button" className="r-cta r-floating" onClick={onCapture}>
            <Icon name="plus" size={22} /> Capturar algo rápido
          </button>
        </>
      )}
    </>
  );
}
