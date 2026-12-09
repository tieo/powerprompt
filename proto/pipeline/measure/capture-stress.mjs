// What in-page capture (modern-screenshot, DOM through SVG foreignObject) gets
// wrong, case by case, against Chromium's own screenshot of the same moment.
// Writes results/capture-stress.json.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright-core';
import { diff } from './pixels.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const lib = readFileSync(join(root, 'node_modules/modern-screenshot/dist/index.js'), 'utf8');
const stage = (inner, css = '', js = '') => `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0}#st{width:640px;height:360px;position:relative;overflow:hidden;background:#101318;color:#fff;font:700 48px system-ui,sans-serif}${css}</style><script>${lib}</script></head><body><div id="st">${inner}</div><script>${js}</script></body></html>`;

const CASES = {
  'svg filter glow': stage('<svg width="640" height="360"><defs><filter id="g"><feGaussianBlur stdDeviation="8"/></filter></defs><circle cx="320" cy="180" r="90" fill="#f5a524" filter="url(#g)"/><circle cx="320" cy="180" r="60" fill="#ffd27a"/></svg>'),
  'canvas drawn by script': stage('<canvas id="c" width="640" height="360"></canvas>', '', 'const x=document.getElementById("c").getContext("2d");x.fillStyle="#2bd96b";for(let i=0;i<40;i++){x.beginPath();x.arc(20+i*15,180+Math.sin(i)*90,12,0,7);x.fill()}'),
  'css animation, paused mid-way': stage('<div id="b" style="position:absolute;left:40px;top:140px;width:80px;height:80px;background:#ff3b3b"></div>', '@keyframes m{to{transform:translateX(480px) rotate(180deg)}}#b{animation:m 4s linear infinite}', 'setTimeout(()=>{for(const a of document.getAnimations()){a.pause();a.currentTime=1500}},50)'),
  'view transition mid-flight': stage('<div id="t" style="position:absolute;left:40px;top:140px;view-transition-name:t">Words</div>', '::view-transition-group(t){animation-duration:4s}', 'window.go=()=>{window.vt=document.startViewTransition(()=>{const t=document.getElementById("t");t.style.left="400px";t.style.top="40px"})}'),
  'text-shadow and blend': stage('<div style="position:absolute;left:60px;top:120px;text-shadow:0 0 18px #7b93ff,0 0 4px #fff;mix-blend-mode:screen">Glow text</div>'),
};

const exe = process.env.CHROME || execFileSync('sh', ['-c', 'command -v chromium'], { encoding: 'utf8' }).trim();
const browser = await chromium.launch({ executablePath: exe });
const out = [];
for (const [name, html] of Object.entries(CASES)) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.setContent(html);
  await page.waitForTimeout(300);
  if (name.startsWith('view')) {
    await page.evaluate(() => window.go());
    await page.waitForTimeout(1500);
  }
  const shot = await page.screenshot({ clip: { x: 0, y: 0, width: 640, height: 360 } });
  const cap = await page.evaluate(async () => {
    const t0 = performance.now();
    try {
      return { url: await window.modernScreenshot.domToPng(document.getElementById('st'), { scale: 1 }), ms: performance.now() - t0 };
    } catch (e) {
      return { error: String(e.message || e), ms: performance.now() - t0 };
    }
  });
  const r = { name, ms: cap.ms };
  if (cap.url) {
    const buf = Buffer.from(cap.url.split(',')[1], 'base64');
    Object.assign(r, diff(shot, buf));
    r.headless = 'data:image/png;base64,' + shot.toString('base64');
    r.inPage = cap.url;
  } else r.error = cap.error;
  out.push(r);
  console.log(name, r.error || `mean ${(r.mean * 100).toFixed(1)} %, differing ${(r.frac * 100).toFixed(1)} %`, `${r.ms.toFixed(0)} ms`);
  await page.close();
}
await browser.close();
mkdirSync(join(root, 'results'), { recursive: true });
writeFileSync(join(root, 'results/capture-stress.json'), JSON.stringify(out));
