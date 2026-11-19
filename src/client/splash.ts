import { requestExpandedMode } from '@devvit/web/client';
import { handleOf, type Daily } from '../shared/api';
import { currentStreak, dailyLevel, dayOf } from '../shared/daily';
import { JOBS, describeJob, jobAt } from '../shared/levels';
import { fetchDaily } from './truck/api';
import { localStreak } from './truck/storage';

/** Today's truck is the delivery of the day, the one the game opens on. */
const today = dayOf(Date.now());
const level = dailyLevel(today);

function fill(id: string, text: string): void {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = text;
  node.hidden = !text;
}

const job = jobAt(level);
fill('today-label', `Today’s load, delivery ${level + 1}`);
fill('today-name', job.name);
fill('today-details', describeJob(job));
fill('delivery-count', String(JOBS.length));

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

// This browser's streak straight away, then the account's once the server answers.
const local = localStreak();
showStreak(currentStreak(local, today), local?.last === today);

/** How today's board stands. Left out when there is no server, or its day has moved on. */
function showBoard(daily: Daily): void {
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

void fetchDaily().then((outcome) => {
  if (outcome.ok) showBoard(outcome.value);
});

// In the Reddit post the game opens as the post's full-screen view. Anywhere else the button is
// an ordinary link to the game page.
document.getElementById('start')?.addEventListener('click', (e) => {
  if (!('devvit' in globalThis)) return;
  e.preventDefault();
  requestExpandedMode(e, 'game');
});
