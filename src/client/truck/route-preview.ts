import { JOBS, describeJob, type Job } from '../../shared/levels';
import { OBSTACLES } from '../../shared/obstacles';
import { coachActive } from './coach';
import { hintText } from './hud';
import { ROUTE, type Road } from './road';

/** The same road profile used by the simulation, fitted in a complete start-to-depot view. */
export function openRoutePreview(job: Job, road: Road, f: number): () => void {
  const dialog = document.createElement('dialog');
  dialog.className = 'route-preview';
  dialog.setAttribute('aria-labelledby', 'route-title');
  const title = document.createElement('h2'); title.id = 'route-title'; title.textContent = job.name;
  // What the truck carries, under its name: "6 pieces and a sheep, 5.6 m bed".
  const load = describeJob(job);
  const sub = document.createElement('p'); sub.className = 'route-sub'; sub.textContent = `${load[0]?.toUpperCase() ?? ''}${load.slice(1)}.`;
  const opener = document.activeElement;
  const description = document.createElement('p'); description.textContent = road.profile.description;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 960 290'); svg.setAttribute('role', 'img');
  // The description is the paragraph above, so the map's name doesn't repeat it.
  const stops = job.stops ?? [];
  const onTheWay = [job.light ? 'a traffic light' : '', ...stops.map((s) => `a stop at ${s.name}`)].filter(Boolean);
  svg.setAttribute('aria-label', `Map of ${road.profile.name}, from the start to the delivery depot${onTheWay.map((s, i, all) => `${i === 0 ? ', with ' : i === all.length - 1 ? ' and ' : ', '}${s}`).join('')}${onTheWay.length ? ' on the way' : ''}.`);
  const narrow = window.innerWidth < 600;
  // The map says it on its own, so the road's description is left to screen readers.
  description.className = 'visually-hidden';
  // A longer road is drawn in the same space, so its hills come out a little steeper.
  const L = road.profile.length ?? ROUTE;
  const x = (at: number) => narrow ? at < L / 2 ? 40 + at / (L / 2) * 400 : 440 - (at - L / 2) / (L / 2) * 400 : 65 + at / L * 800;
  const y = (at: number) => (narrow ? at < L / 2 ? 120 : 285 : 193) + road.roadY(at * f) / f * (narrow ? 0.45 : 0.65);
  const points = Array.from({ length: 241 }, (_, i) => { const at = i / 240 * L; return `${x(at)},${y(at)}`; }).join(' ');
  svg.innerHTML = `<rect width="960" height="290" fill="#b9e6f5"/>
    <circle cx="520" cy="58" r="24" fill="#ffe08a" stroke="#211d37" stroke-width="2.5"/>
    <g fill="#ffffff"><ellipse cx="300" cy="62" rx="44" ry="14"/><ellipse cx="326" cy="52" rx="26" ry="14"/><ellipse cx="700" cy="44" rx="38" ry="12"/><ellipse cx="722" cy="36" rx="22" ry="12"/></g>
    <path d="M0 225 Q160 150 330 210 Q520 140 720 205 Q850 160 960 190 V290 H0Z" fill="#a9d4a6"/>
    <path d="M0 245 Q200 125 380 238 Q620 120 960 232 V290 H0Z" fill="#8cbe92"/>
    <polyline points="${points}" fill="none" stroke="#fff2cf" stroke-width="16" stroke-linecap="round"/>
    <polyline points="${points}" fill="none" stroke="#5b5b71" stroke-width="10" stroke-linecap="round"/>
    <rect x="42" y="156" width="31" height="23" rx="4" fill="#f2785c" stroke="#211d37" stroke-width="3"/>
    <circle cx="48" cy="183" r="6" fill="#211d37"/><circle cx="70" cy="183" r="6" fill="#211d37"/>
    <text x="65" y="239" text-anchor="middle" font-size="18" fill="#211d37">Start</text>
    <path d="M819 119 L869 88 L922 119Z" fill="#e3755c" stroke="#211d37" stroke-width="3"/>
    <rect x="827" y="120" width="89" height="70" rx="3" fill="#fff0c6" stroke="#211d37" stroke-width="3"/>
    <rect x="846" y="142" width="49" height="48" fill="#626275"/><rect x="836" y="119" width="73" height="18" fill="#f4bf45"/>
    <text x="871" y="132" text-anchor="middle" font-size="12" fill="#211d37">DEPOT</text>
    <text x="870" y="239" text-anchor="middle" font-size="18" fill="#211d37">Finish</text>`;
  if (narrow) {
    svg.setAttribute('viewBox', '0 0 480 390');
    const line = (row: number) => Array.from({ length: 121 }, (_, i) => { const at = (row + i / 120) * L / 2; return `${x(at)},${(row ? 285 : 120) + road.roadY(at * f) / f * 0.45}`; }).join(' ');
    svg.innerHTML = `<rect width="480" height="390" fill="#b9e6f5"/><circle cx="250" cy="40" r="18" fill="#ffe08a" stroke="#211d37" stroke-width="2.5"/><g fill="#ffffff"><ellipse cx="150" cy="44" rx="34" ry="11"/><ellipse cx="168" cy="36" rx="20" ry="11"/></g><path d="M0 145 Q130 60 270 145 Q400 95 480 150 V390 H0Z" fill="#9ac99c"/><polyline points="${line(0)}" fill="none" stroke="#fff2cf" stroke-width="14"/><polyline points="${line(0)}" fill="none" stroke="#5b5b71" stroke-width="8"/><polyline points="${line(1)}" fill="none" stroke="#fff2cf" stroke-width="14"/><polyline points="${line(1)}" fill="none" stroke="#5b5b71" stroke-width="8"/><path d="M440 135 V236 M430 225 L440 238 L450 225" fill="none" stroke="#5b5b71" stroke-width="4"/><rect x="20" y="86" width="30" height="25" rx="4" fill="#f2785c" stroke="#211d37" stroke-width="3"/><circle cx="25" cy="115" r="5" fill="#211d37"/><circle cx="46" cy="115" r="5" fill="#211d37"/><text x="36" y="160" text-anchor="middle" font-size="21" fill="#211d37">Start</text><path d="M5 228 L43 202 L83 228Z" fill="#e3755c" stroke="#211d37" stroke-width="3"/><rect x="11" y="229" width="66" height="57" fill="#fff0c6" stroke="#211d37" stroke-width="3"/><rect x="27" y="249" width="34" height="37" fill="#626275"/><text x="44" y="242" text-anchor="middle" font-size="11" fill="#211d37">DEPOT</text><text x="44" y="325" text-anchor="middle" font-size="21" fill="#211d37">Finish</text>`;
  }
  // Labels never overlap: a sign that would cover another, or the traffic light, is raised above it.
  type Box = { x0: number; x1: number; y0: number; y1: number };
  const taken: Box[] = [];
  const covers = (b: Box) => taken.some((t) => b.x0 < t.x1 && b.x1 > t.x0 && b.y0 < t.y1 && b.y1 > t.y0);
  if (job.light) {
    const mark = document.createElementNS(svg.namespaceURI, 'g');
    const offset = narrow ? 138 : 0;
    const lx = x(1600);
    // On the phone the light sits by the arrow at the right edge, so its label runs to the left.
    const label = narrow
      ? `<text x="${lx + 12}" y="40" text-anchor="end" font-size="16" fill="#211d37">Traffic light</text>`
      : `<text x="${lx}" y="40" text-anchor="middle" font-size="16" fill="#211d37">Traffic light</text>`;
    mark.innerHTML = `<g transform="translate(0 ${offset})"> <rect x="${lx - 8}" y="52" width="17" height="46" rx="4" fill="#282238"/><circle cx="${lx}" cy="62" r="5" fill="#f16b62"/><circle cx="${lx}" cy="76" r="5" fill="#ffd051"/><circle cx="${lx}" cy="90" r="5" fill="#84d977"/>${label}</g>`;
    svg.append(mark);
    taken.push({ x0: lx - 10, x1: lx + 11, y0: 50 + offset, y1: 100 + offset });
    taken.push(narrow ? { x0: lx - 86, x1: lx + 14, y0: 24 + offset, y1: 46 + offset } : { x0: lx - 50, x1: lx + 50, y0: 24, y1: 46 });
  }
  // Each stop on the way: a flag on the road in the stop's colour, named under it, and
  // numbered when there are several.
  const FLAGS = ['#8ebbd2', '#ffb08a', '#a7d9bc', '#d9c2ee'];
  stops.forEach((stop, i) => {
    const sx = x(stop.at), sy = y(stop.at);
    const name = stop.name.replace(/^the /, '');
    const label = `${stops.length > 1 ? `${i + 1}. ` : ''}${name[0]?.toUpperCase() ?? ''}${name.slice(1)}`;
    const mark = document.createElementNS(svg.namespaceURI, 'g');
    mark.innerHTML = `<line x1="${sx}" y1="${sy}" x2="${sx}" y2="${sy - 34}" stroke="#211d37" stroke-width="3"/><path d="M${sx} ${sy - 34} h22 l-6 7 6 7 h-22z" fill="${FLAGS[i % FLAGS.length] ?? '#8ebbd2'}" stroke="#211d37" stroke-width="2"/><text x="${sx}" y="${sy + 30}" text-anchor="middle" font-size="${narrow ? 18 : 15}" fill="#211d37">${label}</text>`;
    svg.append(mark);
    taken.push({ x0: sx - 4, x1: sx + 26, y0: sy - 38, y1: sy });
  });
  // The phone view is drawn at about two thirds of its size: larger signs keep their words readable.
  const k = narrow ? 1.25 : 1;
  const h = 27 * k;
  /** A sign on a post above the road at `at`, raised above any it would cover. */
  const sign = (label: string, at: number, fill: string) => {
    const group = document.createElementNS(svg.namespaceURI, 'g');
    const sx = x(at), sy = y(at);
    const w = Math.max(64, label.length * 9 + 18) * k;
    let top = sy - 76 * k;
    const box = () => ({ x0: sx - w / 2 - 3, x1: sx + w / 2 + 3, y0: top - 3, y1: top + h + 3 });
    while (covers(box()) && top > h) top -= h + 6;
    // A sign raised past the top of the map would be cut off: it stays just inside it.
    top = Math.max(4, top);
    taken.push(box());
    group.innerHTML = `<line x1="${sx}" y1="${sy - 4}" x2="${sx}" y2="${top + h}" stroke="#49425b" stroke-width="3"/><rect x="${sx - w / 2}" y="${top}" width="${w}" height="${h}" rx="5" fill="${fill}" stroke="#211d37" stroke-width="2"/><text x="${sx}" y="${top + 19 * k}" text-anchor="middle" font-size="${16 * k}" fill="#211d37">${label}</text>`;
    svg.append(group);
  };
  for (const s of road.signs) {
    const label = s.label === 'HILL' ? 'Hill' : s.label === 'DIP' ? 'Dip' : s.label === 'BUMPS' ? 'Bumps' : 'Slow';
    sign(label, s.at, label !== 'Slow' ? '#ffd051' : '#ff9675');
  }
  // What lies on a player's road (mud, ice, a low branch), in coral, where it is.
  for (const [kind, at] of road.profile.obstacles ?? []) sign(OBSTACLES[kind].label, at + OBSTACLES[kind].length / 2, '#ff9675');
  // The first delivery, and any delivery a new player opens on, says what the game is about:
  // a player who came in from the feed card has not seen the pitch on the home screen.
  const goal = document.createElement('p');
  goal.className = 'route-goal';
  goal.textContent = 'Pack the load, then drive it to the depot. Whatever arrives scores.';
  // The one thing to know is on the card: the mission, if there is one. The rest folds away.
  const missionGoal = job.mission?.goal ?? '';
  const tipsText = hintText();
  const headline = document.createElement('p');
  headline.className = 'route-mission';
  headline.textContent = missionGoal;
  const tips = document.createElement('p');
  tips.className = 'route-tips';
  tips.textContent = missionGoal && tipsText.startsWith(missionGoal) ? tipsText.slice(missionGoal.length).trim() : tipsText;
  const note = document.createElement('p');
  const extra = job.glue
    ? 'Glue is optional and scores no points. Pick it in the cargo list, then tap a piece or the truck floor to make it grip. With the keyboard, select a piece, press G, then Enter.'
    : '';
  // The tips already name the mission and the traffic light; without them the note does.
  const light = !tipsText && job.light ? 'The traffic light makes the truck brake hard and pull away fast. ' : '';
  const mission = !tipsText && job.mission ? `${job.mission.goal} ` : '';
  note.textContent = (mission + light + extra).trim();
  // The button and Escape both end here, not on the close event, which can come late. Focus goes
  // back where it was, or to the truck.
  const close = () => {
    if (dialog.open) dialog.close();
    if (!dialog.isConnected) return;
    dialog.remove();
    const back = opener instanceof HTMLElement && opener !== document.body && opener.isConnected && opener.offsetParent !== null
      ? opener
      : document.querySelector<HTMLElement>('#game-container canvas');
    back?.focus({ preventScroll: true });
  };
  const button = document.createElement('button'); button.type = 'button'; button.className = 'primary'; button.textContent = 'Pack the truck'; button.onclick = close;
  // The card opens on its button, not on the tips.
  button.autofocus = true;
  // The button stays pinned to the bottom of a card that is taller than a short phone.
  const actions = document.createElement('div'); actions.className = 'route-actions'; actions.append(button);
  dialog.addEventListener('cancel', close);
  const more = document.createElement('details');
  more.className = 'route-more';
  const summary = document.createElement('summary');
  summary.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" /></svg><span>Tips for this truck</span>';
  more.append(summary, ...(tips.textContent ? [tips] : []), ...(note.textContent ? [note] : []));
  const hasTips = !!tips.textContent || !!note.textContent;
  dialog.append(title, sub, ...(job === JOBS[0] || coachActive() ? [goal] : []), description, svg, ...(missionGoal ? [headline] : []), ...(hasTips ? [more] : []), actions);
  document.body.append(dialog); dialog.showModal();
  // Opening focuses the button, which can scroll a tall card to its end: start at the title.
  dialog.scrollTop = 0;
  return close;
}
