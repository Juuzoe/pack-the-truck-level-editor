import { requestExpandedMode } from '@devvit/web/client';
import { handleOf, type Daily } from '../shared/api';
import { DAY_MS, currentStreak, dailyLevel, dayOf } from '../shared/daily';
import { CLASSIC_COUNT, describeJob, jobAt } from '../shared/levels';
import { fetchDaily } from './truck/api';
import { localStreak, requestOpeningLevel, requestOpeningMenu } from './truck/storage';

function fill(id: string, text: string): void {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = text;
  node.hidden = !text;
}

// The delivery of the day comes from the classic deliveries only.
fill('delivery-count', String(CLASSIC_COUNT));

/** The player's streak, and whether today's truck is already packed. */
function showStreak(count: number, played: boolean): void {
  fill(
    'today-streak',
    played
      ? count > 1
        ? `You have packed ${count} days in a row. Come back tomorrow for a new truck.`
        : 'You have packed today’s truck. Come back tomorrow for a new one.'
      : count > 0
        ? `Pack it today to make it ${count + 1} days in a row.`
        : ''
  );
}

/** How today's board stands. Left out when there is no server, or its day has moved on. */
function showBoard(daily: Daily, level: number): void {
  if (daily.level !== level) return;
  const { players, entries, site } = daily.board;
  const top = entries[0];
  fill(
    'today-board',
    !top
      ? 'Nobody has delivered it yet today.'
      : `${players} ${players === 1 ? 'driver has' : 'drivers have'} delivered it today. The best score is ${top.points}, by ${handleOf(top.username, site)}.`
  );
  showStreak(daily.streak, daily.played);
}

/**
 * Today's truck is the delivery of the day, the one the game opens on. A card left open in
 * the feed past midnight UTC moves on to the new truck, as the game does.
 */
function showDay(today: number): void {
  const level = dailyLevel(today);
  const job = jobAt(level);
  fill('today-label', `Today’s load, delivery ${level + 1}`);
  fill('today-name', job.name);
  fill('today-details', describeJob(job));
  fill('today-board', '');
  // This browser's streak straight away, then the account's once the server answers.
  const local = localStreak();
  showStreak(currentStreak(local, today), local?.last === today);
  void fetchDaily().then((outcome) => {
    if (outcome.ok) showBoard(outcome.value, level);
  });
  window.setTimeout(() => showDay(dayOf(Date.now())), (today + 1) * DAY_MS - Date.now() + 1000);
}

showDay(dayOf(Date.now()));

// In the Reddit post the game opens as the post's full-screen view. Anywhere else the button is
// an ordinary link to the game page.
document.getElementById('start')?.addEventListener('click', (e) => {
  if (!('devvit' in globalThis)) return;
  e.preventDefault();
  requestExpandedMode(e, 'game');
});

// The levels from players open the same game with their list showing.
document.getElementById('player-levels')?.addEventListener('click', (e) => {
  requestOpeningMenu('player');
  if (!('devvit' in globalThis)) return;
  e.preventDefault();
  requestExpandedMode(e, 'game');
});

// The new levels open the same game, which then starts on the first of them.
document.getElementById('new-levels')?.addEventListener('click', (e) => {
  requestOpeningLevel(CLASSIC_COUNT);
  if (!('devvit' in globalThis)) return;
  e.preventDefault();
  requestExpandedMode(e, 'game');
});
