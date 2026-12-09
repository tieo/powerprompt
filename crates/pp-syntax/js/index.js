// Browsers and bundlers: the wasm file is fetched next to this module.
import init, * as raw from './pp_syntax.js';
import { wrap } from './api.js';

await init({ module_or_path: new URL('./pp_syntax_bg.wasm', import.meta.url) });

export const { parse, diff } = wrap(raw);
