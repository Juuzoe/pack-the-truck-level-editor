import { handleOf } from '../../shared/api';
import { dailyLevel, dayOf } from '../../shared/daily';
import { CUSTOM_LEVEL, LEVEL_SETS, describeJob, jobAt, setOf, type LevelSet } from '../../shared/levels';
import { fetchCustom, fetchCustomList } from './api';
import { openCustomEditor } from './custom-editor';
import { playPublished } from './custom-play';
import { localBest } from './storage';

const cap = (s: string) => `${s[0]?.toUpperCase() ?? ''}${s.slice(1)}`;

/** The sets the menu lists, each on a tab of its own. The classic deliveries are the daily ones. */
const TABS: { id: LevelSet['id']; label: string; intro: string }[] = [
  {
    id: 'maksym',
    label: 'Maksym',
    intro: 'Six hard deliveries, each with a truck and a road built for its load.',
  },
  {
    id: 'new',
    label: 'New',
    intro: 'Ten longer, harder deliveries. Each asks for something new: a stop on the way, more cargo than fits, ice on a hot day or a mission of its own.',
  },
  {
    id: 'normal',
    label: 'Normal',
    intro: 'Levels built and played through by hand, each around one idea.',
  },
  {
    id: 'player',
    label: 'Players',
    intro: 'Deliveries built by other players. Build one of your own: every truck that loses something on it counts as a wreck for you.',
  },
];

/**
 * Levels: Maksym's levels, the new levels, the normal levels and the player levels on four
 * tabs. A built-in level shows its name and this browser's best; a player level shows who built
 * it and how many trucks it has wrecked. Picking one opens it. From any of them, the last button goes
 * back to today's delivery.
 */
export function openLevelsMenu(current: number, go: (level: number) => void, tab?: LevelSet['id']): void {
  document.getElementById('levels')?.remove();
  const opener = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.id = 'levels';
  dialog.className = 'levels-menu';
  dialog.setAttribute('aria-labelledby', 'levels-title');

  const header = document.createElement('header');
  const title = document.createElement('h2');
  title.id = 'levels-title';
  title.textContent = 'Levels';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'icon';
  close.setAttribute('aria-label', 'Close levels');
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>';
  header.append(title, close);

  const tabs = document.createElement('div');
  tabs.className = 'board-views';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Which levels');
  const intro = document.createElement('p');
  const list = document.createElement('ol');
  list.className = 'levels-list';

  // Closing by the button, by Escape or by picking a level ends here, and the focus goes back
  // where it was.
  const finish = () => {
    if (dialog.open) dialog.close();
    if (!dialog.isConnected) return;
    dialog.remove();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  };

  /** Counts the times the player levels were asked for, so a late answer for another tab is dropped. */
  let asked = 0;

  /**
   * The Levels from players tab: a button to build one, then the newest published levels from the
   * server, each named by what it is and signed with its author.
   */
  const showPlayerLevels = (): void => {
    const ask = ++asked;
    const build = document.createElement('li');
    const buildButton = document.createElement('button');
    buildButton.type = 'button';
    buildButton.className = 'levels-build';
    buildButton.textContent = 'Build a level';
    buildButton.onclick = () => {
      finish();
      openCustomEditor(go);
    };
    build.append(buildButton);
    const status = document.createElement('li');
    status.className = 'levels-status';
    status.textContent = 'Loading the levels from players…';
    list.replaceChildren(build, status);
    void fetchCustomList().then((outcome) => {
      if (ask !== asked || !dialog.isConnected) return;
      if (!outcome.ok) {
        status.textContent = outcome.kind === 'unavailable' ? 'Levels from players need the leaderboard server, which is not here. You can still build a level and drive it.' : outcome.message;
        return;
      }
      const { levels, site } = outcome.value;
      if (!levels.length) {
        status.textContent = 'Nobody has published a level yet. Yours can be the first.';
        return;
      }
      const rows = levels.map((level) => {
        const item = document.createElement('li');
        const pick = document.createElement('button');
        pick.type = 'button';
        const what = document.createElement('span');
        what.className = 'what';
        const name = document.createElement('b');
        name.textContent = level.title;
        const details = document.createElement('small');
        const by = handleOf(level.author, site);
        const stops = level.stops === 0 ? 'no stops' : level.stops === 1 ? 'one stop' : `${level.stops} stops`;
        details.textContent = `By ${by}. ${level.pieces} pieces, ${stops}.`;
        what.append(name, details);
        const score = document.createElement('span');
        score.className = 'best';
        score.textContent = level.plays === 0 ? 'New' : `${level.wrecks} of ${level.plays} wrecked`;
        pick.append(what, score);
        pick.classList.add('player-level');
        pick.setAttribute('aria-label', `${level.title}, a player level by ${by}. ${level.pieces} pieces, ${stops}. ${level.plays === 0 ? 'Nobody else has driven it yet.' : `It wrecked ${level.wrecks} of ${level.plays} trucks.`}`);
        pick.onclick = () => {
          pick.disabled = true;
          void fetchCustom(level.id).then((got) => {
            if (!dialog.isConnected) return;
            if (!got.ok) {
              pick.disabled = false;
              status.textContent = got.message;
              list.prepend(build, status);
              return;
            }
            playPublished(got.value.level, got.value.spec, got.value.site);
            finish();
            go(CUSTOM_LEVEL);
          });
        };
        item.append(pick);
        return item;
      });
      list.replaceChildren(build, ...rows);
    });
  };

  /** Fills the list with one tab's levels. Returns the button of the level being played, if it is there. */
  const show = (id: LevelSet['id']): HTMLButtonElement | null => {
    const tab = TABS.find((t) => t.id === id);
    if (!tab) return null;
    for (const b of tabs.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.set === id));
    intro.textContent = tab.intro;
    if (id === 'player') {
      showPlayerLevels();
      return null;
    }
    asked++;
    const set = LEVEL_SETS.find((s) => s.id === id);
    if (!set) return null;
    let playing: HTMLButtonElement | null = null;
    const rows: HTMLLIElement[] = [];
    for (let i = 0; i < set.count; i++) {
      const level = set.first + i;
      const job = jobAt(level);
      const best = localBest(level);
      const item = document.createElement('li');
      const pick = document.createElement('button');
      pick.type = 'button';
      const number = document.createElement('span');
      number.className = 'num';
      number.textContent = String(i + 1);
      const what = document.createElement('span');
      what.className = 'what';
      const name = document.createElement('b');
      name.textContent = job.name;
      const details = document.createElement('small');
      details.textContent = `${cap(describeJob(job))}.`;
      what.append(name, details);
      const score = document.createElement('span');
      score.className = 'best';
      score.textContent = best ? `Best ${best.points}` : 'New';
      pick.append(number, what, score);
      pick.setAttribute('aria-label', `${i + 1}. ${job.name}. ${cap(describeJob(job))}. ${best ? `Your best is ${best.points}.` : 'Not played yet.'}`);
      if (level === current) {
        pick.setAttribute('aria-current', 'true');
        playing = pick;
      }
      pick.onclick = () => {
        finish();
        go(level);
      };
      item.append(pick);
      rows.push(item);
    }
    list.replaceChildren(...rows);
    return playing;
  };

  for (const tab of TABS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.set = tab.id;
    b.textContent = tab.label;
    b.onclick = () => void show(tab.id);
    tabs.append(b);
  }

  const actions = document.createElement('div');
  actions.className = 'levels-actions';
  const here = setOf(current).id;
  if (here !== 'classic') {
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = 'Back to today’s delivery';
    back.onclick = () => {
      finish();
      go(dailyLevel(dayOf(Date.now())));
    };
    actions.append(back);
  }

  close.onclick = finish;
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    finish();
  });

  dialog.append(header, tabs, intro, list, ...(actions.childElementCount ? [actions] : []));
  document.body.append(dialog);
  // The menu opens on the tab of the level being played, or on the first tab from a classic one.
  // Or on the tab the caller asked for: the home screen's link to the levels from players.
  const playing = show(tab && TABS.some((t) => t.id === tab) ? tab : TABS.some((t) => t.id === here) ? here : 'maksym');
  dialog.showModal();
  (playing ?? list.querySelector('button'))?.focus();
}
