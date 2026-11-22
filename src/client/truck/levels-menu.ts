import { dailyLevel, dayOf } from '../../shared/daily';
import { LEVEL_SETS, describeJob, jobAt, setOf, type LevelSet } from '../../shared/levels';
import { localBest } from './storage';

const cap = (s: string) => `${s[0]?.toUpperCase() ?? ''}${s.slice(1)}`;

/** The sets the menu lists, each on a tab of its own. The classic deliveries are the daily ones. */
const TABS: { id: LevelSet['id']; label: string; intro: string }[] = [
  {
    id: 'new',
    label: 'New levels',
    intro: 'Ten longer, harder deliveries. Each asks for something new: a stop on the way, more cargo than fits, ice on a hot day or a mission of its own.',
  },
  {
    id: 'normal',
    label: 'Normal levels',
    intro: 'Levels built and played through by hand, each around one idea.',
  },
];

/**
 * Levels: the new levels and the normal levels on two tabs, each level with what it asks for
 * and this browser's best. Picking one opens it. From any of them, the last button goes back
 * to today's delivery.
 */
export function openLevelsMenu(current: number, go: (level: number) => void): void {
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

  /** Fills the list with one tab's levels. Returns the button of the level being played, if it is there. */
  const show = (id: LevelSet['id']): HTMLButtonElement | null => {
    const tab = TABS.find((t) => t.id === id);
    const set = LEVEL_SETS.find((s) => s.id === id);
    if (!tab || !set) return null;
    for (const b of tabs.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.set === id));
    intro.textContent = tab.intro;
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
  // The menu opens on the tab of the level being played, or on the new levels from a classic one.
  const playing = show(TABS.some((t) => t.id === here) ? here : 'new');
  dialog.showModal();
  (playing ?? list.querySelector('button'))?.focus();
}
