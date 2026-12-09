// Builds one self-contained HTML page for a scene render: the fixed player, the
// probe, the libraries the render asks for, the structure, the words and the
// render, all inline, so the page opens as a file with no network.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const read = (p) => readFileSync(join(root, p), 'utf8');
const LIBS = {
  gsap: ['node_modules/gsap/dist/gsap.min.js', 'node_modules/gsap/dist/Flip.min.js'],
  flubber: ['node_modules/flubber/build/flubber.min.js'],
};
const lib = (name) => (LIBS[name] || []).map(read).join('\n;\n') + (name === 'gsap' ? '\n;window.gsap.registerPlugin(window.Flip);' : '');
// Inline scripts end at the first "</script", wherever it stands.
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');

export function buildPage({ scene, words, out, mode, probe = true, capture = false, keys = true }) {
  const libs = (Array.isArray(out.libs) ? out.libs : []).filter((l) => LIBS[l]);
  const scripts = [read('player/runtime.js'), ...libs.map(lib)];
  if (probe) scripts.push(read('measure/probe.js'));
  if (capture) scripts.push(read('node_modules/modern-screenshot/dist/index.js'));
  const data = JSON.stringify({ scene, words, out, mode });
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=1280">
<title>${scene.id}</title><style>html,body{margin:0;background:#000}#host{width:1280px;height:720px}</style>
${scripts.map((s) => `<script>${safe(s)}</script>`).join('\n')}
</head><body><div id="host"></div>
<script>
window.__ppErrors = [];
addEventListener('error', (e) => __ppErrors.push(String(e.message)));
addEventListener('unhandledrejection', (e) => __ppErrors.push(String(e.reason && e.reason.message || e.reason)));
const D = ${safe(data)};
window.PP_DATA = D;
window.player = new PP.Player(document.getElementById('host'), D.scene, D.words, D.out, D.mode);
${keys ? 'player.bindKeys();' : ''}
</script></body></html>`;
}
