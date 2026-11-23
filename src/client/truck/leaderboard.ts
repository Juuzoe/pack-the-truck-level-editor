import { handleOf, type DayCrash, type Leaderboard, type LeaderboardEntry } from '../../shared/api';
import { jobAt } from '../../shared/levels';
import { fetchDaily, fetchLeaderboard, type Failure, type Outcome } from './api';
import { localBest } from './storage';

const LOADER_DELAY_MS = 300;
let request = 0;
/**
 * Starts watching a player's recorded ride, given their name, how it is shown, and the day
 * for a ride on a day's board; set by whoever opens the board.
 */
export type OnWatch = (username: string, handle: string, day?: number) => void;
let watch: OnWatch | null = null;
/** Plays the crash of the day in slow motion, given the crash, whose it was as shown, and the day. */
export type OnCrash = (crash: DayCrash, handle: string, day: number) => void;
let watchCrash: OnCrash | null = null;

/**
 * What the board shows. On the delivery of the day it has two views, that day's scores and
 * all time, with the day's first. Boards already known are shown without a fetch.
 */
let shown = { level: 0, daily: false, today: false };
let known: { all: Leaderboard | null; today: Leaderboard | null } = { all: null, today: null };

function parts() {
  const dialog = document.getElementById('board');
  const title = document.getElementById('board-title');
  const body = document.getElementById('board-body');
  const views = document.getElementById('board-views');
  const todayButton = document.getElementById('board-today');
  const allButton = document.getElementById('board-all');
  return dialog instanceof HTMLDialogElement && title && body && views && todayButton && allButton
    ? { dialog, title, body, views, todayButton, allButton }
    : null;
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
function row(e: LeaderboardEntry, total: number, you: string | null, site: Leaderboard['site'], day: number | undefined): HTMLLIElement {
  const li = document.createElement('li');
  const mine = e.username === you;
  if (mine) li.className = 'you';
  const who = document.createElement('span');
  who.className = 'who';
  const name = document.createElement('span');
  name.className = 'name';
  const handleText = handleOf(e.username, site);
  const handle = span('handle', handleText);
  handle.title = handleText;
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
    button.setAttribute('aria-label', `Watch the ride of ${handleText}`);
    button.onclick = () => onWatch(e.username, handleText, day);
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

/**
 * The crash of the day, over that day's scores: who lost what, and a button to watch it in
 * slow motion.
 */
function crashOfTheDay(board: Leaderboard): HTMLElement | null {
  const crash = board.crash;
  const day = board.day;
  if (!crash || day === undefined) return null;
  const who = handleOf(crash.username, board.site);
  const box = document.createElement('div');
  box.className = 'board-crash';
  const text = document.createElement('p');
  const title = document.createElement('b');
  title.textContent = 'Crash of the day';
  text.append(title, ` ${who} lost ${plural(crash.pieces, 'piece', 'pieces')} worth ${crash.value} points in two seconds.`);
  box.append(text);
  const onCrash = watchCrash;
  if (onCrash) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'watch icon labelled';
    button.innerHTML = `${PLAY_ICON}<span>Watch</span>`;
    button.setAttribute('aria-label', `Watch the crash of ${who} in slow motion`);
    button.onclick = () => onCrash(crash, who, day);
    box.append(button);
  }
  return box;
}

function render(body: HTMLElement, board: Leaderboard): void {
  const you = board.you?.username ?? null;
  const day = board.day;
  const nodes: Node[] = [];
  const crash = crashOfTheDay(board);
  if (crash) nodes.push(crash);
  if (!board.entries.length) {
    nodes.push(
      paragraph(day === undefined ? 'No scores yet. Finish this delivery to set the first one.' : 'No scores yet today. Finish this delivery to set the first one.')
    );
  } else {
    const list = document.createElement('ol');
    list.className = 'board-list';
    list.append(...board.entries.map((e) => row(e, board.total, you, board.site, day)));
    nodes.push(list);
    if (board.you && !board.entries.some((e) => e.username === you)) {
      const mine = document.createElement('ol');
      mine.className = 'board-list board-you';
      mine.append(row(board.you, board.total, you, board.site, day));
      nodes.push(mine);
    }
    nodes.push(paragraph(`${plural(board.players, 'player', 'players')} ${day === undefined ? 'on this delivery' : 'today'}.`, 'muted'));
    if (!board.you) nodes.push(paragraph(day === undefined ? 'Finish this delivery to get a rank.' : 'Finish this delivery to get a rank for today.', 'muted'));
  }
  body.replaceChildren(...nodes);
}

/** Today's board, when today's delivery of the day is still the one being shown. */
async function fetchToday(level: number): Promise<Outcome<Leaderboard> | 'new-day'> {
  const outcome = await fetchDaily();
  if (!outcome.ok) return outcome;
  return outcome.value.level === level ? { ok: true, value: outcome.value.board } : 'new-day';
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
    retry.onclick = () => load();
    nodes.push(retry);
  }
  const best = deviceBest(level);
  if (best) nodes.push(best);
  body.replaceChildren(...nodes);
}

function load(): void {
  const ui = parts();
  if (!ui) return;
  const id = ++request;
  const { level, today } = shown;
  const loader = window.setTimeout(() => {
    if (id === request) ui.body.replaceChildren(paragraph('Loading scores…', 'muted'));
  }, LOADER_DELAY_MS);
  void (today ? fetchToday(level) : fetchLeaderboard(level)).then((outcome) => {
    window.clearTimeout(loader);
    if (id !== request || !ui.dialog.open) return;
    if (outcome === 'new-day') {
      ui.body.replaceChildren(paragraph('A new day has started, with a new delivery of the day. All time still has the scores for this one.'));
      return;
    }
    if (outcome.ok) {
      known[today ? 'today' : 'all'] = outcome.value;
      render(ui.body, outcome.value);
    } else renderFailure(ui.body, level, outcome);
  });
}

/** Shows the chosen view: the board already known, or a fetch. */
function showView(): void {
  const ui = parts();
  if (!ui) return;
  ui.views.hidden = !shown.daily;
  ui.todayButton.setAttribute('aria-pressed', String(shown.today));
  ui.allButton.setAttribute('aria-pressed', String(!shown.today));
  const board = shown.today ? known.today : known.all;
  if (board) {
    request++;
    render(ui.body, board);
  } else {
    ui.body.replaceChildren();
    load();
  }
}

/**
 * Opens the leaderboard for a level. A board the caller already has is shown without a fetch.
 * `onWatch` adds a Watch button to players whose best ride was recorded. `today` is given on
 * the delivery of the day, whose board then opens on that day's scores.
 */
export function openLeaderboard(level: number, all?: Leaderboard | null, onWatch?: OnWatch, today?: { board: Leaderboard | null; onCrash?: OnCrash }): void {
  const ui = parts();
  if (!ui) return;
  watch = onWatch ?? null;
  watchCrash = today?.onCrash ?? null;
  shown = { level, daily: !!today, today: !!today };
  known = { all: all ?? null, today: today?.board ?? null };
  ui.todayButton.onclick = () => {
    shown.today = true;
    showView();
  };
  ui.allButton.onclick = () => {
    shown.today = false;
    showView();
  };
  ui.title.textContent = `${jobAt(level).name} leaderboard`;
  if (!ui.dialog.open) ui.dialog.showModal();
  showView();
}

/** Whether the leaderboard dialog is open. */
export const leaderboardOpen = (): boolean => !!parts()?.dialog.open;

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
