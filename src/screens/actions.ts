import { patch, todoName, type NotionSchema, type PropertyPatch } from '../notion/model';
import { donePatch, type Item } from '../notion/sources';
import { write } from '../notion/store';
import { errorText, type Actions } from './context';

/** Marca como terminado y ofrece deshacer. */
export function complete({ client, notify }: Actions, item: Item, schema: NotionSchema) {
  const change = donePatch(item.source, schema);
  if (!change) return;
  const prop = item.source.statusProp;
  const before = prop ? item.page.properties[prop]?.status?.name : undefined;
  const back: Record<string, PropertyPatch> = prop
    ? { [prop]: patch.status(before ?? todoName(schema.properties[prop])) }
    : { [item.source.checkboxProp!]: patch.checkbox(false) };
  const fail = (err: unknown) => notify(`No se guardó "${item.title}". ${errorText(err)}`);
  notify(`Hecho: ${item.title}`, () => void write(client, item.page.id, back).catch(fail));
  void write(client, item.page.id, change).catch(fail);
}
