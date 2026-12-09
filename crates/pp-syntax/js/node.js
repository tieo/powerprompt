// Node: the wasm file is read from disk, since Node's fetch does not read file URLs.
import { readFileSync } from 'node:fs';
import { initSync } from './pp_syntax.js';
import * as raw from './pp_syntax.js';
import { wrap } from './api.js';

initSync({ module: readFileSync(new URL('./pp_syntax_bg.wasm', import.meta.url)) });

export const { parse, diff } = wrap(raw);
