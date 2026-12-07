/** Matter sums each part's local inertia but omits the distance to the compound centre. */
export type InertiaPart = { mass: number; inertia: number; position: { x: number; y: number } };
export type InertiaBody = InertiaPart & { parts: readonly InertiaPart[] };

/** Parallel-axis theorem, using Matter's existing factor of four for rotational inertia. */
export function compoundInertia(body: InertiaBody): number {
  if (body.parts.length < 2 || !Number.isFinite(body.mass) || !Number.isFinite(body.inertia)) return body.inertia;
  const parts = body.parts.slice(1);
  let mass = 0, inertia = 0;
  for (const part of parts) {
    if (!Number.isFinite(part.mass) || !Number.isFinite(part.inertia)) return body.inertia;
    const dx = part.position.x - body.position.x, dy = part.position.y - body.position.y;
    mass += part.mass;
    inertia += part.inertia + 4 * part.mass * (dx * dx + dy * dy);
  }
  return mass > 0 ? inertia * body.mass / mass : body.inertia;
}
