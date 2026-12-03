// Adds a level made in the level editor to the New tab for everyone.
//
//   node tools/add-level.mjs level.json ["Its name"] [--by "Who built it"]
//
// level.json is what the Copy button beside a draft copies. The level is written to the end of
// src/shared/house-levels.ts exactly as the editor builds it. With --by it goes on the Players
// tab, under Picked levels and signed with that name, instead of the New tab.
import { readFileSync, writeFileSync } from 'node:fs';
import { customLevel, customTitle, parseCustomSpec } from '../src/shared/custom.ts';
import { HOUSE_LEVELS } from '../src/shared/house-levels.ts';
import { ORIGINAL_JOBS } from '../src/shared/levels.ts';

const FILE = new URL('../src/shared/house-levels.ts', import.meta.url);
const START = 'export const HOUSE_LEVELS: readonly HouseLevel[] = [';

const args = process.argv.slice(2);
const byAt = args.indexOf('--by');
const by = byAt >= 0 ? args.splice(byAt, 2)[1]?.trim() : undefined;
if (byAt >= 0 && !by) throw new Error('Give the name after --by.');
if (by && !/^[\w .'-]{1,24}$/u.test(by)) throw new Error('Keep the name after --by to 24 letters, numbers, spaces and . \' -');
const [path, given] = args;
if (!path) throw new Error('Usage: node tools/add-level.mjs level.json ["Its name"] [--by "Who built it"]');
const parsed = parseCustomSpec(JSON.parse(readFileSync(path, 'utf8')));
if (!parsed.ok) throw new Error(`That level can't be added. ${parsed.error}`);

const name = given?.trim() || customTitle(parsed.spec);
if (ORIGINAL_JOBS.some((job) => job.name.toLowerCase() === name.toLowerCase())) throw new Error(`There is already a level called ${name}. Give this one another name.`);

const { job, route } = customLevel(parsed.spec, name);
const levels = [...HOUSE_LEVELS, { job: { ...job, fromDraft: true, ...(by ? { by } : {}) }, route }];

const source = readFileSync(FILE, 'utf8').replaceAll('\r\n', '\n');
const at = source.indexOf(START);
if (at < 0) throw new Error('house-levels.ts is not in the shape this tool writes.');
const row = (level) => `  {\n    job: ${JSON.stringify(level.job)},\n    route: ${JSON.stringify(level.route)},\n  },\n`;
writeFileSync(FILE, `${source.slice(0, at)}${START}\n${levels.map(row).join('')}];\n`);
console.log(`${name} is level ${levels.length} of the levels kept for everyone, ${by ? `on the Players tab, by ${by}` : 'in the New tab'}.`);
