import { DEFAULT_PHYSICS } from './physics-settings';
import type { PhysicsSettings } from '../../shared/physics';
import { TEAM_BALANCE, BALANCE_REVISION, balanceFingerprint, isRecord, parseTeamBalance, type TeamBalance, type LevelBalance } from '../../shared/team-balance';
import { JOBS, ORIGINAL_JOBS, applyLevelBalance, getPreviewLevels, setPreviewLevels, piecesOf, totalPieces } from '../../shared/levels';
import { ITEM_CATALOG, defaultItemSettings, type ItemSettings } from '../../shared/items';
import { DEFAULT_GRIP, type GripSettings } from '../../shared/specials';
import { gitlabBalanceRequest } from './api';
import { SCENES, SCENE_LABELS, isSceneName, sceneFor } from '../../shared/scenes';

export const LEVEL_DRAFT_KEY = 'pack-the-truck:level-draft:' + BALANCE_REVISION;
let connection: { token: string; branch: string; revision: string; baseline: TeamBalance } | null = null;
const clone = <T>(value: T): T => structuredClone(value);

function metadata(raw: unknown): { revision: string; data: TeamBalance } {
  if (!isRecord(raw) || typeof raw.last_commit_id !== 'string' || !/^[a-f0-9]{40,64}$/.test(raw.last_commit_id) || raw.encoding !== 'base64' || typeof raw.content !== 'string' || raw.content.length > 300000) throw new Error('GitLab returned an invalid balance file.');
  const bytes = Uint8Array.from(atob(raw.content.replace(/\s/g, '')), c => c.charCodeAt(0));
  return { revision: raw.last_commit_id, data: parseTeamBalance(JSON.parse(new TextDecoder().decode(bytes))) };
}

/** Panels share the item dialog's draft; nothing changes in the game until Apply is pressed. */
export function createTeamControls(items: Record<string, ItemSettings>, glue: GripSettings, physics: PhysicsSettings, startLevel: number, refreshItems: () => void) {
  let levels: Record<string, LevelBalance> = { ...clone(TEAM_BALANCE.levels), ...getPreviewLevels() };
  const levelPanel = document.createElement('div'); levelPanel.className = 'team-level-panel';
  const publishPanel = document.createElement('div'); publishPanel.className = 'team-publish-panel';
  const status = document.createElement('p'); status.setAttribute('role', 'status'); status.className = 'team-status';
  const levelPick = document.createElement('select');
  levelPick.setAttribute('aria-label', 'Delivery to edit');
  for (const [index, job] of JOBS.entries()) levelPick.add(new Option((index + 1) + '. ' + job.name, String(index)));
  levelPick.value = String(startLevel);
  const body = document.createElement('div');
  const label = (text: string, input: HTMLElement) => { const row = document.createElement('label'); row.textContent = text; row.append(input); return row; };
  const button = (text: string, action: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = action; return b; };
  const number = (text: string, value: number, min: number, max: number, step: string, change: (v: number) => void) => {
    const input = document.createElement('input'); input.type = 'number'; input.value = String(value); input.min = String(min); input.max = String(max); input.step = step; input.required = true;
    input.oninput = () => change(input.valueAsNumber);
    return label(text, input);
  };
  const currentIndex = () => Number(levelPick.value);
  function draftLevel(): LevelBalance { return levels[currentIndex()] ??= clone(TEAM_BALANCE.levels[currentIndex()] ?? {}); }
  function renderLevel(): void {
    body.replaceChildren();
    const index = currentIndex(), base = ORIGINAL_JOBS[index];
    if (!base) return;
    const patch = levels[index];
    const job = applyLevelBalance(base, patch, index);
    const name = document.createElement('input'); name.type = 'text'; name.required = true; name.maxLength = 80; name.value = job.name;
    name.oninput = () => { draftLevel().name = name.value; };
    body.append(label('Delivery name', name), number('Truck bed length', job.w, 100, 800, '1', v => { draftLevel().w = v; }), number('Truck bed height', job.h, 80, 450, '1', v => { draftLevel().h = v; }), number('Glue applications', job.glue ?? 0, 0, 10, '1', v => { draftLevel().glue = v; }), number('Seconds of Faster', job.faster ?? 0, 0, 60, '1', v => { draftLevel().faster = v; }), number('Seconds of Slower', job.slower ?? 0, 0, 60, '1', v => { draftLevel().slower = v; }));
    for (const [key, text] of [['roof', 'Roof over the truck'], ['light', 'Traffic light on the route']] as const) {
      const input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!job[key]; input.onchange = () => { draftLevel()[key] = input.checked; }; body.append(label(text, input));
    }
    // The world: the one this delivery names, or the one its number gives it.
    const world = document.createElement('select');
    world.add(new Option('By its number: ' + SCENE_LABELS[sceneFor(index, { ...(base.heat ? { heat: true } : {}) })], ''));
    for (const name of SCENES) world.add(new Option(SCENE_LABELS[name], name));
    world.value = patch?.scene ?? '';
    world.onchange = () => { const target = draftLevel(); if (isSceneName(world.value)) target.scene = world.value; else delete target.scene; };
    body.append(label('World', world));
    const hint = document.createElement('p'); hint.textContent = 'Cargo sizes below affect only this delivery. Item physics above apply to every delivery. A quantity of zero removes a piece. The optional bonus is selected automatically.'; body.append(hint);
    const originals = piecesOf(ORIGINAL_JOBS[index]!).filter(d => !d.bonus);
    const effective = new Map(piecesOf(job).map(d => [d.id, d]));
    for (const original of originals) {
      const d = effective.get(original.id);
      const value = patch?.pieces?.[original.id] ?? { limit: d?.limit ?? 0, scale: d?.scale ?? original.scale };
      const field = document.createElement('fieldset'); const legend = document.createElement('legend'); legend.textContent = original.name; field.append(legend);
      const change = (key: 'limit' | 'scale', next: number) => {
        const target = draftLevel(); target.pieces ??= {};
        target.pieces[original.id] = { ...value, ...(target.pieces[original.id] ?? {}), [key]: next };
      };
      field.append(number('Quantity of ' + original.name.toLowerCase(), value.limit, original.id === job.mission?.piece ? 1 : 0, 50, '1', v => change('limit', v)), number('Size of ' + original.single, value.scale, 0.1, 4, 'any', v => change('scale', v)));
      body.append(field);
    }
    body.append(button('Reset this delivery', () => { if (TEAM_BALANCE.levels[index]) levels[index] = clone(TEAM_BALANCE.levels[index]!); else delete levels[index]; renderLevel(); }));
  }
  let previousLevel = levelPick.value;
  levelPick.onchange = () => {
    if (![...body.querySelectorAll('input')].every(input => input.reportValidity())) { levelPick.value = previousLevel; return; }
    previousLevel = levelPick.value; renderLevel();
  };
  levelPanel.append(label('Delivery to edit', levelPick), body); renderLevel();

  function snapshot(): TeamBalance {
    const all: TeamBalance = { version: 1, items: clone(TEAM_BALANCE.items), levels: clone(levels), physics: { ...physics }, glue: balanceFingerprint(glue) === balanceFingerprint(DEFAULT_GRIP) ? clone(TEAM_BALANCE.glue) : { ...glue } };
    for (const [id, config] of Object.entries(items)) {
      if (ITEM_CATALOG.get(id)?.shape === 'glue') continue;
      if (balanceFingerprint(config) !== balanceFingerprint(defaultItemSettings(id))) all.items[id] = { ...config };
    }
    const parsed = parseTeamBalance(all);
    for (const [index, patch] of Object.entries(parsed.levels)) {
      const base = ORIGINAL_JOBS[Number(index)];
      if (!base) throw new Error('A saved delivery no longer exists.');
      const allowed = new Set(piecesOf(ORIGINAL_JOBS[Number(index)]!).filter(d => !d.bonus).map(d => d.id));
      if (Object.keys(patch.pieces ?? {}).some(id => !allowed.has(id))) throw new Error('A saved delivery contains an unknown cargo piece.');
      const count = totalPieces(applyLevelBalance(base, patch, Number(index)));
      if (count < 1 || count > 150) throw new Error('Keep between 1 and 150 required pieces in each delivery.');
    }
    return parsed;
  }
  const token = document.createElement('input'); token.type = 'password'; token.autocomplete = 'off'; token.spellcheck = false; token.placeholder = 'GitLab API token';
  const branch = document.createElement('input'); branch.value = connection?.branch ?? 'main'; branch.autocomplete = 'off';
  const message = document.createElement('input'); message.value = 'Tune Pack the Truck items and deliveries'; message.maxLength = 160;
  const intro = document.createElement('p'); intro.textContent = 'Connect once per tab with your own GitLab API token. You need write access to the selected branch. Your token stays in tab memory and is sent only to GitLab. A commit saves the current draft for the team. Publishing to main starts the site build.';
  const connect = button('Connect GitLab', () => { void (async () => {
    connect.disabled = true; connection = null; branch.disabled = false;
    try {
      const secret = token.value.trim(), target = branch.value.trim();
      if (!secret || !target) throw new Error('Enter your API token and branch first.');
      const remote = metadata(await gitlabBalanceRequest(secret, target));
      if (balanceFingerprint(remote.data) !== balanceFingerprint(TEAM_BALANCE)) throw new Error('This game build is older than the branch balance. Export your draft, then open the latest deployed build before connecting.');
      connection = { token: secret, branch: target, revision: remote.revision, baseline: remote.data }; token.value = ''; branch.disabled = true;
      status.textContent = 'Connected to GitLab branch ' + target + '. Your draft is ready to commit.';
    } catch (error) { status.textContent = error instanceof Error ? error.message : 'GitLab could not connect.'; }
    finally { connect.disabled = false; }
  })(); });
  const disconnect = button('Disconnect GitLab', () => { connection = null; token.value = ''; branch.disabled = false; status.textContent = 'Disconnected. Your draft is still here.'; });
  const backup = button('Export draft', () => {
    try {
      const file = new Blob([JSON.stringify(snapshot(), null, 2) + '\n'], { type: 'application/json' });
      const url = URL.createObjectURL(file), a = document.createElement('a'); a.href = url; a.download = 'pack-the-truck-balance.json'; a.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent = 'Draft exported. It contains no GitLab credentials.';
    } catch (error) { status.textContent = error instanceof Error ? error.message : 'Check the draft values.'; }
  });
  const load = document.createElement('input'); load.type = 'file'; load.accept = '.json,application/json';
  load.onchange = () => { void (async () => {
    try {
      const file = load.files?.[0]; if (!file) return;
      if (file.size > 200000) throw new Error('This draft file is too large.');
      const data = parseTeamBalance(JSON.parse(await file.text()));
      for (const [id, patch] of Object.entries(data.levels)) {
        const base = ORIGINAL_JOBS[Number(id)];
        if (!base) throw new Error('This draft contains an unknown delivery.');
        applyLevelBalance(base, patch, Number(id));
      }
      if (Object.keys(data.items).some(id => !ITEM_CATALOG.has(id))) throw new Error('This draft contains an unknown item.');
      for (const id of Object.keys(items)) items[id] = { ...defaultItemSettings(id), ...(data.items[id] ?? {}) };
      Object.assign(glue, DEFAULT_GRIP, data.glue); Object.assign(physics, DEFAULT_PHYSICS, data.physics); levels = clone(data.levels); snapshot(); renderLevel(); refreshItems(); status.textContent = 'Draft imported. Apply it to test, or commit it for the team.';
    } catch (error) { status.textContent = error instanceof Error ? error.message : 'This draft could not be imported.'; }
    finally { load.value = ''; }
  })(); };
  publishPanel.append(intro, label('GitLab API token', token), label('Branch to commit to', branch), connect, disconnect, label('Commit message', message), backup, label('Import a draft', load));
  if (connection) { branch.disabled = true; status.textContent = 'Connected to GitLab branch ' + connection.branch + '.'; }
  let busy = false;
  return {
    levelPanel, publishPanel, status,
    selectedLevel: currentIndex,
    resetLevel: () => { const index = currentIndex(); if (TEAM_BALANCE.levels[index]) levels[index] = clone(TEAM_BALANCE.levels[index]!); else delete levels[index]; renderLevel(); },
    resetLevels: () => { levels = clone(TEAM_BALANCE.levels); renderLevel(); },
    validate: () => { snapshot(); },
    apply: () => {
      snapshot();
      const preview = Object.fromEntries(Object.entries(levels).filter(([id, value]) => balanceFingerprint(value) !== balanceFingerprint(TEAM_BALANCE.levels[id] ?? {})));
      setPreviewLevels(preview);
      try { localStorage.setItem(LEVEL_DRAFT_KEY, JSON.stringify(preview)); } catch { /* The session draft still works. */ }
    },
    commit: async () => {
      if (busy) return;
      if (!connection) throw new Error('Choose GitLab publishing and connect your account first.');
      const active = connection, data = snapshot(), content = JSON.stringify(data, null, 2) + '\n';
      if (balanceFingerprint(data) === balanceFingerprint(active.baseline)) throw new Error('There are no changes to commit.');
      if (!message.value.trim()) throw new Error('Write a short commit message.');
      busy = true; status.textContent = 'Committing the draft to GitLab…';
      try {
        const latest = metadata(await gitlabBalanceRequest(active.token, active.branch));
        if (latest.revision !== active.revision) throw new Error('Another teammate changed the balance. Your draft is safe. Export it, then reconnect from the latest build.');
        await gitlabBalanceRequest(active.token, active.branch, 'PUT', { branch: active.branch, content, commit_message: message.value.trim(), last_commit_id: active.revision });
        connection = null;
        status.textContent = 'Committed to GitLab branch ' + active.branch + '. The team can load it after the site build finishes. You can keep testing this draft.';
        // Reconnect only if the file still contains our commit; never adopt a teammate's revision silently.
        try {
          const saved = metadata(await gitlabBalanceRequest(active.token, active.branch));
          if (balanceFingerprint(saved.data) === balanceFingerprint(data)) connection = { ...active, revision: saved.revision, baseline: data };
        } catch { /* The commit succeeded. Its confirmation must not become a failure. */ }
      } finally { busy = false; }
    },
  };
}
