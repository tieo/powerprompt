// Loads the built package in Node, parses a source, edits its words and a look, and checks ids and the diff.
// usage: node node.mjs <package dir> <source.typ>
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';

const [pkg, file] = process.argv.slice(2);
const { parse, diff } = await import(pathToFileURL(`${pkg}/node.js`).href);
const src = readFileSync(file, 'utf8');

const a = parse(src);
assert.equal(a.diagnostics.length, 0, JSON.stringify(a.diagnostics));
assert.ok(a.scenes.length > 0);
const ids = (d) => d.scenes.flatMap((s) => [s.id, ...s.elements.map((e) => e.id)]);

const word = a.scenes.flatMap((s) => s.elements).find((e) => e.words);
const b = parse(src.replace(word.words.plain.split(/\s/)[0], 'Changed'), a);
assert.deepEqual(ids(b), ids(a));
const d = diff(a, b);
assert.equal(d.needsModel, false);

const look = a.scenes[0].look;
const c = parse(src.replace(look, `${look}, darker`), a);
assert.equal(diff(a, c).needsModel, true);

const bad = parse('#scene[#box[x]]');
assert.equal(bad.diagnostics[0].code, 'unknown-function');
console.log(`node: ok, ${a.scenes.length} scenes, ${ids(a).length} ids`);
