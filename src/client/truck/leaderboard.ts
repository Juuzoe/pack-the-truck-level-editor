import { handleOf, type Leaderboard, type LeaderboardEntry } from '../../shared/api';
import { jobAt } from '../../shared/levels';
import { fetchLeaderboard, type Failure } from './api';
import { localBest } from './storage';

const LOADER_DELAY_MS = 300;
let request = 0;
/** Starts watching a player's recorded ride, given their name and how it is shown; set by whoever opens the board. */
let watch: ((username: string, handle: string) => void) | null = null;

function parts() {
  const dialog = document.getElementById('board');
  const title = document.getElementById('board-title');
  const body = document.getElementById('board-body');
  return dialog instanceof HTMLDialogElement && title && body ? { dialog, title, body } : null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const PLAY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>';

function span(className: string, text: string): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = className;
  s.textContent = text;
  return s;
}

/**
 * One player: rank, name with the pieces delivered under it, points, and a Watch button when
 * the ride was recorded. Every row has the same columns and height, with or without a button.
 */
function row(e: LeaderboardEntry, total: number, you: string | null, site: Leaderboard['site']): HTMLLIElement {
  const li = document.createElement('li');
  const mine = e.username === you;
  if (mine) li.className = 'you';
  const who = document.createElement('span');
  who.className = 'who';
  const name = document.createElement('span');
  name.className = 'name';
  const shown = handleOf(e.username, site);
  const handle = span('handle', shown);
  handle.title = shown;
  name.append(handle);
  if (mine) name.append(span('you-tag', 'You'));
  who.append(name, span('delivered', `${e.delivered} of ${total} delivered`));
  const points = span('points', String(e.points));
  points.append(' ', span('unit', 'pts'));
  li.append(span('rank', `#${e.rank}`), who, points);
  const onWatch = watch;
  if (e.replay && onWatch) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'watch icon labelled';
    button.innerHTML = `${PLAY_ICON}<span>Watch</span>`;
    button.setAttribute('aria-label', `Watch the ride of ${shown}`);
    button.onclick = () => onWatch(e.username, shown);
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
    list.append(...board.entries.map((e) => row(e, board.total, you, board.site)));
    nodes.push(list);
    if (board.you && !board.entries.some((e) => e.username === you)) {
      const mine = document.createElement('ol');
      mine.className = 'board-list board-you';
      mine.append(row(board.you, board.total, you, board.site));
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
export function openLeaderboard(level: number, known?: Leaderboard | null, onWatch?: (username: string, handle: string) => void): void {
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
  const notice = paragraph(text, 'board-notice');
  ui.body.prepend(notice);
  // The Watch button pressed may be far down a long list: bring the note into view.
  notice.scrollIntoView({ block: 'nearest' });
}
