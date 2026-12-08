import type { CustomRoute } from './custom.ts';
import type { Job } from './levels.ts';

/**
 * The game's levels: built in the level editor and kept for everyone, on the Levels tab and in
 * the rotation of the delivery of the day, in this order. Each is the delivery and the road
 * exactly as the editor made them, so a later change to the editor can't alter one.
 * `node tools/add-level.mjs` writes this file.
 *
 * Only ever add at the end. A level's place here is part of its number, which scores, replays
 * and the team balance are kept under. These numbers follow the hand-written levels', so a
 * hand-written level added after this list has levels in it would move them.
 */
export type HouseLevel = { job: Job; route: CustomRoute };

export const HOUSE_LEVELS: readonly HouseLevel[] = [
  {
    job: {"name":"Shelly's first ride","w":260,"h":150,"faster":4,"slower":3,"scene":"town","animals":[{"shape":"tortoise","label":"Tortoise","scale":0.38,"mass":0.12,"count":1}],"cargo":[{"id":"carton","shape":"box","name":"Small cartons","single":"small carton","limit":2,"scale":0.5,"mass":0.05},{"id":"suitcase","shape":"suitcase","name":"Suitcases","single":"suitcase","limit":1,"scale":0.6,"mass":0.16},{"id":"plant","shape":"plant","name":"Potted plant","single":"potted plant","limit":1,"scale":0.65,"mass":0.08},{"id":"books","shape":"box","name":"Boxes of books","single":"box of books","limit":1,"scale":0.7,"mass":0.2}],"fromDraft":true},
    route: {"name":"Shelly's first ride road","description":"A flat stretch, a few bumps, a hill and a flat stretch. There are 2 obstacles on the way.","hills":[[1640,2340,60,0.45]],"ripples":[[980,1580,16,4]],"slow":[],"length":3100,"parts":[[520,920],[980,1580],[1640,2340],[2400,2800]],"obstacles":[["speedbump",730],["pothole",2530]]},
  },
  {
    job: {"name":"Garden clearout","w":300,"h":160,"faster":4,"slower":3,"scene":"meadow","balance":{"fallenbranch":{"weight":2.25,"strength":2.25}},"cargo":[{"id":"wardrobe","shape":"wardrobe","name":"Wardrobe","single":"wardrobe","limit":2,"scale":0.75,"mass":0.32},{"id":"bust","shape":"statue","name":"Marble bust","single":"marble bust","limit":1,"scale":0.46,"mass":60},{"id":"fallenbranch","shape":"fallenbranch","name":"Fallen branches","single":"fallen branch","limit":2,"scale":0.85,"mass":0.08}],"fromDraft":true},
    route: {"name":"Garden clearout road","description":"A few bumps, a hill and a valley.","hills":[[1180,1880,60,0.45],[1940,2640,-60,0.5]],"ripples":[[520,1120,16,4]],"slow":[],"length":2940,"parts":[[520,1120],[1180,1880],[1940,2640]],"obstacles":[]},
  },
  {
    job: {"name":"Wool and glass","w":280,"h":160,"faster":4,"slower":4,"scene":"seaside","animals":[{"shape":"sheep","label":"Sheep","scale":0.55,"mass":0.7,"count":1}],"cargo":[{"id":"glass","shape":"glass","name":"Glass panel","single":"glass panel","limit":1,"scale":0.8,"mass":0.09},{"id":"books","shape":"box","name":"Boxes of books","single":"box of books","limit":2,"scale":0.7,"mass":0.2},{"id":"carton","shape":"box","name":"Small cartons","single":"small carton","limit":1,"scale":0.5,"mass":0.05},{"id":"barrel","shape":"barrel","name":"Barrels","single":"barrel","limit":1,"scale":0.65,"mass":0.18}],"fromDraft":true},
    route: {"name":"Wool and glass road","description":"A hill, a few bumps, a valley and a flat stretch. There is 1 obstacle on the way.","hills":[[520,1220,60,0.45],[1940,2640,-60,0.5]],"ripples":[[1280,1880,16,4]],"slow":[],"length":3400,"parts":[[520,1220],[1280,1880],[1940,2640],[2700,3100]],"obstacles":[["kerb",1360]]},
  },
  {
    job: {"name":"Picnic run","w":300,"h":160,"faster":5,"slower":4,"scene":"meadow","cargo":[{"id":"basket","shape":"basket","name":"Open baskets","single":"open basket","limit":2,"scale":0.7,"mass":0.03},{"id":"rug","shape":"rug","name":"Rolled rugs","single":"rolled rug","limit":3,"scale":0.8,"mass":0.07},{"id":"bicycle","shape":"bicycle","name":"Bicycles","single":"bicycle","limit":2,"scale":0.8,"mass":0.12}],"fromDraft":true},
    route: {"name":"Picnic run road","description":"A few bumps, a hill, a valley, a flat stretch and a flat stretch. There is 1 obstacle on the way.","hills":[[1180,1880,60,0.45],[1940,2640,-60,0.5]],"ripples":[[520,1120,16,4]],"slow":[],"length":3860,"parts":[[520,1120],[1180,1880],[1940,2640],[2700,3100],[3160,3560]],"obstacles":[["ramp",2769]]},
  },
  {
    job: {"name":"Snap's scrapyard","w":340,"h":160,"faster":4,"slower":3,"scene":"canyon","animals":[{"shape":"crocodile","label":"Crocodile","scale":0.85,"mass":3,"count":1}],"cargo":[{"id":"barrel","shape":"barrel","name":"Barrels","single":"barrel","limit":2,"scale":0.65,"mass":0.18},{"id":"wrench","shape":"wrench","name":"Large wrenches","single":"large wrench","limit":1,"scale":0.75,"mass":0.24},{"id":"medium","shape":"box","name":"Medium cartons","single":"medium carton","limit":1,"scale":0.72,"mass":0.12},{"id":"longcrate","shape":"longcrate","name":"Long crates","single":"long crate","limit":1,"scale":0.75,"mass":0.14}],"fromDraft":true},
    route: {"name":"Snap's scrapyard road","description":"A washboard road, a hill and a few bumps. There is 1 obstacle on the way.","hills":[[1480,2180,60,0.45]],"ripples":[[520,1420,24,5],[2240,2840,16,4]],"slow":[],"length":3140,"parts":[[520,1420],[1480,2180],[2240,2840]],"obstacles":[["rock",840]]},
  },
  {
    job: {"name":"Bombs on ice","w":220,"h":160,"faster":4,"slower":4,"scene":"dusk","cargo":[{"id":"bomb","shape":"bomb","name":"Impact bomb","single":"impact bomb","limit":2,"scale":0.42,"mass":0.3,"special":true},{"id":"ice","shape":"ice","name":"Ice cubes","single":"ice cube","limit":1,"scale":0.7,"mass":0.18},{"id":"crescent","shape":"crescent","name":"Crescent ornaments","single":"crescent ornament","limit":2,"scale":0.85,"mass":0.15}],"fromDraft":true},
    route: {"name":"Bombs on ice road","description":"A few bumps, a hill, a valley and a flat stretch. There are 9 obstacles on the way.","hills":[[1180,1880,60,0.45],[1940,2640,-60,0.5]],"ripples":[[520,1120,16,4]],"slow":[],"length":3400,"parts":[[520,1120],[1180,1880],[1940,2640],[2700,3100]],"obstacles":[["ice",1940],["ice",2314],["mud",520],["mud",756],["mud",920],["ice",696],["ice",1435],["ice",1652],["ice",1940]]},
  },
  {
    job: {"name":"Mo's mountain pass","w":300,"h":160,"faster":4,"slower":4,"scene":"mountains","animals":[{"shape":"sloth","label":"Sloth","scale":0.5,"mass":0.4,"count":1}],"cargo":[{"id":"carton","shape":"box","name":"Small cartons","single":"small carton","limit":2,"scale":0.5,"mass":0.05},{"id":"suitcase","shape":"suitcase","name":"Suitcases","single":"suitcase","limit":1,"scale":0.6,"mass":0.16},{"id":"plant","shape":"plant","name":"Potted plant","single":"potted plant","limit":1,"scale":0.65,"mass":0.08},{"id":"rug","shape":"rug","name":"Rolled rugs","single":"rolled rug","limit":1,"scale":0.8,"mass":0.07}],"fromDraft":true},
    route: {"name":"Mo's mountain pass road","description":"A mountain, a valley and a washboard road. There are 2 obstacles on the way.","hills":[[520,1520,120,0.45],[1580,2280,-60,0.5]],"ripples":[[2340,3240,24,5]],"slow":[],"length":3540,"parts":[[520,1520],[1580,2280],[2340,3240]],"obstacles":[["ice",1090],["branch",1890]]},
  },
  {
    job: {"name":"Hot sand duo","w":300,"h":160,"faster":5,"slower":4,"scene":"pyramids","animals":[{"shape":"tortoise","label":"Tortoise","scale":0.38,"mass":0.12,"count":1},{"shape":"sheep","label":"Sheep","scale":0.55,"mass":0.7,"count":1}],"cargo":[{"id":"ice","shape":"ice","name":"Ice cubes","single":"ice cube","limit":1,"scale":0.7,"mass":0.18},{"id":"oil","shape":"oil","name":"Oil bottle","single":"oil bottle","limit":1,"scale":0.6,"mass":0.06},{"id":"trafficcone","shape":"trafficcone","name":"Traffic cones","single":"traffic cone","limit":2,"scale":0.65,"mass":0.1},{"id":"medium","shape":"box","name":"Medium cartons","single":"medium carton","limit":1,"scale":0.72,"mass":0.12}],"fromDraft":true},
    route: {"name":"Hot sand duo road","description":"A few bumps, a hill, a washboard road and a valley. There are 2 obstacles on the way.","hills":[[1180,1880,60,0.45],[2900,3600,-60,0.5]],"ripples":[[520,1120,16,4],[1940,2840,24,5]],"slow":[],"length":3900,"parts":[[520,1120],[1180,1880],[1940,2840],[2900,3600]],"obstacles":[["mud",1330],["cattle",3180]]},
  },
  {
    job: {"name":"Night zoo convoy","w":440,"h":160,"faster":5,"slower":5,"scene":"dusk","animals":[{"shape":"crocodile","label":"Crocodile","scale":0.85,"mass":3,"count":1},{"shape":"sloth","label":"Sloth","scale":0.5,"mass":0.4,"count":1},{"shape":"sheep","label":"Sheep","scale":0.55,"mass":0.7,"count":1},{"shape":"tortoise","label":"Tortoise","scale":0.38,"mass":0.12,"count":1}],"cargo":[{"id":"carton","shape":"box","name":"Small cartons","single":"small carton","limit":2,"scale":0.5,"mass":0.05},{"id":"rug","shape":"rug","name":"Rolled rugs","single":"rolled rug","limit":1,"scale":0.8,"mass":0.07},{"id":"barrel","shape":"barrel","name":"Barrels","single":"barrel","limit":1,"scale":0.65,"mass":0.18}],"fromDraft":true},
    route: {"name":"Night zoo convoy road","description":"A hill, a few bumps, a mountain, a valley and a flat stretch. There are 2 obstacles on the way.","hills":[[520,1220,60,0.45],[1940,2940,120,0.45],[3000,3700,-60,0.5]],"ripples":[[1280,1880,16,4]],"slow":[],"length":4460,"parts":[[520,1220],[1280,1880],[1940,2940],[3000,3700],[3760,4160]],"obstacles":[["speedbump",1550],["lowbridge",3915]]},
  },
  {
    job: {"name":"Moving in","w":300,"h":160,"faster":5,"slower":4,"scene":"meadow","cargo":[{"id":"bench","shape":"bench","name":"Benches","single":"bench","limit":2,"scale":0.65,"mass":0.12},{"id":"armchair","shape":"armchair","name":"Armchair","single":"armchair","limit":2,"scale":0.65,"mass":0.18},{"id":"wardrobe","shape":"wardrobe","name":"Wardrobe","single":"wardrobe","limit":1,"scale":0.75,"mass":0.32},{"id":"parcel","shape":"box","name":"Parcels","single":"parcel","limit":2,"scale":0.42,"mass":0.04}],"fromDraft":true},
    route: {"name":"Moving in road","description":"A few bumps, a hill, a valley and a mountain. There are 2 obstacles on the way.","hills":[[1180,1880,60,0.45],[1940,2640,-60,0.5],[2700,3700,120,0.45]],"ripples":[[520,1120,16,4]],"slow":[],"length":4000,"parts":[[520,1120],[1180,1880],[1940,2640],[2700,3700]],"obstacles":[["mud",2412],["mud",1680]]},
  },
  {
    job: {"name":"Rattle road","w":300,"h":160,"faster":5,"slower":4,"scene":"meadow","animals":[{"shape":"sloth","label":"Sloth","scale":0.5,"mass":0.4,"count":1}],"cargo":[{"id":"ladder","shape":"ladder","name":"Ladders","single":"ladder","limit":2,"scale":0.9,"mass":0.08},{"id":"lamp","shape":"lamp","name":"Floor lamp","single":"floor lamp","limit":2,"scale":0.7,"mass":0.04},{"id":"coatrack","shape":"coatrack","name":"Coat racks","single":"coat rack","limit":1,"scale":0.8,"mass":0.12},{"id":"scrappanel","shape":"scrappanel","name":"Scrap metal panels","single":"scrap metal panel","limit":1,"scale":0.8,"mass":0.5}],"fromDraft":true},
    route: {"name":"Rattle road road","description":"A few bumps, a few bumps, a few bumps, a few bumps and a flat stretch.","hills":[],"ripples":[[520,1120,16,4],[1180,1780,16,4],[1840,2440,16,4],[2500,3100,16,4]],"slow":[],"length":3860,"parts":[[520,1120],[1180,1780],[1840,2440],[2500,3100],[3160,3560]],"obstacles":[]},
  },
];
