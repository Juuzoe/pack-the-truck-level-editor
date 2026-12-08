// Adds a level made in the level editor to the end of the game's levels, on the Levels tab and
// in the rotation of the delivery of the day.
//
//   node tools/add-level.mjs level.json ["Its name"]
//
// level.json is what the Copy button beside a draft copies. The level is written to the end of
// src/shared/house-levels.ts exactly as the editor builds it.
import { readFileSync, writeFileSync } from 'node:fs';
import { customLevel, customTitle, parseCustomSpec } from '../src/shared/custom.ts';
import { HOUSE_LEVELS } from '../src/shared/house-levels.ts';
import { ORIGINAL_JOBS } from '../src/shared/levels.ts';

const FILE = new URL('../src/shared/house-levels.ts', import.meta.url);
const START = 'export const HOUSE_LEVELS: readonly HouseLevel[] = [';

const [path, given] = process.argv.slice(2);
if (!path) throw new Error('Usage: node tools/add-level.mjs level.json ["Its name"]');
const parsed = parseCustomSpec(JSON.parse(readFileSync(path, 'utf8')));
if (!parsed.ok) throw new Error(`That level can't be added. ${parsed.error}`);

const name = given?.trim() || customTitle(parsed.spec);
if (ORIGINAL_JOBS.some((job) => job.name.toLowerCase() === name.toLowerCase())) throw new Error(`There is already a level called ${name}. Give this one another name.`);

const { job, route } = customLevel(parsed.spec, name);
const levels = [...HOUSE_LEVELS, { job: { ...job, fromDraft: true }, route }];

const source = readFileSync(FILE, 'utf8').replaceAll('\r\n', '\n');
const at = source.indexOf(START);
if (at < 0) throw new Error('house-levels.ts is not in the shape this tool writes.');
const row = (level) => `  {\n    job: ${JSON.stringify(level.job)},\n    route: ${JSON.stringify(level.route)},\n  },\n`;
writeFileSync(FILE, `${source.slice(0, at)}${START}\n${levels.map(row).join('')}];\n`);
console.log(`${name} is kept level ${levels.length}. It goes on the end of the Levels tab, or where levelOrder in src/shared/levels.ts puts it.`);
