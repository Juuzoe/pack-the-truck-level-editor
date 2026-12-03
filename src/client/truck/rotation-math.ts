const TAU = Math.PI * 2;

/** Short signed motion across the atan2 seam; the ring can pass through any number of turns. */
export function angularDelta(previous: number, next: number): number {
  return Math.atan2(Math.sin(next - previous), Math.cos(next - previous));
}

export function snapRotation(angle: number, enabled: boolean): number {
  const step = Math.PI / 12;
  return enabled ? Math.round(angle / step) * step : angle;
}

export function rotationDegrees(angle: number): number {
  return Math.round(((angle % TAU + TAU) % TAU) * 180 / Math.PI) % 360;
}
