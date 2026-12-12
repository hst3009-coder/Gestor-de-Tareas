/** Id corto, único y ordenable por tiempo de creación. */
export function newId(): string {
  const time = Date.now().toString(36).padStart(9, '0');
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('');
  return time + rand;
}
