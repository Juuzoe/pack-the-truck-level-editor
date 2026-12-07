/** Global ride tuning. Kept independent of item/level modules so balance parsing has no cycle. */
export type PhysicsSettings = {
  motionStrength: number; jumpStrength: number; frictionScale: number; bounceBoost: number;
  dragScale: number; safeImpactBonus: number; damageScale: number; edgeAssist: number; edgeZone: number;
};
export const PHYSICS_RANGES = {
  motionStrength: [0, 3], jumpStrength: [0, 4], frictionScale: [0, 2], bounceBoost: [0, 0.4],
  dragScale: [0, 3], safeImpactBonus: [0, 15], damageScale: [0, 3], edgeAssist: [0, 0.35], edgeZone: [10, 120],
} as const;
export const ORIGINAL_PHYSICS: Readonly<PhysicsSettings> = {
  motionStrength: 1.55, jumpStrength: 2.2, frictionScale: 0.78, bounceBoost: 0.08,
  dragScale: 0.7, safeImpactBonus: 1.5, damageScale: 0.45, edgeAssist: 0.18, edgeZone: 55,
};
export function parsePhysicsPatch(input: unknown): Partial<PhysicsSettings> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new Error('Physics settings must be an object.');
  const out: Partial<PhysicsSettings> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(PHYSICS_RANGES, key)) throw new Error('An unknown physics setting was supplied.');
    const field = key as keyof PhysicsSettings;
    const [min, max] = PHYSICS_RANGES[field];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error('A physics setting is outside its allowed range.');
    out[field] = value;
  }
  return out;
}
/** A dead zone followed by a soft onset, so a hit just past a piece's break speed does not count yet. */
export function collisionDamage(speed: number, safeImpact: number, coefficient: number, physics: PhysicsSettings): number {
  const excess = Math.max(0, speed - safeImpact - physics.safeImpactBonus);
  return excess * Math.min(1, excess / 2) * coefficient * physics.damageScale;
}
const unit = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => { const t = unit(v); return t * t * (3 - 2 * t); };
type Box = { min: { x: number; y: number }; max: { x: number; y: number } };
/** Smooth proximity, fading out as support is lost. No catch after the piece has fallen. */
export function edgeWeight(box: Box, left: number, floor: number, scale: number, zone: number): number {
  if (box.min.y >= floor || box.max.x <= left) return 0;
  const width = Math.max(1, box.max.x - box.min.x);
  return smooth(1 - (box.min.x - left) / (zone * scale)) * smooth((box.max.x - left) / (width * 0.5));
}
/** Only damp an existing outward drift/spin. Never add inward motion or change a fall's gravity. */
export function edgeMotion(x: number, spin: number, weight: number, strength: number): { x: number; spin: number } {
  const retention = 1 - strength * weight * 0.025;
  return { x: x < 0 ? x * retention : x, spin: spin * retention };
}
/** Road-frame acceleration expressed along and normal to the tilted bed. */
export function bedAcceleration(x: number, y: number, angle: number): { x: number; y: number } {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: x * c + y * s, y: -x * s + y * c };
}

/** A departing piece retains the truck's translation and the motion of its rotating bed. */
export function roadVelocity(vx: number, vy: number, rx: number, ry: number, angle: number, omega: number, truckX: number, truckY: number): { x: number; y: number } {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const x = vx - omega * ry;
  const y = vy + omega * rx;
  return { x: truckX + x * c - y * s, y: truckY + x * s + y * c };
}

/** Acceleration in the bed's reference frame; the same calculation is used by play and tests. */
export function cargoAcceleration(ax: number, vertical: number, alpha: number, omega: number, rx: number, ry: number, physics: PhysicsSettings, edge = 0, vx = 0, vy = 0, supported = true): { x: number; y: number } {
  const ease = 1 - physics.edgeAssist * edge;
  // Extra road response requires a support path. Airborne cargo retains only the true
  // reference-frame acceleration, so gravity can bring it back to the moving bed.
  // Ease only the extra response near the edge; preserve the truck's base inertia.
  const horizontal = !supported ? 1 : physics.motionStrength > 1 ? 1 + (physics.motionStrength - 1) * ease : physics.motionStrength;
  const jump = !supported ? 1 : physics.jumpStrength > 1 ? 1 + (physics.jumpStrength - 1) * ease : physics.jumpStrength;
  // Coriolis acceleration keeps moving cargo in the same road-frame trajectory as the bed
  // turns underneath it. Omitting it makes a slide or bounce depend on the truck's pitch rate.
  return { x: -(ax - alpha * ry - omega * omega * rx - 2 * omega * vy) * horizontal,
    y: -(vertical + alpha * rx - omega * omega * ry + 2 * omega * vx) * jump };
}
