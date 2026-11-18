import type { Leaderboard, LeaderboardEntry } from '../../shared/api';
import { jobAt } from '../../shared/levels';
import { fetchLeaderboard, type Failure } from './api';
import { localBest } from './storage';

const LOADER_DELAY_MS = 300;
let request = 0;
/** Starts watching a player's recorded ride; set by whoever opens the board. */
let watch: ((username: string) => void) | null = null;

function parts() {
  const dialog = document.getElementById('board');
  const title = document.getElementById('board-title');
  const body = document.getElementById('board-body');
  return dialog instanceof HTMLDialogElement && title && body ? { dialog, title, body } : null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function row(e: LeaderboardEntry, total: number, you: string | null): HTMLLIElement {
  const li = document.createElement('li');
  if (e.username === you) li.className = 'you';
  const rank = document.createElement('span');
  rank.className = 'rank';
  rank.textContent = `#${e.rank}`;
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = e.username === you ? `u/${e.username} (you)` : `u/${e.username}`;
  name.title = `u/${e.username}`;
  const points = document.createElement('span');
  points.className = 'points';
  points.textContent = `${e.points} pts`;
  const delivered = document.createElement('span');
  delivered.className = 'delivered';
  delivered.textContent = `${e.delivered}/${total}`;
  delivered.title = `${e.delivered} of ${total} pieces delivered`;
  li.append(rank, name, points, delivered);
  const onWatch = watch;
  if (e.replay && onWatch) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'watch';
    button.textContent = 'Watch';
    button.setAttribute('aria-label', `Watch the ride of u/${e.username}`);
    button.onclick = () => onWatch(e.username);
    li.append(button);
  } else {
    const none = document.createElement('span');
    none.className = 'watch-none';
    li.append(none);
  }
  return li;
}

function paragraph(text: string, className = ''): HTMLParagraphElement {
  const p = document.createElement('p');
  p.textContent = text;
  if (className) p.className = className;
  return p;
}

function deviceBest(level: number): HTMLParagraphElement | null {
  const best = localBest(level);
  return best ? paragraph(`Your best in this browser: ${best.points} points.`, 'muted') : null;
}

function render(body: HTMLElement, board: Leaderboard): void {
  const you = board.you?.username ?? null;
  const nodes: Node[] = [];
  if (!board.entries.length) {
    nodes.push(paragraph('No scores yet. Finish this delivery to set the first one.'));
  } else {
    const list = document.createElement('ol');
    list.className = 'board-list';
    list.append(...board.entries.map((e) => row(e, board.total, you)));
    nodes.push(list);
    if (board.you && !board.entries.some((e) => e.username === you)) {
      const mine = document.createElement('ol');
      mine.className = 'board-list board-you';
      mine.append(row(board.you, board.total, you));
      nodes.push(mine);
    }
    nodes.push(paragraph(`${plural(board.players, 'player', 'players')} on this delivery.`, 'muted'));
    if (!board.you) nodes.push(paragraph('Finish this delivery to get a rank.', 'muted'));
  }
  body.replaceChildren(...nodes);
}

function renderFailure(body: HTMLElement, level: number, failure: Failure): void {
  const nodes: Node[] = [
    paragraph(
      failure.kind === 'unavailable'
        ? 'Leaderboards work in the Reddit post. Play there to compare scores with other players.'
        : failure.message
    ),
  ];
  if (failure.kind === 'offline' || failure.kind === 'failed') {
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Try again';
    retry.onclick = () => load(level);
    nodes.push(retry);
  }
  const best = deviceBest(level);
  if (best) nodes.push(best);
  body.replaceChildren(...nodes);
}

function load(level: number): void {
  const ui = parts();
  if (!ui) return;
  const id = ++request;
  const loader = window.setTimeout(() => {
    if (id === request) ui.body.replaceChildren(paragraph('Loading scores…', 'muted'));
  }, LOADER_DELAY_MS);
  void fetchLeaderboard(level).then((outcome) => {
    window.clearTimeout(loader);
    if (id !== request || !ui.dialog.open) return;
    if (outcome.ok) render(ui.body, outcome.value);
    else renderFailure(ui.body, level, outcome);
  });
}

/**
 * Opens the leaderboard for a level. A board the caller already has is shown without a fetch.
 * `onWatch` adds a Watch button to players whose best ride was recorded.
 */
export function openLeaderboard(level: number, known?: Leaderboard | null, onWatch?: (username: string) => void): void {
  const ui = parts();
  if (!ui) return;
  watch = onWatch ?? null;
  ui.title.textContent = `${jobAt(level).name} leaderboard`;
  if (!ui.dialog.open) ui.dialog.showModal();
  if (known) {
    request++;
    render(ui.body, known);
  } else {
    ui.body.replaceChildren();
    load(level);
  }
}

export function closeLeaderboard(): void {
  request++;
  const ui = parts();
  if (ui?.dialog.open) ui.dialog.close();
}

/** Shows a short note above the scores, for example while a replay loads, keeping the list. */
export function leaderboardMessage(text: string): void {
  const ui = parts();
  if (!ui?.dialog.open) return;
  ui.body.querySelector('.board-notice')?.remove();
  ui.body.prepend(paragraph(text, 'board-notice'));
}
