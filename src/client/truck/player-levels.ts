import { handleOf, type CustomSummary } from '../../shared/api';
import { MAX_DRAFTS, PUBLISH_WITHOUT_PROOF, customPieces, customTitle, parseCustomSpec, type CustomDraft } from '../../shared/custom';
import { CUSTOM_LEVEL } from '../../shared/levels';
import { deleteCustomLevel, fetchCustom, fetchCustomList, fetchMyLevels, publishCustom, type Outcome } from './api';
import { openCustomEditor } from './custom-editor';
import { playPublished } from './custom-play';
import { canStartDraft, deleteDraft, listDrafts, startDraft, syncDrafts } from './drafts';
import { madeUpName, setWebPlayerName } from './storage';

const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 11v5M13.5 11v5" /></svg>';
const COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h10v10H9zM5 15V5h10" /></svg>';
const PUBLISH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M7 9l5-5 5 5M5 14v5h14v-5" /></svg>';

/** A web player without a name gets a made-up one first, as for a first score. */
async function withName<T>(send: () => Promise<Outcome<T>>): Promise<Outcome<T>> {
  let outcome = await send();
  for (let tries = 0; !outcome.ok && outcome.kind === 'needs-name' && tries < 3; tries++) {
    setWebPlayerName(madeUpName());
    outcome = await send();
  }
  return outcome;
}

export type PlayerTab = {
  list: HTMLOListElement;
  /** A line that says what an action did, read out when it changes. */
  said: HTMLElement;
  go: (level: number) => void;
  /** Closes the levels menu. */
  finish: () => void;
  /** Opens the levels menu again on this tab, where the editor returns to. */
  reopen: () => void;
  /** False once the menu closed or another tab was picked. */
  stillHere: () => boolean;
};

const stopsOf = (n: number): string => (n === 0 ? 'no stops' : n === 1 ? 'one stop' : `${n} stops`);

/** When a draft was last saved: the time today, the date before. */
function savedWhen(at: number): string {
  const when = new Date(at);
  if (when.toDateString() === new Date().toDateString()) return `Saved at ${when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.`;
  return `Saved on ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.`;
}

/**
 * The Players tab of the levels menu: a button to build a level, the player's drafts, the levels
 * they published, then the newest levels by other players. Drafts show at once from this
 * browser and again once the server has sent the ones from other devices. A draft opens in the
 * editor; a published level plays, and can be copied into a new draft or deleted.
 */
export function showPlayerLevels(tab: PlayerTab): void {
  const { list, said, go } = tab;
  let mine: { levels: CustomSummary[]; site: 'web' | undefined } | null = null;
  let others: { levels: CustomSummary[]; site: 'web' | undefined } | null = null;
  let othersStatus = 'Loading the levels from players…';
  let syncNote = '';
  /** The row asking whether to delete it: `draft:<id>` or `level:<id>`. */
  let confirming: string | null = null;
  let deleting: string | null = null;
  /** The draft being published straight from the list. */
  let publishing: string | null = null;

  const say = (text: string) => {
    said.textContent = text;
  };

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };

  const button = (at: string, label: string, onClick: () => void, className = ''): HTMLButtonElement => {
    const b = make('button', '', className);
    b.type = 'button';
    b.dataset.at = at;
    b.setAttribute('aria-label', label);
    b.onclick = onClick;
    return b;
  };

  const iconButton = (at: string, label: string, svg: string, onClick: () => void): HTMLButtonElement => {
    const b = button(at, label, onClick, 'icon');
    b.innerHTML = svg;
    b.title = label;
    return b;
  };

  /** A level's name and what it holds, in the style of the other rows. */
  const what = (title: string, details: string): HTMLSpanElement => {
    const span = make('span', '', 'what');
    span.append(make('b', title), make('small', details));
    return span;
  };

  const group = (heading: string): HTMLLIElement => {
    const item = make('li', '', 'levels-group');
    item.setAttribute('role', 'presentation');
    item.append(make('h3', heading));
    return item;
  };

  const status = (text: string): HTMLLIElement => make('li', text, 'levels-status');

  const edit = (draft: string) => {
    tab.finish();
    openCustomEditor(go, { draft, back: tab.reopen });
  };

  const full = `You have ${MAX_DRAFTS} drafts, which is the most. Delete one to start another.`;

  const build = () => {
    const draft = startDraft();
    if (!draft) {
      say(full);
      return;
    }
    edit(draft.id);
  };

  const copy = (level: CustomSummary, from: HTMLButtonElement) => {
    if (!canStartDraft()) {
      say(full);
      return;
    }
    from.disabled = true;
    void fetchCustom(level.id).then((got) => {
      if (!tab.stillHere()) return;
      from.disabled = false;
      if (!got.ok) {
        say(got.message);
        return;
      }
      const draft = startDraft(got.value.spec);
      if (!draft) say(full);
      else edit(draft.id);
    });
  };

  const play = (level: CustomSummary, from: HTMLButtonElement) => {
    from.disabled = true;
    void fetchCustom(level.id).then((got) => {
      if (!tab.stillHere()) return;
      if (!got.ok) {
        from.disabled = false;
        say(got.message);
        return;
      }
      playPublished(got.value.level, got.value.spec, got.value.site);
      tab.finish();
      go(CUSTOM_LEVEL);
    });
  };

  /** Asks before deleting: a deleted draft or level does not come back. */
  const confirmRow = (key: string, question: string, yes: string, no: string, onYes: () => void, backTo: string): HTMLLIElement => {
    const item = make('li', '', 'own-confirm');
    const busy = deleting === key;
    item.append(make('p', busy ? 'Deleting…' : question));
    const sure = button(`yes:${key}`, yes, onYes, 'danger');
    sure.textContent = yes;
    sure.disabled = busy;
    const keep = button(`no:${key}`, no, () => {
      confirming = null;
      render(backTo);
    });
    keep.textContent = no;
    keep.disabled = busy;
    item.append(sure, keep);
    return item;
  };

  const draftRow = (draft: CustomDraft): HTMLLIElement => {
    const key = `draft:${draft.id}`;
    const title = customTitle(draft.spec);
    if (confirming === key) {
      return confirmRow(key, `Delete the draft ${title}?`, 'Delete draft', 'Keep draft', () => {
        confirming = null;
        deleteDraft(draft.id);
        void syncDrafts();
        say(`The draft ${title} was deleted.`);
        render('build');
      }, `del:${key}`);
    }
    const details = `${customPieces(draft.spec)} pieces, ${stopsOf(draft.spec.stops.length)}. ${savedWhen(draft.updated)}`;
    const open = button(key, `Edit ${title}, a draft. ${details}`, () => edit(draft.id), 'player-level');
    open.append(what(title, details));
    const remove = iconButton(`del:${key}`, `Delete the draft ${title}`, TRASH, () => {
      confirming = key;
      render(`no:${key}`);
    });
    const item = make('li', '', 'own-level');
    item.append(open);
    // Only a draft that is a whole level can go out, and only while publishing needs no proof run.
    if (PUBLISH_WITHOUT_PROOF && parseCustomSpec(draft.spec).ok) {
      const send = iconButton(`pub:${key}`, `Publish ${title} for other players`, PUBLISH, () => publishDraft(draft, title));
      send.disabled = publishing !== null;
      item.append(send);
    }
    item.append(remove);
    return item;
  };

  /** Publishes a draft as it is, while that is allowed, and moves it to the player's levels. */
  const publishDraft = (draft: CustomDraft, title: string) => {
    const level = parseCustomSpec(draft.spec);
    if (!level.ok || publishing) return;
    publishing = draft.id;
    render(`pub:draft:${draft.id}`);
    say(`Publishing ${title}…`);
    void withName(() => publishCustom(level.spec, null)).then((outcome) => {
      publishing = null;
      if (!tab.stillHere()) return;
      if (!outcome.ok) {
        say(
          outcome.kind === 'unavailable'
            ? 'Publishing needs the leaderboard server, which is not here.'
            : outcome.kind === 'signed-out'
              ? 'Log in to Reddit to publish your level.'
              : outcome.kind === 'offline'
                ? `You are offline, so ${title} was not published.`
                : outcome.message
        );
        render();
        return;
      }
      deleteDraft(draft.id);
      void syncDrafts();
      say(`${title} is published. Other players will find it on this tab.`);
      render('build');
      void fetchMyLevels().then((mineNow) => {
        if (!tab.stillHere() || !mineNow.ok) return;
        mine = mineNow.value;
        render();
      });
    });
  };

  const wrecked = (level: CustomSummary): string => (level.plays === 0 ? 'New' : `${level.wrecks} of ${level.plays} wrecked`);

  const mineRow = (level: CustomSummary): HTMLLIElement => {
    const key = `level:${level.id}`;
    if (confirming === key || deleting === key) {
      return confirmRow(key, `Delete ${level.title}? Its board and its count of wrecks go with it.`, 'Delete level', 'Keep level', () => {
        deleting = key;
        render(`no:${key}`);
        void deleteCustomLevel(level.id).then((outcome) => {
          if (!tab.stillHere()) return;
          deleting = null;
          confirming = null;
          if (outcome.ok && mine) {
            const left = (l: CustomSummary) => l.id !== level.id;
            mine = { ...mine, levels: mine.levels.filter(left) };
            if (others) others = { ...others, levels: others.levels.filter(left) };
            say(`${level.title} was deleted.`);
            render('build');
            return;
          }
          say(outcome.ok ? '' : outcome.message);
          render(`del:${key}`);
        });
      }, `del:${key}`);
    }
    const details = `${level.pieces} pieces, ${stopsOf(level.stops)}.`;
    const tally = level.plays === 0 ? 'Nobody else has driven it yet.' : `It wrecked ${level.wrecks} of ${level.plays} trucks.`;
    const open = button(key, `Play ${level.title}, your level. ${details} ${tally}`, () => play(level, open), 'player-level');
    open.append(what(level.title, details), make('span', wrecked(level), 'best'));
    const copied = iconButton(`copy:${key}`, `Edit a copy of ${level.title}`, COPY, () => copy(level, copied));
    const remove = iconButton(`del:${key}`, `Delete ${level.title}`, TRASH, () => {
      confirming = key;
      render(`no:${key}`);
    });
    const item = make('li', '', 'own-level');
    item.append(open, copied, remove);
    return item;
  };

  const otherRow = (level: CustomSummary, site: 'web' | undefined): HTMLLIElement => {
    const by = handleOf(level.author, site);
    const details = `By ${by}. ${level.pieces} pieces, ${stopsOf(level.stops)}.`;
    const tally = level.plays === 0 ? 'Nobody else has driven it yet.' : `It wrecked ${level.wrecks} of ${level.plays} trucks.`;
    const open = button(`other:${level.id}`, `${level.title}, a player level by ${by}. ${level.pieces} pieces, ${stopsOf(level.stops)}. ${tally}`, () => play(level, open), 'player-level');
    open.append(what(level.title, details), make('span', wrecked(level), 'best'));
    const item = make('li');
    item.append(open);
    return item;
  };

  /** Rebuilds the tab. `focusAt` names the control to focus, or the one focused before is kept. */
  function render(focusAt?: string): void {
    if (!tab.stillHere()) return;
    const focused = focusAt ?? (document.activeElement instanceof HTMLElement && list.contains(document.activeElement) ? document.activeElement.dataset.at : undefined);
    const rows: HTMLLIElement[] = [];
    const drafts = listDrafts();
    if (drafts.length < MAX_DRAFTS) {
      const start = button('build', 'Build a level', build, 'levels-build');
      start.textContent = 'Build a level';
      const item = make('li');
      item.append(start);
      rows.push(item);
    } else {
      rows.push(status(full));
    }
    if (drafts.length) {
      rows.push(group('Your drafts'), ...drafts.map(draftRow));
      if (syncNote) rows.push(status(syncNote));
    }
    if (mine?.levels.length) rows.push(group('Your levels'), ...mine.levels.map(mineRow));
    const yours = new Set(mine?.levels.map((l) => l.id) ?? []);
    const theirs = others?.levels.filter((l) => !yours.has(l.id)) ?? [];
    rows.push(group('By other players'));
    if (others && theirs.length) rows.push(...theirs.map((l) => otherRow(l, others?.site)));
    else rows.push(status(others ? (others.levels.length ? 'No other player has published a level yet.' : 'Nobody has published a level yet. Yours can be the first.') : othersStatus));
    list.replaceChildren(...rows);
    if (focused) (list.querySelector<HTMLElement>(`[data-at="${focused}"]`) ?? list.querySelector('button'))?.focus({ preventScroll: true });
  }

  say('');
  render();

  void syncDrafts().then((outcome) => {
    if (!tab.stillHere()) return;
    syncNote = !outcome.ok && outcome.kind === 'signed-out' ? 'Log in to Reddit to keep your drafts on your account. Until then they stay in this browser.' : '';
    render();
  });
  void fetchMyLevels().then((outcome) => {
    if (!tab.stillHere() || !outcome.ok) return;
    mine = outcome.value;
    render();
  });
  void fetchCustomList().then((outcome) => {
    if (!tab.stillHere()) return;
    if (outcome.ok) others = outcome.value;
    else othersStatus = outcome.kind === 'unavailable' ? 'Levels from players need the leaderboard server, which is not here. You can still build a level and drive it.' : outcome.message;
    render();
  });
}
