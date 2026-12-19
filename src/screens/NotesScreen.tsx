import { useState } from 'react';
import { friendlyDate } from '../domain/dates';
import { localDay, titleOf, type NotionPage, type NotionSchema } from '../notion/model';
import { Icon } from '../ui/icons';
import type { Actions } from './context';
import { noteLook } from './look';
import { usePreview } from './preview';
import { IconButton, TopBar } from './TopBar';

interface Props {
  notes: NotionPage[];
  schema?: NotionSchema;
  actions: Actions;
  loading: boolean;
  onOpen: (id: string) => void;
  onNew: () => void;
}

function NoteCard({ page, actions, onOpen }: { page: NotionPage; actions: Actions; onOpen: (id: string) => void }) {
  const preview = usePreview(actions.client, page.id);
  const look = noteLook(page.properties['Tipo']?.select?.name);
  return (
    <button type="button" className={`r-note ${preview?.image ? 'photo' : look.color}`} onClick={() => onOpen(page.id)}>
      {preview?.image ? (
        <img src={preview.image} alt="" />
      ) : (
        <span className="r-emoji" aria-hidden="true">
          {look.emoji}
        </span>
      )}
      <strong>{titleOf(page) || 'Sin título'}</strong>
      <span className="r-note-text">{preview?.text}</span>
      <span className="r-note-foot">
        {friendlyDate(localDay(page.created_time))}
        <Icon name="more" size={18} stroke={3} />
      </span>
    </button>
  );
}

export function NotesScreen({ notes, schema, actions, loading, onOpen, onNew }: Props) {
  const [type, setType] = useState<string | null>(null);
  const [filtering, setFiltering] = useState(true);
  const [query, setQuery] = useState<string | null>(null);
  const types = schema?.properties['Tipo']?.select?.options.map((o) => o.name) ?? [];
  const found = notes
    .filter((p) => !type || p.properties['Tipo']?.select?.name === type)
    .filter((p) => !query || titleOf(p).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.created_time.localeCompare(a.created_time));

  return (
    <>
      <TopBar title="Notas">
        <IconButton icon="search" label="Buscar notas" on={query !== null} onClick={() => setQuery(query === null ? '' : null)} />
        <IconButton
          icon="filter"
          label="Filtrar por tipo"
          on={filtering}
          onClick={() => {
            setFiltering(!filtering);
            setType(null);
          }}
        />
      </TopBar>
      {query !== null && <input className="r-input" type="search" autoFocus aria-label="Buscar" placeholder="Buscar notas..." value={query} onChange={(e) => setQuery(e.target.value)} />}
      {filtering && (
        <div className="r-chips">
          {[null, ...types].map((t) => (
            <button type="button" key={t ?? ''} className={type === t ? 'on' : ''} aria-pressed={type === t} onClick={() => setType(t)}>
              {t ?? 'Todas'}
            </button>
          ))}
        </div>
      )}
      <div className="r-notes">
        {found.map((p) => (
          <NoteCard key={p.id} page={p} actions={actions} onOpen={onOpen} />
        ))}
      </div>
      {found.length === 0 && <p className="empty">{loading ? 'Cargando desde Notion…' : 'No hay notas aquí.'}</p>}
      <button type="button" className="r-cta" onClick={onNew}>
        <Icon name="plus" size={22} /> Nueva nota
      </button>
    </>
  );
}
