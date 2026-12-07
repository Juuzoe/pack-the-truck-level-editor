/** The approved artwork is a single sheet; crop it without redrawing any of the animals. */
export type AnimalOutcome = 'arrived' | 'lost';
export type PosterCrop = { x: number; y: number; width: number; height: number };

export const POSTER_SHEET_SIZE = { width: 1024, height: 1536 } as const;
export const POSTER_ANIMALS = ['crocodile', 'sloth', 'tortoise', 'sheep'] as const;

/** Each animal's row on the sheet. The top row, from y 10, is an elephant, which the game no longer has. */
const ROWS: Readonly<Record<(typeof POSTER_ANIMALS)[number], { y: number; height: number }>> = {
  crocodile: { y: 315, height: 294 },
  sloth: { y: 618, height: 291 },
  tortoise: { y: 917, height: 293 },
  sheep: { y: 1218, height: 305 },
};

/** A successful stop unload sets lost too, to remove the body from the simulation. */
export function animalOutcome(state: { lost?: boolean; dead?: boolean; unloaded?: boolean }): AnimalOutcome {
  return state.unloaded || (!state.lost && !state.dead) ? 'arrived' : 'lost';
}

export function posterCrop(kind: string, outcome: AnimalOutcome): PosterCrop | null {
  const row = (POSTER_ANIMALS as readonly string[]).includes(kind) ? ROWS[kind as (typeof POSTER_ANIMALS)[number]] : undefined;
  return row ? { x: outcome === 'arrived' ? 207 : 537, y: row.y, width: 280, height: row.height } : null;
}

const sheet = new URL('./Animals_Ref.png', import.meta.url).href;

/** Complete printed poster, including its original lettering, tape and tear-off tabs. */
export function animalPoster(kind: string, outcome: AnimalOutcome): {
  art: string; paper: string; outcome: AnimalOutcome; completePoster: true;
} | null {
  const crop = posterCrop(kind, outcome);
  if (!crop) return null;
  const { x, y, width, height } = crop;
  const percent = (value: number) => value.toFixed(5) + '%';
  return {
    paper: outcome === 'arrived' ? '#b9ca8d' : '#f5d57b',
    outcome,
    completePoster: true,
    art: `<span class="animal-poster-crop" style="aspect-ratio:${width}/${height}"><img src="${sheet}" alt="" width="1024" height="1536" decoding="async" draggable="false" style="width:${percent(1024 / width * 100)};height:${percent(1536 / height * 100)};left:${percent(-x / width * 100)};top:${percent(-y / height * 100)}"></span>`,
  };
}
