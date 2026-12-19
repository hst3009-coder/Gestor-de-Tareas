import { useState } from 'react';
import { longDate, todayISO } from '../domain/dates';
import { titleOf, type NotionPage, type NotionSchema } from '../notion/model';
import { byPriority, forToday, sortItems, type Item, type Source } from '../notion/sources';
import { Icon } from '../ui/icons';
import type { Actions } from './context';
import { ItemRow, KIND, when } from './Row';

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
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function HomeScreen({ items, notes, everything, progress, schemas, actions, loading, onOpen, onGo, onSettings }: Props) {
  const [query, setQuery] = useState('');
  const today = todayISO();
  const current = forToday(sortItems(items), today);
  const top = byPriority(items.filter((i) => i.source.kind !== 'proyecto')).slice(0, 4);
  const recent = [...notes].sort((a, b) => b.created_time.localeCompare(a.created_time)).slice(0, 3);
  const found = query.trim() ? everything.filter((x) => plain(titleOf(x.page)).includes(plain(query.trim()))).slice(0, 30) : null;

  return (
    <>
      <header className="n-hero">
        <div>
          <h1>Hola, Halid</h1>
          <p>{longDate(today)}</p>
        </div>
        <button type="button" className="btn ghost" aria-label="Ajustes" onClick={onSettings}>
          <Icon name="settings" />
        </button>
        <input className="input n-search" type="search" aria-label="Buscar" placeholder="Buscar tareas, notas o listas…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </header>

      {found ? (
        <ul className="n-list">
          {found.map(({ source, page }) => (
            <li key={page.id}>
              <span className="n-slot">
                <Icon name={KIND[source.kind].icon} size={17} />
              </span>
              <button type="button" className="n-row" onClick={() => onOpen(page.id)}>
                <span className="n-title">{titleOf(page) || 'Sin título'}</span>
                <span className="n-meta">{page.properties['Lista']?.select?.name ?? source.label}</span>
              </button>
            </li>
          ))}
          {found.length === 0 && <li className="empty">Nada con ese nombre.</li>}
        </ul>
      ) : (
        <>
          <div className="n-stats">
            <button type="button" className="n-stat blue" onClick={() => onGo('tareas')}>
              <Icon name="calendar" size={22} />
              <span>
                <strong>Hoy</strong>
                {current.length} por atender
              </span>
            </button>
            <div className="n-stat green">
              <Icon name="check" size={22} />
              <span>
                <strong>Completadas</strong>
                {progress.done} de {progress.total} de hoy
              </span>
            </div>
          </div>

          {current.length > 0 && (
            <div className="n-carousel" aria-label="Para hoy">
              {current.map((item) => (
                <button type="button" key={item.page.id} className={`n-card ${item.day! < today ? 'late' : ''}`} onClick={() => onOpen(item.page.id)}>
                  <span className="n-kind">
                    <Icon name={KIND[item.source.kind].icon} size={15} />
                    {KIND[item.source.kind].label}
                  </span>
                  <strong>{item.title || 'Sin título'}</strong>
                  <span className="n-meta">{when(item, today)}</span>
                </button>
              ))}
            </div>
          )}

          <div className="n-section">
            <h2>Prioridades</h2>
            <button type="button" onClick={() => onGo('tareas')}>
              Ver todas
            </button>
          </div>
          <ul className="n-list">
            {top.map((item) => (
              <ItemRow key={item.page.id} item={item} today={today} schema={schemas.get(item.source.id)} actions={actions} onOpen={onOpen} />
            ))}
          </ul>
          {top.length === 0 && <p className="empty">{loading ? 'Cargando desde Notion…' : 'No hay nada pendiente.'}</p>}

          <div className="n-section">
            <h2>Notas recientes</h2>
            <button type="button" onClick={() => onGo('notas')}>
              Ver todas
            </button>
          </div>
          {recent.map((page) => (
            <button type="button" key={page.id} className="n-note-line" onClick={() => onOpen(page.id)}>
              <strong>{titleOf(page) || 'Sin título'}</strong>
              <span className="n-meta">{page.properties['Tipo']?.select?.name}</span>
            </button>
          ))}
          {recent.length === 0 && <p className="empty">{loading ? 'Cargando desde Notion…' : 'Aún no hay notas.'}</p>}
        </>
      )}
    </>
  );
}
