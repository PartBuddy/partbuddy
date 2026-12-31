/** `found` added to the triangles marked `before`, or taken off them; in the order of the mesh. */
export function markedWith(count: number, before: Uint32Array | null, found: Uint32Array, how: 'add' | 'off'): Uint32Array {
  const marked = new Uint8Array(count);
  for (const t of before ?? []) marked[t] = 1;
  for (const t of found) marked[t] = how === 'add' ? 1 : 0;
  const list = new Uint32Array(marked.reduce((sum, value) => sum + value, 0));
  let at = 0;
  marked.forEach((value, t) => {
    if (value) list[at++] = t;
  });
  return list;
}
