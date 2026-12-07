import { handleOf, type CustomSummary } from '../../shared/api';
import { LEVEL_NAME_MAX, MAX_DRAFTS, cleanLevelName, customPieces, customTitle, draftPublishable, parseCustomSpec, unnamed, type CustomDraft } from '../../shared/custom';
import { CUSTOM_LEVEL } from '../../shared/levels';
import { askAgain, deleteCustomLevel, fetchCustom, fetchCustomList, fetchMyLevels, notPublished, publishCustom, renameCustomLevel } from './api';
import { openCustomEditor } from './custom-editor';
import { playDraft, playPublished } from './custom-play';
import { canStartDraft, deleteDraft, draftOf, findDraft, listDrafts, proofOf, saveDraft, startDraft, syncDrafts } from './drafts';
import { madeUpName, setWebPlayerName } from './storage';
import { putTeamLevel, teamLevelsOn } from './team-levels';

export const TRASH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 11v5M13.5 11v5" /></svg>';
const EDIT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l1-4L16 5l3 3L9 18zM14 7l3 3" /></svg>';
const COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h10v10H9zM5 15V5h10" /></svg>';
const CLIPBOARD = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6v4H9zM9 6H6v14h12V6h-3M9 12h6M9 16h4" /></svg>';
/** Lines of text with a text cursor: the level's name. */
const RENAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8h9M3 12h7M3 16h9M17 5v14M15 5h4M15 19h4" /></svg>';
const PUBLISH = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M7 9l5-5 5 5M5 14v5h14v-5" /></svg>';

export type PlayerTab = {
  /** The Players tab, or the Drafts tab. */
  part: 'players' | 'drafts';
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
  /** The players' levels the team picked and kept for everyone, which need no server. */
  picked: () => HTMLLIElement[];
};

/** What a name form holds while the list is drawn again: what is typed and what the form says. */
type NameAsked = { typed: string; note: string };

const stopsOf = (n: number): string => (n === 0 ? 'no stops' : n === 1 ? 'one stop' : `${n} stops`);

/** When a draft was last saved: the time today, the date before. */
function savedWhen(at: number): string {
  const when = new Date(at);
  if (when.toDateString() === new Date().toDateString()) return `Saved at ${when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.`;
  return `Saved on ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.`;
}

/**
 * Two tabs of the levels menu. Drafts: a button to build a level and the player's drafts, which
 * show at once from this browser and again once the server has sent the ones from other
 * devices. A draft plays, opens in the editor, and publishes once a run finished it. Players:
 * the levels the player published, then the newest levels by other players. A published level
 * plays, and can be renamed, edited, copied into a new draft or deleted.
 */
export function showPlayerLevels(tab: PlayerTab): void {
  const { list, said, go } = tab;
  let mine: { levels: CustomSummary[]; site: 'web' | undefined } | null = null;
  let others: { levels: CustomSummary[]; site: 'web' | undefined } | null = null;
  let othersStatus = 'Loading the levels from players…';
  /** Counts the times the lists were asked for, so only the latest answer is shown. */
  let listsAsked = 0;
  /** A copy with no server has no other players, so it has no list of their levels either. */
  let noServer = false;
  let syncNote = '';
  /** The row asking whether to delete it: `draft:<id>` or `level:<id>`. */
  let confirming: string | null = null;
  let deleting: string | null = null;
  /** The draft being published. */
  let publishing: string | null = null;
  /**
   * The draft whose name is asked for before it is published, with what is typed so far and
   * what the form says. The list is drawn again when the server answers, so they are kept here.
   */
  let naming: ({ id: string } & NameAsked) | null = null;
  /** The published level whose new name is asked for, kept the same way. */
  let renaming: ({ id: string } & NameAsked) | null = null;
  /** The published level whose new name is on its way to the server. */
  let renamingNow: string | null = null;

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

  /** A level's name and what it holds, in the style of the other rows, and a line under them if given. */
  const what = (title: string, details: string, more = ''): HTMLSpanElement => {
    const span = make('span', '', 'what');
    span.append(make('b', title), make('small', details));
    if (more) span.append(make('small', more));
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
      // A copy is the player's own level, so it does not keep the other player's name.
      const draft = startDraft(unnamed(got.value.spec));
      if (!draft) say(full);
      else edit(draft.id);
    });
  };

  /** Edits a published level: its draft if there is one already, otherwise a new one tied to it. */
  const change = (level: CustomSummary, from: HTMLButtonElement) => {
    const started = draftOf(level.id);
    if (started) {
      edit(started.id);
      return;
    }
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
      const draft = startDraft(got.value.spec, level.id);
      if (!draft) say(full);
      else edit(draft.id);
    });
  };

  /**
   * Publishes a draft whose test drive proved it, or any whole draft while `PUBLISH_WITHOUT_PROOF`
   * is on, as a new level or in place of the one it changes, under the name the player typed. An
   * empty name leaves the one made from the level. A run that proved it goes with it.
   */
  const publish = async (draft: CustomDraft, name: string): Promise<void> => {
    // Read again: the draft may have changed on another device since the row was drawn.
    const latest = findDraft(draft.id);
    const proof = latest ? proofOf(latest) : null;
    const level = latest ? parseCustomSpec(latest.spec) : null;
    if (!latest || !level?.ok || !draftPublishable(latest.spec, proof !== null) || publishing) return;
    // The draft keeps the name, also if publishing fails. A test drive does not prove a name.
    const base = proof?.spec ?? level.spec;
    const spec = name ? { ...unnamed(base), name } : unnamed(base);
    saveDraft(latest.id, spec);
    const title = customTitle(spec);
    publishing = draft.id;
    say(`Publishing ${title}…`);
    render();
    const send = () => publishCustom(spec, proof?.run ?? null, latest.of);
    let outcome = await send();
    // A web player without a name gets a made-up one, as for a first score.
    for (let tries = 0; !outcome.ok && outcome.kind === 'needs-name' && tries < 3; tries++) {
      setWebPlayerName(madeUpName());
      outcome = await send();
    }
    publishing = null;
    if (outcome.ok) {
      // The draft has become the published level.
      deleteDraft(draft.id);
      void syncDrafts();
    }
    if (!tab.stillHere()) return;
    say(outcome.ok ? (latest.of ? `The changes to ${title} are published.` : `${title} is published. You and other players find it on the Players tab.`) : notPublished(title, outcome, !!latest.of));
    render(outcome.ok ? `level:${outcome.value}` : undefined);
    // With no proper answer, the lists say whether it was published.
    if (outcome.ok || outcome.kind === 'failed') loadLists();
  };

  /** Takes a draft for a test drive straight from the list. */
  const testDrive = (draft: CustomDraft) => {
    const level = parseCustomSpec(draft.spec);
    if (!level.ok) return;
    playDraft(draft.id, level.spec);
    tab.finish();
    go(CUSTOM_LEVEL);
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

  /**
   * A form in place of a row that asks for a level's name. `made` is the name the level gets when
   * the field is left empty, if it is known. Escape or Cancel go back to the row.
   */
  const nameRow = (
    key: string,
    asked: NameAsked,
    form: { made?: string; action: string; busy?: string; onName: (name: string) => void; cancel: () => void }
  ): HTMLLIElement => {
    const slug = key.replace(':', '-');
    const input = make('input');
    input.id = `level-name-${slug}`;
    input.type = 'text';
    input.maxLength = LEVEL_NAME_MAX;
    input.autocomplete = 'off';
    if (form.made) input.placeholder = form.made;
    input.value = asked.typed;
    input.dataset.at = `name:${key}`;
    input.readOnly = !!form.busy;
    input.oninput = () => {
      asked.typed = input.value;
    };
    input.onkeydown = (e) => {
      if (e.key !== 'Escape' || form.busy) return;
      e.preventDefault();
      e.stopPropagation();
      form.cancel();
    };
    const label = make('label', 'Level name');
    label.htmlFor = input.id;
    const empty = form.made ? `call the level ${form.made}` : 'name the level after its stops and road';
    const note = make('p', asked.note || `Other players see this name. Leave it empty to ${empty}.`, 'name-note');
    note.id = `level-name-note-${slug}`;
    note.setAttribute('aria-live', 'polite');
    input.setAttribute('aria-describedby', note.id);
    const go = make('button', form.busy ?? form.action, 'ready');
    go.type = 'submit';
    go.dataset.at = `send:${key}`;
    go.disabled = !!form.busy;
    const back = button(`back:${key}`, 'Cancel', form.cancel);
    back.textContent = 'Cancel';
    back.disabled = !!form.busy;
    const body = make('form');
    body.noValidate = true;
    body.onsubmit = (e) => {
      e.preventDefault();
      if (form.busy) return;
      const checked = cleanLevelName(input.value);
      if (!checked.ok) {
        asked.note = checked.error;
        note.textContent = checked.error;
        input.focus();
        return;
      }
      form.onName(checked.name);
    };
    body.append(label, input, note, go, back);
    const item = make('li', '', 'own-confirm own-name');
    item.append(body);
    return item;
  };

  /** Asks what a proven draft is called, then publishes it. */
  const namingRow = (draft: CustomDraft, asked: NameAsked): HTMLLIElement => {
    const key = `draft:${draft.id}`;
    return nameRow(key, asked, {
      made: customTitle(unnamed(draft.spec)),
      action: draft.of ? 'Publish changes' : 'Publish level',
      onName: (name) => {
        naming = null;
        void publish(draft, name);
      },
      cancel: () => {
        naming = null;
        render(`go:${key}`);
      },
    });
  };

  /**
   * Gives one of the player's published levels a new name. Its draft of changes, if it has one,
   * takes the name too, so publishing those changes later keeps it.
   */
  const rename = async (level: CustomSummary, name: string): Promise<void> => {
    const key = `level:${level.id}`;
    renamingNow = level.id;
    render(`name:${key}`);
    const outcome = await renameCustomLevel(level.id, name);
    renamingNow = null;
    if (outcome.ok) {
      renaming = null;
      const started = draftOf(level.id);
      if (started) {
        saveDraft(started.id, name ? { ...unnamed(started.spec), name } : unnamed(started.spec));
        void syncDrafts();
      }
      const titled = (l: CustomSummary) => (l.id === level.id ? { ...l, title: outcome.value } : l);
      if (mine) mine = { ...mine, levels: mine.levels.map(titled) };
      if (others) others = { ...others, levels: others.levels.map(titled) };
      if (!tab.stillHere()) return;
      say(`Your level is now called ${outcome.value}.`);
      render(key);
      return;
    }
    if (!tab.stillHere()) return;
    if (renaming?.id === level.id) renaming.note = outcome.kind === 'signed-out' ? 'Log in to Reddit to rename your level.' : outcome.message;
    render(`name:${key}`);
  };

  /** Asks for a published level's new name. */
  const renameRow = (level: CustomSummary, asked: NameAsked): HTMLLIElement => {
    const key = `level:${level.id}`;
    return nameRow(key, asked, {
      action: 'Rename level',
      ...(renamingNow === level.id ? { busy: 'Renaming…' } : {}),
      onName: (name) => void rename(level, name),
      cancel: () => {
        renaming = null;
        render(`name-edit:${key}`);
      },
    });
  };

  const draftRow = (draft: CustomDraft): HTMLLIElement => {
    const key = `draft:${draft.id}`;
    const title = customTitle(draft.spec);
    if (naming?.id === draft.id && draftPublishable(draft.spec, proofOf(draft) !== null)) return namingRow(draft, naming);
    if (confirming === key) {
      return confirmRow(key, `Delete the draft ${title}?`, 'Delete draft', 'Keep draft', () => {
        confirming = null;
        deleteDraft(draft.id);
        void syncDrafts();
        say(`The draft ${title} was deleted.`);
        render('build');
      }, `del:${key}`);
    }
    // A draft that is a whole level plays; one still missing something opens in the editor.
    const whole = parseCustomSpec(draft.spec).ok;
    const publishable = draftPublishable(draft.spec, proofOf(draft) !== null);
    const details = `${draft.of ? 'Changes to your published level. ' : ''}${customPieces(draft.spec)} pieces, ${stopsOf(draft.spec.stops.length)}. ${savedWhen(draft.updated)}`;
    const open = whole
      ? button(key, `Play ${title}, a draft. ${details}`, () => testDrive(draft), 'player-level')
      : button(key, `Edit ${title}, a draft that is not finished. ${details}`, () => edit(draft.id), 'player-level');
    open.append(what(title, details));
    if (whole) open.append(make('span', 'Play', 'best'));
    const remove = iconButton(`del:${key}`, `Delete the draft ${title}`, TRASH, () => {
      confirming = key;
      render(`no:${key}`);
    });
    const item = make('li', '', 'own-level');
    item.append(open);
    if (whole) item.append(iconButton(`edit:${key}`, `Edit ${title}`, EDIT, () => edit(draft.id)));
    // The team's tool, while it is on: only a draft that is a whole level can go in the New tab.
    if (teamLevelsOn() && whole) {
      item.append(iconButton(`pub:${key}`, `Put ${title} in the New tab on this device`, PUBLISH, () => toNewTab(draft, title)));
      item.append(iconButton(`text:${key}`, `Copy ${title} as text`, CLIPBOARD, () => void copyText(draft, title)));
    }
    item.append(remove);
    // A draft a run finished publishes from here, or any whole draft while PUBLISH_WITHOUT_PROOF is
    // on. Until then the row says what it takes.
    if (!noServer && publishable) {
      const words = draft.of ? 'Publish changes' : 'Publish';
      const askName = () => {
        naming = { id: draft.id, typed: draft.spec.name ?? '', note: '' };
        render(`name:${key}`);
      };
      const on = button(`go:${key}`, `${words}: ${title}`, askName, 'own-publish ready');
      on.textContent = publishing === draft.id ? 'Publishing…' : words;
      on.disabled = publishing !== null;
      item.append(on);
    } else if (!noServer) {
      item.append(make('p', whole ? 'Finish it with two stars and its mission complete to publish it.' : 'Finish building it in the editor to play it.', 'own-note'));
    }
    return item;
  };

  /** The team's tool: puts a draft that is a whole level in the New tab, in this browser. */
  const toNewTab = (draft: CustomDraft, title: string) => {
    const level = parseCustomSpec(draft.spec);
    if (!level.ok) return;
    say(putTeamLevel(draft.id, level.spec, title, !!draft.of).says);
  };

  /** The team's tool: copies a draft as text, so it can be added to the game for everyone (tools/add-level.mjs). */
  const copyText = async (draft: CustomDraft, title: string) => {
    const level = parseCustomSpec(draft.spec);
    if (!level.ok) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(level.spec));
      say(`${title} is copied. You can paste it now.`);
    } catch {
      say(`${title} could not be copied, because this browser does not allow it.`);
    }
  };

  const wrecked = (level: CustomSummary): string => (level.plays === 0 ? 'New' : `${level.wrecks} of ${level.plays} wrecked`);

  /**
   * How many times other players drove a level, every run and not every player, and what share
   * of those runs got three stars.
   */
  const runs = (level: CustomSummary, nobody: string): string => {
    if (level.plays === 0) return nobody;
    const times = level.plays === 1 ? 'Played once' : `Played ${level.plays.toLocaleString('en-US')} times`;
    return `${times}. ${Math.round((100 * level.threes) / level.plays)}% of runs got three stars.`;
  };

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
            // A list still on its way was read before the delete: ask again.
            loadLists();
            return;
          }
          say(outcome.ok ? '' : outcome.message);
          render(`del:${key}`);
        });
      }, `del:${key}`);
    }
    if (renaming?.id === level.id) return renameRow(level, renaming);
    const details = `${level.pieces} pieces, ${stopsOf(level.stops)}.`;
    const played = runs(level, 'Nobody else has played it yet.');
    const tally = level.plays === 0 ? '' : ` It wrecked ${level.wrecks} of ${level.plays} trucks.`;
    const open = button(key, `Play ${level.title}, your level. ${details} ${played}${tally}`, () => play(level, open), 'player-level');
    open.append(what(level.title, details, played), make('span', wrecked(level), 'best'));
    const named = iconButton(`name-edit:${key}`, `Rename ${level.title}`, RENAME, () => {
      renaming = { id: level.id, typed: level.title, note: '' };
      render(`name:${key}`);
    });
    const changed = iconButton(`edit:${key}`, `Edit ${level.title}`, EDIT, () => change(level, changed));
    const copied = iconButton(`copy:${key}`, `Edit a copy of ${level.title}`, COPY, () => copy(level, copied));
    const remove = iconButton(`del:${key}`, `Delete ${level.title}`, TRASH, () => {
      confirming = key;
      render(`no:${key}`);
    });
    const item = make('li', '', 'own-level');
    item.append(open, named, changed, copied, remove);
    return item;
  };

  const otherRow = (level: CustomSummary, site: 'web' | undefined): HTMLLIElement => {
    const by = handleOf(level.author, site);
    const details = `By ${by}. ${level.pieces} pieces, ${stopsOf(level.stops)}.`;
    const played = runs(level, 'Nobody has played it yet.');
    const tally = level.plays === 0 ? '' : ` It wrecked ${level.wrecks} of ${level.plays} trucks.`;
    const open = button(`other:${level.id}`, `${level.title}, a player level by ${by}. ${level.pieces} pieces, ${stopsOf(level.stops)}. ${played}${tally}`, () => play(level, open), 'player-level');
    open.append(what(level.title, details, played), make('span', wrecked(level), 'best'));
    const item = make('li');
    item.append(open);
    return item;
  };

  /** Rebuilds the tab. `focusAt` names the control to focus, or the one focused before is kept. */
  function render(focusAt?: string): void {
    if (!tab.stillHere()) return;
    const focused = focusAt ?? (document.activeElement instanceof HTMLElement && list.contains(document.activeElement) ? document.activeElement.dataset.at : undefined);
    const rows: HTMLLIElement[] = [];
    if (tab.part === 'drafts') {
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
      rows.push(...drafts.map(draftRow));
      if (!drafts.length) rows.push(status('You have no drafts. Build a level to start one.'));
      if (syncNote) rows.push(status(syncNote));
      list.replaceChildren(...rows);
      if (focused) (list.querySelector<HTMLElement>(`[data-at="${focused}"]`) ?? list.querySelector('button'))?.focus({ preventScroll: true });
      return;
    }
    if (mine?.levels.length) rows.push(group('Your levels'), ...mine.levels.map(mineRow));
    const picked = tab.picked();
    if (picked.length) rows.push(group('Picked levels'), ...picked);
    const yours = new Set(mine?.levels.map((l) => l.id) ?? []);
    const theirs = others?.levels.filter((l) => !yours.has(l.id)) ?? [];
    if (!noServer) rows.push(group('By other players'));
    if (noServer) {
      // Nothing to list.
    } else if (others && theirs.length) rows.push(...theirs.map((l) => otherRow(l, others?.site)));
    else rows.push(status(others ? (others.levels.length ? 'No other player has published a level yet.' : 'Nobody has published a level yet. Yours can be the first.') : othersStatus));
    list.replaceChildren(...rows);
    if (focused) (list.querySelector<HTMLElement>(`[data-at="${focused}"]`) ?? list.querySelector('button'))?.focus({ preventScroll: true });
  }

  say('');
  render();

  askAgain();
  void syncDrafts().then((outcome) => {
    if (!tab.stillHere()) return;
    syncNote = !outcome.ok && outcome.kind === 'signed-out' ? 'Log in to Reddit to keep your drafts on your account. Until then they stay in this browser.' : '';
    render();
  });
  loadLists();

  /** Reads the player's published levels and everyone's, again after one is published. */
  function loadLists(): void {
    // An answer to an earlier ask would bring back a list from before a publish or a delete.
    const ask = ++listsAsked;
    void fetchMyLevels().then((outcome) => {
      if (!tab.stillHere() || ask !== listsAsked || !outcome.ok) return;
      mine = outcome.value;
      render();
    });
    void fetchCustomList().then((outcome) => {
      if (!tab.stillHere() || ask !== listsAsked) return;
      if (outcome.ok) others = outcome.value;
      else if (outcome.kind === 'unavailable') noServer = true;
      else othersStatus = outcome.message;
      render();
    });
  }
}
