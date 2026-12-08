import { dailyLevel, dayOf } from '../../shared/daily';
import { customPieces, customTitle } from '../../shared/custom';
import { CUSTOM_LEVEL, LEVELS, describeJob, jobAt, levelsOf } from '../../shared/levels';
import { playDraft, playingTutorial } from './custom-play';
import { TRASH, showPlayerLevels } from './player-levels';
import { triesPips } from './hud';
import { localBest, triesUsed } from './storage';
import { TRIES, triesSlot } from '../../shared/tries';
import { listTeamLevels, removeTeamLevel, teamLevelsOn } from './team-levels';

const cap = (s: string) => `${s[0]?.toUpperCase() ?? ''}${s.slice(1)}`;

/** A tab of the menu: the game's levels, or making levels and the levels players made. */
export type LevelsTab = 'levels' | 'create';

const TABS: { id: LevelsTab; label: string; intro: string }[] = [
  {
    id: 'levels',
    label: 'Levels',
    intro: 'The levels of the game. One of them comes round as today’s delivery each day.',
  },
  {
    id: 'create',
    label: 'Create',
    intro: 'Build a level of your own, carry on with your drafts, and play the levels other players published.',
  },
];

/**
 * Levels on two tabs: the game's levels, and Create, with the player's drafts and levels and the
 * levels other players published (player-levels.ts). A level of the game shows its name, this
 * browser's best and its tries; a player level shows who built it and how many trucks it has
 * wrecked. Picking one opens it. Away from today's delivery, the last button goes back to it.
 */
export function openLevelsMenu(current: number, go: (level: number) => void, tab?: LevelsTab): void {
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
  // What the last action on the Create tab did, such as a deleted draft.
  const said = document.createElement('div');
  said.className = 'levels-said';
  said.setAttribute('role', 'status');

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

  /** The Create tab: building a level, the player's drafts and levels, then other players' levels. */
  const showCreate = (): void => {
    const ask = ++asked;
    showPlayerLevels({
      list,
      said,
      go,
      finish,
      // The editor comes back to the drafts.
      reopen: () => openLevelsMenu(current, go, 'create'),
      stillHere: () => ask === asked && dialog.isConnected,
    });
  };

  /**
   * The team's levels from their drafts, after the Levels tab's own (`teamLevelsOn`). Each plays
   * like a test drive of its draft, and can be taken out of the tab again.
   */
  const teamRows = (): HTMLLIElement[] =>
    listTeamLevels().map((t) => {
      const title = customTitle(t.spec);
      const count = t.spec.stops.length;
      const stops = count === 0 ? 'no stops' : count === 1 ? 'one stop' : `${count} stops`;
      const details = `From your drafts, on this device. ${customPieces(t.spec)} pieces, ${stops}.`;
      const item = document.createElement('li');
      item.className = 'own-level';
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'player-level';
      pick.dataset.at = `team:${t.draft}`;
      const what = document.createElement('span');
      what.className = 'what';
      const name = document.createElement('b');
      name.textContent = title;
      const small = document.createElement('small');
      small.textContent = details;
      what.append(name, small);
      pick.append(what);
      pick.setAttribute('aria-label', `${title}. ${details}`);
      pick.onclick = () => {
        playDraft(t.draft, t.spec);
        finish();
        go(CUSTOM_LEVEL);
      };
      const out = document.createElement('button');
      out.type = 'button';
      out.className = 'icon';
      out.innerHTML = TRASH;
      out.title = `Take ${title} out of the Levels tab`;
      out.setAttribute('aria-label', out.title);
      out.onclick = () => {
        removeTeamLevel(t.draft);
        show('levels');
        said.textContent = `${title} is out of the Levels tab.`;
        list.querySelector('button')?.focus({ preventScroll: true });
      };
      item.append(pick, out);
      return item;
    });

  /** Set by `levelRow` to the row of the level being played, so it can take the focus. */
  let playing: HTMLButtonElement | null = null;

  /** A built-in level's row: its number, name and load, and this browser's best. */
  function levelRow(level: number, i: number, before = ''): HTMLLIElement {
    const job = jobAt(level);
    const best = localBest(level);
    const item = document.createElement('li');
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.dataset.at = `level-${level}`;
    const number = document.createElement('span');
    number.className = 'num';
    number.textContent = String(i + 1);
    const what = document.createElement('span');
    what.className = 'what';
    const name = document.createElement('b');
    name.textContent = job.name;
    const details = document.createElement('small');
    details.textContent = `${before}${cap(describeJob(job))}.`;
    what.append(name, details);
    // Its tries as dots beside the best, today's delivery counting the day's own two.
    const today = dayOf(Date.now());
    const left = TRIES - triesUsed(triesSlot(level, level === dailyLevel(today) ? today : null));
    const score = document.createElement('span');
    score.className = 'best';
    const points = document.createElement('span');
    points.textContent = best ? `Best ${best.points}` : 'New';
    score.append(points, triesPips(left));
    pick.classList.toggle('no-tries', left === 0);
    pick.append(number, what, score);
    const tries = left === 0 ? 'No tries left.' : left === 1 ? 'One try left.' : `${left} tries left.`;
    pick.setAttribute('aria-label', `${i + 1}. ${job.name}. ${before}${cap(describeJob(job))}. ${best ? `Your best is ${best.points}.` : 'Not played yet.'} ${tries}`);
    if (level === current) {
      pick.setAttribute('aria-current', 'true');
      playing = pick;
    }
    pick.onclick = () => {
      finish();
      go(level);
    };
    item.append(pick);
    return item;
  }

  /** Fills the list with one tab's levels. Returns the button of the level being played, if it is there. */
  const show = (id: LevelsTab): HTMLButtonElement | null => {
    const tab = TABS.find((t) => t.id === id);
    if (!tab) return null;
    for (const b of tabs.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.set === id));
    intro.textContent = tab.intro;
    said.textContent = '';
    if (id === 'create') {
      showCreate();
      return null;
    }
    asked++;
    playing = null;
    const rows = levelsOf(LEVELS).map((level, i) => levelRow(level, i));
    if (teamLevelsOn()) rows.push(...teamRows());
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
  // A player level or a draft on a test drive is on the Create tab. The tutorial plays in the
  // player level's slot, but it belongs with the levels.
  const here: LevelsTab = current === CUSTOM_LEVEL && !playingTutorial() ? 'create' : 'levels';
  if (current !== dailyLevel(dayOf(Date.now()))) {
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

  dialog.append(header, tabs, intro, said, list, ...(actions.childElementCount ? [actions] : []));
  document.body.append(dialog);
  // The menu opens on the tab of the level being played, or on the tab the caller asked for.
  const shown = show(tab && TABS.some((t) => t.id === tab) ? tab : here);
  dialog.showModal();
  (shown ?? playing ?? list.querySelector('button'))?.focus();
}
