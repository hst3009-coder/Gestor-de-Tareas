import { useState } from 'react';
import { friendlyDate } from '../domain/dates';
import { localDay, patch, titleOf, type NotionPage, type NotionSchema } from '../notion/model';
import { NOTES_ID } from '../notion/sources';
import type { Actions } from './context';
import { Add } from './ListsScreen';

interface Props {
  notes: NotionPage[];
  schema?: NotionSchema;
  actions: Actions;
  loading: boolean;
  onOpen: (id: string) => void;
}

const COLOR: Record<string, string> = { Idea: 'yellow', Reunión: 'blue', Referencia: 'purple' };

export function NotesScreen({ notes, schema, actions, loading, onOpen }: Props) {
  const [type, setType] = useState<string | null>(null);
  const types = schema?.properties['Tipo']?.select?.options.map((o) => o.name) ?? [];
  const found = notes
    .filter((p) => !type || p.properties['Tipo']?.select?.name === type)
    .sort((a, b) => b.created_time.localeCompare(a.created_time));

  return (
    <>
      <div className="chips-scroll">
        {[null, ...types].map((t) => (
          <button type="button" key={t ?? ''} className={`chip-filter ${type === t ? 'on' : ''}`} aria-pressed={type === t} onClick={() => setType(t)}>
            {t ?? 'Todas'}
          </button>
        ))}
      </div>
      {schema && <Add ds={NOTES_ID} schema={schema} props={type ? { Tipo: patch.select(type) } : {}} label={type ? `Nueva nota: ${type}` : 'Nueva nota'} actions={actions} />}
      <div className="n-grid">
        {found.map((p) => {
          const kind = p.properties['Tipo']?.select?.name;
          return (
            <button type="button" key={p.id} className={`n-tile note-${COLOR[kind ?? ''] ?? 'gray'}`} onClick={() => onOpen(p.id)}>
              <strong>{titleOf(p) || 'Sin título'}</strong>
              <span className="n-meta">{[kind, friendlyDate(localDay(p.created_time))].filter(Boolean).join(' · ')}</span>
            </button>
          );
        })}
      </div>
      {found.length === 0 && <p className="empty">{loading ? 'Cargando desde Notion…' : 'No hay notas aquí.'}</p>}
    </>
  );
}
