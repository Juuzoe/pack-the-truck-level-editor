import { BALANCE_REVISION, TEAM_BALANCE, balanceFingerprint } from '../../shared/team-balance';
import { ORIGINAL_PHYSICS, parsePhysicsPatch, type PhysicsSettings } from '../../shared/physics';
export const DEFAULT_PHYSICS: Readonly<PhysicsSettings> = { ...ORIGINAL_PHYSICS, ...TEAM_BALANCE.physics };
const KEY = 'pack-the-truck:physics:v1:' + BALANCE_REVISION;
let config: PhysicsSettings = { ...DEFAULT_PHYSICS };
try {
  const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
  config = { ...DEFAULT_PHYSICS, ...parsePhysicsPatch(saved) };
} catch { /* A missing or damaged draft uses the committed defaults. */ }
export const physicsSettings = (): PhysicsSettings => ({ ...config });
export const customPhysics = (): boolean => balanceFingerprint(config) !== balanceFingerprint(DEFAULT_PHYSICS);
export function setPhysicsSettings(value: PhysicsSettings): void {
  config = { ...DEFAULT_PHYSICS, ...parsePhysicsPatch(value) };
  try { localStorage.setItem(KEY, JSON.stringify(config)); } catch { /* Session settings still work. */ }
}
