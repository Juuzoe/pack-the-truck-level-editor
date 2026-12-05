import { DEFAULT_PHYSICS, customPhysics, physicsSettings, setPhysicsSettings } from './physics-settings';
import { PHYSICS_RANGES } from '../../shared/physics';
import { createTeamControls, LEVEL_DRAFT_KEY } from './team-editor';
import { BALANCE_REVISION, BOARD_SEASON, parseTeamBalance } from '../../shared/team-balance';
import { getPreviewLevels, hasPreviewLevels, setPreviewLevels } from '../../shared/levels';
const GEL_KEY = 'pack-the-truck:grip-gel:v1' + (BALANCE_REVISION === 'standard' ? '' : ':' + BALANCE_REVISION);
try {
  const saved: unknown = JSON.parse(localStorage.getItem(LEVEL_DRAFT_KEY) ?? '{}');
  setPreviewLevels(parseTeamBalance({ version: 1, items: {}, levels: saved, glue: {} }).levels);
} catch { /* A damaged or unavailable local draft must not stop the game. */ }
import { ANIMALS, ITEM_CATALOG, defaultItemSettings, type ItemSettings } from '../../shared/items';

import { DEFAULT_GRIP, parseGripSettings, type GripSettings } from '../../shared/specials';
let gelConfig = { ...DEFAULT_GRIP };
try { gelConfig = parseGripSettings(JSON.parse(localStorage.getItem(GEL_KEY) ?? 'null')); } catch { /* Use the defaults. */ }
export const gripSettings = (): GripSettings => ({ ...gelConfig });
const customGel = () => (Object.keys(DEFAULT_GRIP) as (keyof GripSettings)[]).some(key => gelConfig[key] !== DEFAULT_GRIP[key]);
const KEY = 'pack-the-truck:item-settings:v4' + (BALANCE_REVISION === 'standard' ? '' : ':' + BALANCE_REVISION);
const LEGACY_KEY = 'pack-the-truck:item-settings:v3';
type NumericKey = { [K in keyof ItemSettings]: ItemSettings[K] extends number ? K : never }[keyof ItemSettings];
type Field = [NumericKey, string, number, number, string?];
const FIELDS: Field[] = [
  ['weight', 'Weight', 0.001, 200], ['score', 'Base score', 0, 100000], ['size', 'Size multiplier', 0.1, 4],
  ['maxHealth', 'Health', 1, 10000], ['resistance', 'Damage resistance', 0.05, 100],
  ['hitsToBreak', 'Hits to break', 2, 20, 'fragile'],
  ['safeImpact', 'Safe impact speed', 0, 50], ['impactDamage', 'Impact damage', 0, 1000],
  ['friction', 'Sliding friction', 0, 2], ['staticFriction', 'Resting grip', 0, 4],
  ['bounce', 'Bounciness', 0, 1], ['airDrag', 'Motion damping', 0, 0.5],
  ['moveStrength', 'Animal movement', 0, 5, 'animal'], ['pushStrength', 'Animal pushing', 0, 5, 'animal'],
  ['pullRadius', 'Gravity field radius', 0, 400, 'orb'], ['pullStrength', 'Gravity pull', 0, 0.001, 'orb'],
  ['explosionRadius', 'Explosion radius', 0, 1000, 'bomb'], ['explosionDamage', 'Explosion damage', 0, 1000, 'bomb'],
  ['explosionPush', 'Explosion push', 0, 0.05, 'bomb'],
];
let overrides: Record<string, ItemSettings> = {};
try {
  const current = localStorage.getItem(KEY);
  const saved: unknown = JSON.parse(current ?? (BALANCE_REVISION === 'standard' ? localStorage.getItem(LEGACY_KEY) ?? localStorage.getItem('pack-the-truck:item-settings:v2') : null) ?? '{}');
  if (typeof saved === 'object' && saved !== null) {
    for (const [id, raw] of Object.entries(saved)) {
      if (!ITEM_CATALOG.has(id) || typeof raw !== 'object' || raw === null) continue;
      const values: Record<string, unknown> = Object.fromEntries(Object.entries(raw));
      const config = defaultItemSettings(id);
      for (const [key, , min, max] of FIELDS) {
        const value = values[key];
        // A default outside a field's range (the bonus glue weighs nothing) stays as it is, or
        // reloading the page would turn unchanged settings into custom ones.
        if (typeof value === 'number' && Number.isFinite(value) && value !== config[key]) config[key] = Math.max(min, Math.min(max, key === 'hitsToBreak' ? Math.ceil(value) : value));
      }
      for (const key of ['fragile', 'invulnerable', 'explosive', 'anchored', 'shatterOnImpact'] as const) {
        if (typeof values[key] === 'boolean') config[key] = values[key];
      }
      if (current === null && ITEM_CATALOG.get(id)?.shape === 'gravityorb') {
        if (config.pullStrength === 0.00012) config.pullStrength = defaultItemSettings(id).pullStrength;
        if (config.score === (ITEM_CATALOG.get(id)?.bonus ? 150 : 260)) config.score = 0;
      }
      if (current === null && ITEM_CATALOG.get(id)?.shape === 'statue') {
        if (config.weight === 1.2) config.weight = 60;
        if (!ITEM_CATALOG.get(id)?.bonus && config.score === 620) config.score = defaultItemSettings(id).score;
        config.anchored = false;
      }
      overrides[id] = config;
    }
    if (current === null) localStorage.setItem(KEY, JSON.stringify(overrides));
  }
} catch { /* Storage may be unavailable. Session settings still work. */ }

export const itemSettings = (id: string): ItemSettings => ({ ...(overrides[id] ?? defaultItemSettings(id)) });
/**
 * Whether the pieces, the glue or the physics differ from the team's balance. A player level
 * plays with these, so a run with them changed doesn't prove the level can be done.
 */
export const customTuning = (): boolean => customPhysics() || customGel() || Object.keys(overrides).some((id) => {
  const defaults = defaultItemSettings(id);
  return Object.entries(overrides[id] ?? {}).some(([key, value]) => defaults[key as keyof ItemSettings] !== value);
});
/** The same, or a delivery changed in the team's level editor, which only the built-in deliveries use. */
export const customItems = (): boolean => hasPreviewLevels() || customTuning();
/** A short name for a set of values (FNV-1a of them), so a custom run's best key stays small. */
const fingerprint = (text: string): string => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
};
/** Where this browser's bests are kept: a custom run's own place, or the boards' season. */
export const settingsProfile = (): string => (customItems() ? 'custom-' + fingerprint(JSON.stringify({ items: overrides, gel: gelConfig, physics: physicsSettings(), levels: getPreviewLevels() })) : BOARD_SEASON);

/** The animals in the catalogue, for the one checkbox that makes them all invulnerable. */
const ANIMAL_IDS = [...ITEM_CATALOG].filter(([, d]) => ANIMALS.has(d.shape)).map(([id]) => id);

export function openItemSettings(onApply: (level?: number) => void, level = 0): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'item-settings';
  dialog.setAttribute('aria-labelledby', 'settings-title');
  const title = document.createElement('h2'); title.id = 'settings-title'; title.textContent = 'Items, physics and deliveries';
  const description = document.createElement('p');
  description.textContent = 'Choose an item, Physics settings or Delivery settings below. Apply settings tests your draft immediately. GitLab publishing shares it with the team. Custom test runs stay off the leaderboard.';
  const opener = document.activeElement;
  const pick = document.createElement('label'); pick.className = 'item-pick'; pick.textContent = 'Piece to change';
  const select = document.createElement('select'); pick.append(select);
  const draft = Object.fromEntries([...ITEM_CATALOG.keys()].map((id) => [id, itemSettings(id)]));
  // One checkbox for every animal at once. Each animal's own Invulnerable box follows it, and it
  // shows a dash when only some animals are invulnerable.
  const guard = document.createElement('label'); guard.className = 'animal-guard';
  const guardBox = document.createElement('input'); guardBox.type = 'checkbox';
  guard.append(document.createTextNode('All animals are invulnerable'), guardBox);
  const syncGuard = () => {
    const on = ANIMAL_IDS.filter((id) => draft[id]?.invulnerable).length;
    guardBox.checked = on === ANIMAL_IDS.length;
    guardBox.indeterminate = on > 0 && on < ANIMAL_IDS.length;
  };
  guardBox.onchange = () => {
    for (const id of ANIMAL_IDS) {
      const config = draft[id];
      if (config) config.invulnerable = guardBox.checked;
    }
    render();
  };
  for (const [id, d] of ITEM_CATALOG) if (d.shape !== 'glue') select.add(new Option(d.name, id));
  select.add(new Option('Physics settings', '__physics'));
  select.add(new Option('Glue (placement tool)', '__gel'));
  select.add(new Option('Delivery settings', '__levels'));
  select.add(new Option('GitLab publishing', '__publish'));
  const gelDraft = gripSettings();
  const physicsDraft = physicsSettings();
  const fields = document.createElement('form'); fields.className = 'item-fields';
  fields.onsubmit = (e) => e.preventDefault();
  const team = createTeamControls(draft, gelDraft, physicsDraft, level, render);
  function render(): void {
    fields.replaceChildren();
    syncGuard();
    guard.hidden = select.value.startsWith('__');
    if (select.value === '__levels') { fields.append(team.levelPanel); return; }
    if (select.value === '__publish') { fields.append(team.publishPanel); return; }
    if (select.value === '__physics') {
      const hint = document.createElement('p');
      hint.textContent = 'These values apply to every delivery. Movement and jump strength increase the response to the road. Higher friction and damping reduce movement. Safe impact bonus ignores small hits; damage multiplier controls harder hits. Apply settings restarts the selected delivery with your draft.';
      fields.append(hint);
      for (const [key, label] of [
        ['motionStrength', 'Movement strength'], ['jumpStrength', 'Jump strength'],
        ['frictionScale', 'Friction multiplier'], ['bounceBoost', 'Extra bounce'],
        ['dragScale', 'Motion damping multiplier'], ['safeImpactBonus', 'Extra safe impact speed'],
        ['damageScale', 'Impact damage multiplier'], ['edgeAssist', 'Edge forgiveness'],
        ['edgeZone', 'Edge forgiveness distance'],
      ] as const) {
        const row = document.createElement('label'); row.textContent = label;
        const input = document.createElement('input'); input.type = 'number';
        const [min, max] = PHYSICS_RANGES[key];
        input.min = String(min); input.max = String(max); input.step = 'any'; input.required = true; input.value = String(physicsDraft[key]);
        input.oninput = () => { if (input.checkValidity()) physicsDraft[key] = input.valueAsNumber; };
        row.append(input); fields.append(row);
      }
      return;
    }
    if (select.value === '__gel') {
      for (const [key, label, min, max, step] of [['applications', 'Glue supply (3 is standard)', 0, 10, 1], ['friction', 'Coated sliding friction', 0, 3, 0.1], ['staticFriction', 'Coated resting grip', 0, 10, 0.1], ['radius', 'Floor patch radius', 5, 100, 1]] as const) {
        const row = document.createElement('label'); row.textContent = label;
        const input = document.createElement('input'); input.type = 'number'; input.min = String(min); input.max = String(max); input.step = String(step); input.required = true; input.value = String(gelDraft[key]);
        input.oninput = () => { if (input.checkValidity()) gelDraft[key] = input.valueAsNumber; };
        row.append(input); fields.append(row);
      }
      return;
    }
    const config = draft[select.value]; const d = ITEM_CATALOG.get(select.value);
    if (!config || !d) return;
    const fragileHint = document.createElement('p');
    fragileHint.textContent = 'Only items tagged Fragile can break from hits. Small bumps do nothing. Hits to break sets how many substantial hits a fragile item takes to break. Ice still melts in heat.';
    fields.append(fragileHint);
    for (const [key, label, min, max, condition] of FIELDS) {
      if (key === 'resistance' || key === 'maxHealth') continue;
      if (condition === 'fragile' && !config.fragile) continue;
      if (condition === 'animal' && !ANIMALS.has(d.shape) || condition === 'bomb' && d.shape !== 'bomb' || condition === 'orb' && d.shape !== 'gravityorb') continue;
      const row = document.createElement('label'); row.textContent = label;
      const input = document.createElement('input'); input.type = 'number'; input.min = String(min); input.max = String(max);
      input.step = key === 'hitsToBreak' ? '1' : 'any'; input.required = true; input.value = String(config[key]);
      input.oninput = () => { if (input.checkValidity()) config[key] = input.valueAsNumber; };
      row.append(input); fields.append(row);
    }
    for (const [key, label] of [['fragile', 'Fragile'], ['invulnerable', 'Invulnerable'], ['explosive', 'Explosive'], ['anchored', 'Lock to the truck while driving']] as const) {
      if (key === 'explosive' && d.shape !== 'bomb') continue;
      const row = document.createElement('label'); row.textContent = label;
      const input = document.createElement('input'); input.type = 'checkbox'; input.dataset.setting = key; input.checked = config[key];
      input.onchange = () => { config[key] = input.checked; if (key === 'fragile') { render(); fields.querySelector<HTMLInputElement>('input[data-setting="fragile"]')?.focus(); } else syncGuard(); }; row.append(input); fields.append(row);
    }
  }
  let previousPick = select.value;
  select.onchange = () => { if (!fields.reportValidity()) { select.value = previousPick; return; } previousPick = select.value; render(); };
  const actions = document.createElement('div'); actions.className = 'settings-actions';
  const button = (text: string, action: () => void, primary = false) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = action; actions.append(b);
    if (primary) b.className = 'primary';
    return b;
  };
  // Escape and Cancel both end here, not on the close event, which can come late. Focus goes back
  // to the button that opened the dialog.
  const close = () => {
    if (dialog.open) dialog.close();
    if (!dialog.isConnected) return;
    dialog.remove();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  };
  dialog.addEventListener('cancel', close);
  button('Reset selected values', () => { if (select.value === '__levels') { team.resetLevel(); return; } if (select.value === '__publish') return; if (select.value === '__physics') Object.assign(physicsDraft, DEFAULT_PHYSICS); else if (select.value === '__gel') Object.assign(gelDraft, DEFAULT_GRIP); else draft[select.value] = defaultItemSettings(select.value); render(); });
  button('Reset all', () => { for (const id of ITEM_CATALOG.keys()) draft[id] = defaultItemSettings(id); Object.assign(gelDraft, DEFAULT_GRIP); Object.assign(physicsDraft, DEFAULT_PHYSICS); team.resetLevels(); render(); });
  button('Cancel', close);
  button('Apply settings', () => {
    if (!fields.reportValidity()) return;
    try { team.validate(); team.apply(); } catch (error) { team.status.textContent = error instanceof Error ? error.message : 'Check the draft values.'; return; }
    setPhysicsSettings(physicsDraft);
    overrides = draft;
    gelConfig = parseGripSettings(gelDraft);
    try { localStorage.setItem(GEL_KEY, JSON.stringify(gelConfig)); } catch { /* Keep session values. */ }
    try { localStorage.setItem(KEY, JSON.stringify(overrides)); } catch { /* Keep session values. */ }
    const nextLevel = team.selectedLevel();
    close(); onApply(nextLevel);
  }, true);
  const commit = button('Commit to GitLab', () => {
    if (!fields.reportValidity()) return;
    commit.disabled = true;
    void team.commit().catch(error => {
      team.status.textContent = error instanceof Error ? error.message : 'The draft could not be committed.';
      select.value = '__publish'; previousPick = select.value; render();
    }).finally(() => { commit.disabled = false; });
  });
  dialog.append(title, description, guard, pick, fields, team.status, actions); document.body.append(dialog); render(); dialog.showModal();
}
