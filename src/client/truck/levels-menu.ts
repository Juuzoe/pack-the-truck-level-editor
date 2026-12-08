import { dailyLevel, dayOf } from '../../shared/daily';
import { customPieces, customTitle } from '../../shared/custom';
import { CUSTOM_LEVEL, LEVEL_SETS, describeJob, jobAt, levelsOf, setOf, type LevelSet } from '../../shared/levels';
import { currentCustom, playDraft, playingTutorial } from './custom-play';
import { TRASH, showPlayerLevels } from './player-levels';
import { triesPips } from './hud';
import { localBest, triesUsed } from './storage';
import { TRIES, triesSlot } from '../../shared/tries';
import { listTeamLevels, removeTeamLevel, teamLevelsOn } from './team-levels';

const cap = (s: string) => `${s[0]?.toUpperCase() ?? ''}${s.slice(1)}`;

/** A tab of the menu: a set of levels, or the player's drafts. */
export type LevelsTab = LevelSet['id'] | 'drafts';

/** The sets the menu lists, each on a tab of its own. The classic deliveries are the daily ones. */
const TABS: { id: LevelsTab; label: string; intro: string }[] = [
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
    intro: 'The levels you published, then deliveries built by other players. Every truck that loses something on your level counts as a wreck for you.',
  },
  {
    id: 'drafts',
    label: 'Drafts',
    intro: 'Levels you are building. Play one to try it, edit it, and publish it once you have finished it with two stars and its mission complete.',
  },
];

/**
 * Levels: Maksym's levels, the new levels, the normal levels and the player levels on four
 * tabs. A built-in level shows its name and this browser's best; a player level shows who built
 * it and how many trucks it has wrecked, and the player's own drafts and levels come first
 * (player-levels.ts). Picking one opens it. From any of them, the last button goes back to
 * today's delivery.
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
  // What the last action on the Players tab did, such as a deleted draft.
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

  /**
   * The Players tab, the player's levels and then the newest levels by other players, or the
   * Drafts tab, the levels the player is building.
   */
  const showPlayer = (part: 'players' | 'drafts'): void => {
    const ask = ++asked;
    showPlayerLevels({
      part,
      list,
      said,
      go,
      finish,
      // The editor comes back to the drafts.
      reopen: () => openLevelsMenu(current, go, 'drafts'),
      stillHere: () => ask === asked && dialog.isConnected,
      picked: () => {
        const set = LEVEL_SETS.find((s) => s.id === 'picked');
        return set ? levelsOf(set).map((level, i) => levelRow(level, i, `By ${jobAt(level).by ?? 'a player'}. `)) : [];
      },
    });
  };

  /**
   * The team's levels from their drafts, after the New tab's own (`teamLevelsOn`). Each plays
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
      out.title = `Take ${title} out of the New tab`;
      out.setAttribute('aria-label', out.title);
      out.onclick = () => {
        removeTeamLevel(t.draft);
        show('new');
        said.textContent = `${title} is out of the New tab.`;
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
    if (id === 'player' || id === 'drafts') {
      showPlayer(id === 'player' ? 'players' : 'drafts');
      return null;
    }
    asked++;
    const set = LEVEL_SETS.find((s) => s.id === id);
    if (!set) return null;
    playing = null;
    const rows = levelsOf(set).map((level, i) => levelRow(level, i));
    if (id === 'new' && teamLevelsOn()) rows.push(...teamRows());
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
  // A picked player level is on the Players tab, and a draft on a test drive on the Drafts tab.
  // The tutorial plays in the player level's slot, but it belongs with the deliveries.
  const here: LevelsTab =
    current === CUSTOM_LEVEL && playingTutorial() ? 'classic' : current === CUSTOM_LEVEL && currentCustom()?.draft ? 'drafts' : setOf(current).id === 'picked' ? 'player' : setOf(current).id;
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

  dialog.append(header, tabs, intro, said, list, ...(actions.childElementCount ? [actions] : []));
  document.body.append(dialog);
  // The menu opens on the tab of the level being played, or on the first tab from a classic one.
  // Or on the tab the caller asked for: the home screen's link to the levels from players.
  const shown = show(tab && TABS.some((t) => t.id === tab) ? tab : TABS.some((t) => t.id === here) ? here : 'maksym');
  dialog.showModal();
  (shown ?? playing ?? list.querySelector('button'))?.focus();
}
