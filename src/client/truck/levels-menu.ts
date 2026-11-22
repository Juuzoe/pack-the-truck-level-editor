import { dailyLevel, dayOf } from '../../shared/daily';
import { LEVEL_SETS, describeJob, jobAt, setOf } from '../../shared/levels';
import { localBest } from './storage';

const cap = (s: string) => `${s[0]?.toUpperCase() ?? ''}${s.slice(1)}`;

/**
 * New levels: the ten longer, harder deliveries, each with what it asks for and this browser's
 * best. Picking one opens it. From a new level, the last button goes back to today's delivery.
 */
export function openLevelsMenu(current: number, go: (level: number) => void): void {
  document.getElementById('levels')?.remove();
  const set = LEVEL_SETS.find((s) => s.id === 'new');
  if (!set) return;
  const opener = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.id = 'levels';
  dialog.className = 'levels-menu';
  dialog.setAttribute('aria-labelledby', 'levels-title');

  const header = document.createElement('header');
  const title = document.createElement('h2');
  title.id = 'levels-title';
  title.textContent = 'New levels';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'icon';
  close.setAttribute('aria-label', 'Close new levels');
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>';
  header.append(title, close);

  const intro = document.createElement('p');
  intro.textContent =
    'Ten longer, harder deliveries. Each asks for something new: a stop on the way, more cargo than fits, ice on a hot day or a mission of its own.';

  const list = document.createElement('ol');
  list.className = 'levels-list';
  let focus: HTMLButtonElement | null = null;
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
      focus = pick;
    }
    pick.onclick = () => {
      finish();
      go(level);
    };
    item.append(pick);
    list.append(item);
  }

  const actions = document.createElement('div');
  actions.className = 'levels-actions';
  if (setOf(current).id === 'new') {
    const back = document.createElement('button');
    back.type = 'button';
    back.textContent = 'Back to today’s delivery';
    back.onclick = () => {
      finish();
      go(dailyLevel(dayOf(Date.now())));
    };
    actions.append(back);
  }

  // Closing by the button, by Escape or by picking a level ends here, and the focus goes back
  // where it was.
  const finish = () => {
    if (dialog.open) dialog.close();
    if (!dialog.isConnected) return;
    dialog.remove();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  };
  close.onclick = finish;
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    finish();
  });

  dialog.append(header, intro, list, ...(actions.childElementCount ? [actions] : []));
  document.body.append(dialog);
  dialog.showModal();
  (focus ?? list.querySelector('button'))?.focus();
}
