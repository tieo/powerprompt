// Mock check: a drag across a mock's canvas pans it and selects no text. Opens the mock file at a phone and a wide
// window, drags the mouse across the middle of the view, and fails when the drag left a text selection, which makes
// panning hard: the frames' text turns blue and the next drag grabs the selection instead.
//
//   node mock-check.mjs <mock.html>...
//   node mock-check.mjs --selftest            fails its bad page and passes its good one, or exits 1
//
// Playwright comes from NODE_PATH (the playwright-test package's lib/node_modules on these hosts).
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("@playwright/test");

const SIZES = [[390, 844], [1440, 900]];

async function check(browser, file) {
  const faults = [];
  for (const [w, h] of SIZES) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    try {
      await page.goto(pathToFileURL(resolve(file)).href);
      await page.waitForTimeout(500);
      // A canvas that moves exactly with the pointer can keep a selection collapsed in one drag and still select in
      // the next, so the text under the drag's start must refuse selection outright.
      const at = await page.evaluate(([x, y]) => {
        const e = document.elementFromPoint(x, y);
        return e && e.textContent.trim() ? getComputedStyle(e).userSelect : "none";
      }, [w * 0.3, h * 0.5]);
      if (at !== "none") faults.push(`${w}px: text under a drag can be selected (user-select: ${at})`);
      await page.mouse.move(w * 0.3, h * 0.5);
      await page.mouse.down();
      await page.mouse.move(w * 0.7, h * 0.6, { steps: 12 });
      await page.mouse.up();
      const sel = await page.evaluate(() => String(getSelection()).trim());
      if (sel) faults.push(`${w}px: a drag selected text "${sel.replace(/\s+/g, " ").slice(0, 40)}"`);
    } finally {
      await page.close();
    }
  }
  return faults;
}

const PAGE = (css) => `<!doctype html><style>
html,body{margin:0;height:100%}#view{position:fixed;inset:0;overflow:hidden;${css}}
.frame{position:absolute;left:0;top:0;width:3000px;font:16px sans-serif}
</style><div id="view"><div class="frame">${"Frame text that a drag must not select. ".repeat(400)}</div></div>
<script>
const v=document.getElementById("view"),f=v.firstElementChild;let x=0,y=0,d=null;
v.addEventListener("pointerdown",e=>{d=[e.clientX-x,e.clientY-y];v.setPointerCapture(e.pointerId)});
v.addEventListener("pointermove",e=>{if(d){x=(e.clientX-d[0])/2;y=e.clientY-d[1];f.style.transform="translate("+x+"px,"+y+"px)"}});
v.addEventListener("pointerup",()=>d=null);
</script>`;

const browser = await chromium.launch();
let code = 0;
try {
  if (process.argv[2] === "--selftest") {
    const dir = mkdtempSync(join(tmpdir(), "mock-check-"));
    try {
      writeFileSync(join(dir, "bad.html"), PAGE(""));
      writeFileSync(join(dir, "good.html"), PAGE("user-select:none;-webkit-user-select:none;touch-action:none"));
      const bad = await check(browser, join(dir, "bad.html"));
      const good = await check(browser, join(dir, "good.html"));
      console.log(`bad: ${bad.length} fault(s); good: ${good.length} fault(s)`);
      if (!bad.length || good.length) code = 1;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  } else {
    for (const file of process.argv.slice(2)) {
      const faults = await check(browser, file);
      for (const f of faults) console.log(`${file}: ${f}`);
      if (faults.length) code = 1;
    }
  }
} finally {
  await browser.close();
}
process.exit(code);
