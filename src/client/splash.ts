import { requestExpandedMode } from '@devvit/web/client';
import { DAY_MS, currentStreak, dailyLevel, dayOf } from '../shared/daily';
import { LEVEL_SETS, jobAt, levelsOf } from '../shared/levels';
import { fetchDaily } from './truck/api';
import { localStreak, nextUnfinished, playedBefore, requestLevel, requestOpeningMenu, requestTutorial } from './truck/storage';

function fill(id: string, text: string): void {
  const node = document.getElementById(id);
  if (node && node.textContent !== text) node.textContent = text;
}

/**
 * The streak sticker on the docket: a flame with the days in a row, or a tick once today's
 * truck is packed. The full sentence is there for screen readers.
 */
function showStreak(count: number, played: boolean): void {
  const sticker = document.getElementById('today-streak');
  if (!sticker) return;
  sticker.hidden = !played && count < 1;
  sticker.classList.toggle('done', played);
  fill('today-streak-count', played ? '' : String(count));
  fill(
    'today-streak-words',
    played
      ? count > 1
        ? `Done for today, ${count} days in a row. New truck tomorrow.`
        : 'Done for today. New truck tomorrow.'
      : `${count} ${count === 1 ? 'day' : 'days'} in a row. Pack today’s truck to keep it going.`
  );
}

/**
 * Today's truck is the delivery of the day, the one the game opens on. A card left open in
 * the feed past midnight UTC moves on to the new truck, as the game does.
 */
function showDay(today: number): void {
  const level = dailyLevel(today);
  const date = new Date(today * DAY_MS);
  fill('today-job', jobAt(level).name);
  fill('today-day', String(date.getUTCDate()));
  fill('today-month', date.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' }));
  // This browser's streak straight away, then the account's once the server answers.
  const local = localStreak();
  showStreak(currentStreak(local, today), local?.last === today);
  void fetchDaily().then((outcome) => {
    if (outcome.ok && outcome.value.level === level) showStreak(outcome.value.streak, outcome.value.played);
  });
  window.setTimeout(() => showDay(dayOf(Date.now())), (today + 1) * DAY_MS - Date.now() + 1000);
}

showDay(dayOf(Date.now()));

/**
 * Each button asks the game for what to open, then opens it: in the Reddit post as the post's
 * full-screen view, anywhere else as an ordinary link to the game page.
 */
function opens(id: string, ask?: () => void): void {
  document.getElementById(id)?.addEventListener('click', (e) => {
    ask?.();
    if (!('devvit' in globalThis)) return;
    e.preventDefault();
    requestExpandedMode(e, 'game');
  });
}

/**
 * Play carries on where the player left off: the first delivery they have not finished, the
 * classic ones first, then the new ones. Someone new starts with Sam's tips on the first one.
 * With every one finished it opens today's truck.
 */
function nextPlay(): { level: number | null; tutorial: boolean } {
  if (!playedBefore()) return { level: 0, tutorial: true };
  const order = LEVEL_SETS.filter((set) => set.id === 'classic' || set.id === 'new').flatMap(levelsOf);
  return { level: nextUnfinished(order), tutorial: false };
}

const play = nextPlay();
const playLink = document.getElementById('play');
if (play.level !== null) {
  fill('play-next', play.tutorial ? 'Next: the tutorial' : `Next: ${jobAt(play.level).name}`);
  if (playLink instanceof HTMLAnchorElement) playLink.href = play.tutorial ? 'game.html?tutorial' : `game.html?level=${play.level}`;
} else {
  fill('play-next', 'Next: today’s truck');
}

opens('play', () => {
  if (play.tutorial) requestTutorial();
  else if (play.level !== null) requestLevel(play.level);
});
opens('start');
opens('tutorial', requestTutorial);
opens('levels', () => requestOpeningMenu('all'));
