/**
 * Facts for the result card, one of which shows after a delivery beside the lines about the
 * run: a fact about each kind of animal aboard, and a few about packing for any load. Each is
 * a well-known one; keep new ones to what a nature or history book would say.
 */
const ANIMAL_FACTS: Readonly<Record<string, string>> = {
  rabbit: 'A rabbit’s front teeth never stop growing.',
  penguin: 'Emperor penguins can dive deeper than 500 metres.',
  tortoise: 'A tortoise’s shell is part of its skeleton, joined to its spine and ribs.',
  sheep: 'Sheep can remember the faces of at least 50 other sheep for years.',
  crocodile: 'A crocodile can go months between meals.',
  elephant: 'An elephant’s trunk has no bones, but tens of thousands of muscles.',
  giraffe: 'A giraffe’s neck has seven bones, the same number as a person’s.',
  sloth: 'Sloths move so slowly that algae grows in their fur.',
  duck: 'Ducklings follow the first moving thing they see after they hatch.',
  gorilla: 'Gorillas build a fresh nest to sleep in almost every night.',
  goose: 'Geese fly in a V, so each bird gets a lift from the one ahead.',
  cat: 'Cats sleep for about two thirds of the day.',
};

const PACKING_FACTS: readonly string[] = [
  'Bubble wrap was invented in 1957, as a textured wallpaper.',
  'Corrugated cardboard was patented in 1856, to line tall hats.',
  'The first cardboard boxes were sold in England in 1817.',
];

/** The facts that fit a load with these animal shapes aboard. */
export function factsFor(animalShapes: readonly string[]): string[] {
  const animals = [...new Set(animalShapes)].flatMap((shape) => (ANIMAL_FACTS[shape] ? [ANIMAL_FACTS[shape]] : []));
  return [...animals, ...PACKING_FACTS];
}
