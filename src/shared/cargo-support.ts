/** Contact normals point from B towards A, in the same frame as gravity. */
export type SupportContact = { a: number; b: number; nx: number; ny: number };
/** Follow upward load paths from the truck, fixtures and anchored bodies through stacks. */
export function supportedCargo(anchors: Iterable<number>, contacts: readonly SupportContact[], gravity: { x: number; y: number }): Set<number> {
  const supported = new Set(anchors);
  const above = new Map<number, number[]>();
  const magnitude = Math.hypot(gravity.x,gravity.y) || 1;
  for (const c of contacts) {
    const normal = (c.nx*gravity.x+c.ny*gravity.y)/magnitude;
    if (Math.abs(normal)<0.3) continue; // Side contact alone cannot launch cargo.
    const bottom = normal<0 ? c.b : c.a, top = normal<0 ? c.a : c.b;
    const list=above.get(bottom) ?? []; list.push(top); above.set(bottom,list);
  }
  const queue=[...supported];
  for(let i=0;i<queue.length;i++) for(const id of above.get(queue[i]!) ?? []) {
    if(!supported.has(id)){supported.add(id);queue.push(id);}
  }
  return supported;
}
