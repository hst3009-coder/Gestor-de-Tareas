import { useState } from 'react';
import type { NotionSchema, PropertyPatch } from '../notion/model';
import { create } from '../notion/store';
import { errorText, type Actions } from './context';
import { Sheet } from './Sheet';

interface Props {
  title: string;
  ds: string;
  schema: NotionSchema;
  props: Record<string, PropertyPatch>;
  actions: Actions;
  onCreated: (id: string) => void;
  onClose: () => void;
}

/** Los accesos "Nueva nota / evento / proyecto" de Inicio: solo pide el nombre. */
export function QuickNew({ title, ds, schema, props, actions, onCreated, onClose }: Props) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    const text = name.trim();
    if (!text || saving) return;
    setSaving(true);
    try {
      const titleProp = Object.keys(schema.properties).find((k) => schema.properties[k].type === 'title')!;
      const page = await create(actions.client, ds, titleProp, text, props);
      actions.notify(`Guardado: ${text}`);
      onClose();
      onCreated(page.id);
    } catch (err) {
      actions.notify(`No se pudo guardar. ${errorText(err)}`);
      setSaving(false);
    }
  };

  return (
    <Sheet title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input className="r-input" autoFocus aria-label="Nombre" placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="submit" className="r-cta" disabled={!name.trim() || saving}>
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </form>
    </Sheet>
  );
}
