import { useState, type FormEvent } from 'react';
import { patch, titleOf, type NotionPage, type NotionSchema, type PropertyPatch } from '../notion/model';
import { LISTS_ID, RECIPES_ID } from '../notion/sources';
import { create, write } from '../notion/store';
import { Icon } from '../ui/icons';
import { useBack } from './back';
import { errorText, type Actions } from './context';

/** `null` es el índice; `receta` las recetas; si no, el nombre de la lista. */
export type ListRef = { type: 'receta' } | { type: 'lista'; name: string } | null;

interface Props {
  current: ListRef;
  onPick: (ref: ListRef) => void;
  lists: NotionPage[];
  recipes: NotionPage[];
  listSchema?: NotionSchema;
  recipeSchema?: NotionSchema;
  actions: Actions;
  loading: boolean;
  onOpen: (id: string) => void;
}

const titleProp = (schema: NotionSchema) => Object.keys(schema.properties).find((k) => schema.properties[k].type === 'title')!;

/** Caja para agregar un elemento; lo escrito no se borra hasta que Notion confirma. */
export function Add({ ds, schema, props, label, actions }: { ds: string; schema: NotionSchema; props: Record<string, PropertyPatch>; label: string; actions: Actions }) {
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const name = title.trim();
    if (!name || saving) return;
    setSaving(true);
    try {
      await create(actions.client, ds, titleProp(schema), name, props);
      setTitle('');
    } catch (err) {
      actions.notify(`No se pudo agregar "${name}". ${errorText(err)}`);
    }
    setSaving(false);
  };
  return (
    <form className="n-add" onSubmit={submit}>
      <input className="input" aria-label={label} placeholder={label} value={title} onChange={(e) => setTitle(e.target.value)} />
      <button type="submit" className="btn primary" aria-label="Agregar" disabled={!title.trim() || saving}>
        {saving ? '…' : <Icon name="plus" color="#fff" />}
      </button>
    </form>
  );
}

export function Back({ title, onBack, label = 'Volver a Listas' }: { title: string; onBack: () => void; label?: string }) {
  return (
    <div className="n-back">
      <button type="button" className="btn ghost" aria-label={label} onClick={onBack}>
        <Icon name="chevronLeft" />
      </button>
      <h2>{title}</h2>
    </div>
  );
}

export function ListsScreen({ current, onPick, lists, recipes, listSchema, recipeSchema, actions, loading, onOpen }: Props) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState<string | null>(null);
  useBack(current !== null, () => onPick(null));

  const listOf = (p: NotionPage) => p.properties['Lista']?.select?.name ?? '';
  const done = (p: NotionPage) => !!p.properties['Hecho']?.checkbox;
  const names = listSchema?.properties['Lista']?.select?.options.map((o) => o.name) ?? [];
  const newest = (a: NotionPage, b: NotionPage) => b.created_time.localeCompare(a.created_time);

  const check = (page: NotionPage, value: boolean) =>
    void write(actions.client, page.id, { Hecho: patch.checkbox(value) }).catch((err) => actions.notify(`No se guardó "${titleOf(page)}". ${errorText(err)}`));

  const row = (page: NotionPage) => (
    <li key={page.id}>
      <button
        type="button"
        className={`check ${done(page) ? 'on' : ''}`}
        aria-label={`${done(page) ? 'Desmarcar' : 'Marcar'} ${titleOf(page)}`}
        aria-pressed={done(page)}
        onClick={() => check(page, !done(page))}
      >
        {done(page) && <Icon name="check" size={14} color="#fff" />}
      </button>
      <button type="button" className="n-row" onClick={() => onOpen(page.id)}>
        <span className={`n-title ${done(page) ? 'n-done' : ''}`}>{titleOf(page) || 'Sin título'}</span>
        {page.properties['Quién']?.select && <span className="n-meta">{page.properties['Quién'].select.name}</span>}
      </button>
    </li>
  );

  if (current?.type === 'lista') {
    const items = lists.filter((p) => listOf(p) === current.name).sort(newest);
    const open = items.filter((p) => !done(p));
    const finished = items.filter(done);
    return (
      <>
        <Back title={current.name} onBack={() => onPick(null)} />
        {listSchema && <Add key={current.name} ds={LISTS_ID} schema={listSchema} props={{ Lista: patch.select(current.name) }} label={`Agregar a ${current.name}`} actions={actions} />}
        <ul className="n-list">{open.map(row)}</ul>
        {open.length === 0 && <p className="empty">No queda nada pendiente.</p>}
        {finished.length > 0 && (
          <details>
            <summary>Hechos ({finished.length})</summary>
            <ul className="n-list">{finished.map(row)}</ul>
          </details>
        )}
      </>
    );
  }

  if (current?.type === 'receta') {
    const kinds = recipeSchema?.properties['Tipo de Comida']?.select?.options.map((o) => o.name) ?? [];
    const found = recipes
      .filter((p) => (!type || p.properties['Tipo de Comida']?.select?.name === type) && titleOf(p).toLowerCase().includes(search.trim().toLowerCase()))
      .sort((a, b) => titleOf(a).localeCompare(titleOf(b)));
    return (
      <>
        <Back title="Recetas" onBack={() => onPick(null)} />
        <input className="input n-search" type="search" aria-label="Buscar receta" placeholder="Buscar receta" value={search} onChange={(e) => setSearch(e.target.value)} />
        <div className="chips-scroll">
          {[null, ...kinds].map((k) => (
            <button type="button" key={k ?? ''} className={`chip-filter ${type === k ? 'on' : ''}`} aria-pressed={type === k} onClick={() => setType(k)}>
              {k ?? 'Todas'}
            </button>
          ))}
        </div>
        <ul className="n-list">
          {found.map((p) => (
            <li key={p.id}>
              <button type="button" className="n-row" onClick={() => onOpen(p.id)}>
                <span className="n-title">{titleOf(p) || 'Sin título'}</span>
                <span className="n-meta">{[p.properties['Tipo de Comida']?.select?.name, p.properties['Complejidad']?.select?.name].filter(Boolean).join(' · ')}</span>
              </button>
            </li>
          ))}
        </ul>
        {found.length === 0 && <p className="empty">{loading ? 'Cargando desde Notion…' : 'No hay recetas aquí.'}</p>}
        {recipeSchema && <Add ds={RECIPES_ID} schema={recipeSchema} props={{}} label="Nueva receta" actions={actions} />}
      </>
    );
  }

  return (
    <div className="n-grid">
      {names.map((name) => (
        <button type="button" key={name} className="n-tile" onClick={() => onPick({ type: 'lista', name })}>
          <strong>{name}</strong>
          <span className="n-meta">{lists.filter((p) => listOf(p) === name && !done(p)).length} pendientes</span>
        </button>
      ))}
      {recipeSchema && (
        <button type="button" className="n-tile" onClick={() => onPick({ type: 'receta' })}>
          <strong>Recetas</strong>
          <span className="n-meta">{recipes.length} guardadas</span>
        </button>
      )}
      {!listSchema && <p className="empty">{loading ? 'Cargando desde Notion…' : 'No se pudieron leer las listas.'}</p>}
    </div>
  );
}
