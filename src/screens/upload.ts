import { errorText, type Actions } from './context';

/** El plan gratis de Notion admite hasta 5 MB por archivo. */
const MAX = 5 * 1024 * 1024;

/** Sube una imagen o un archivo y lo pone al final de la página. */
export async function attach(actions: Actions, pageId: string, file: File, type: 'image' | 'file'): Promise<void> {
  if (file.size > MAX) return actions.notify('El archivo pasa de 5 MB, que es lo que admite Notion.');
  actions.notify(`Subiendo ${file.name}…`);
  try {
    const id = await actions.client.uploadFile(file, file.name);
    const source = { type: 'file_upload', file_upload: { id }, ...(type === 'file' ? { name: file.name } : {}) };
    await actions.client.appendBlocks(pageId, [{ object: 'block', type, [type]: source }]);
    actions.notify(`Agregado: ${file.name}`);
  } catch (err) {
    actions.notify(`No se confirmó. Míralo antes de repetir. ${errorText(err)}`);
  }
}
