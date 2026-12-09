// Serves the built player and a host page from memory, and builds scene results for the test sources.
import { expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Document, Scene } from '@powerprompt/syntax';
import type { Inspection, PlayerOptions, SceneResult } from '../../src/types.js';

const pkg = join(import.meta.dirname, '../..');
const ORIGIN = 'http://pp.test';

export const libs = {
  gsap: readFileSync(join(pkg, 'node_modules/gsap/dist/gsap.min.js'), 'utf8'),
  Flip: readFileSync(join(pkg, 'node_modules/gsap/dist/Flip.min.js'), 'utf8'),
  flubber: readFileSync(join(pkg, 'node_modules/flubber/build/flubber.min.js'), 'utf8'),
};

export function model(name: string): Document {
  return JSON.parse(readFileSync(join(pkg, 'test/fixtures/models', `${name}.json`), 'utf8'));
}

export interface Smoke {
  source: string;
  doc: Document;
  result: SceneResult;
}

export function smoke(name: string): Smoke {
  return JSON.parse(readFileSync(join(pkg, 'test/fixtures/smoke', `${name}.json`), 'utf8'));
}

export const SMOKE = [
  'c-tools-all--claude-opus-5-5--prod-pi',
  'c-tools-all--claude-opus-5-5--sci-entropie',
  'c-tools-all--claude-opus-5-5--eng-kabel',
  'c-tools-all--claude-opus-5-5--pol-schengen-vertrag',
  'c-tools-all--claude-opus-5-5--pol-schengen-heute',
  'c-tools-all--claude-haiku-5-5--eng-kabel',
  'c-tools-all--claude-sonnet-5-5--fin-zins-code',
  'c--claude-sonnet-5-5--sci-entropie',
  'c-tools--claude-sonnet-5-5--prod-pi',
  'c--gemini-3-flash--teach-spickzettel',
];

/** A plain result for a scene: every word element stacked, the ones of other steps dimmed. */
export function plainResult(scene: Scene, extra: Partial<SceneResult> = {}): SceneResult {
  const ids = [...new Set(scene.elements.filter((e) => e.words && e.kind !== 'notes').map((e) => e.id))];
  const html = ids.map((id) => `<div data-pp="${id}"></div>`).join('\n');
  const css = [
    `#${scene.id} [data-pp]{position:absolute;left:60px;font:600 36px/1.2 "DejaVu Sans",sans-serif;color:#eee}`,
    ...ids.map((id, i) => `#${scene.id} [data-pp="${id}"]{top:${40 + i * 90}px}`),
    ...scene.elements
      .filter((e) => e.state != null && e.words)
      .map((e) => `#${scene.id}:not([data-step="${e.state! - 1}"]) [data-pp="${e.id}"]{opacity:.25}`),
  ].join('\n');
  return { html, css, ...extra };
}

export function plainResults(doc: Document, extra: Record<string, Partial<SceneResult>> = {}) {
  return Object.fromEntries(doc.scenes.map((s) => [s.id, plainResult(s, extra[s.id])]));
}

export async function openHost(page: Page) {
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    const file = url.pathname === '/' ? 'test/e2e/host.html' : url.pathname.slice(1);
    const path = file.startsWith('dist/') ? join(pkg, file) : join(pkg, 'test/e2e', file.replace(/^test\/e2e\//, ''));
    const type = path.endsWith('.js') ? 'text/javascript' : 'text/html';
    try {
      await route.fulfill({ body: readFileSync(path), contentType: type });
    } catch {
      await route.fulfill({ status: 404 });
    }
  });
  await page.goto(`${ORIGIN}/host.html`);
  await page.waitForFunction(() => (window as unknown as { hostReady?: boolean }).hostReady);
}

export async function start(page: Page, opts: PlayerOptions) {
  await openHost(page);
  return page.evaluate((o) => (window as any).start(o), opts as never);
}

/** The player's frame: generated code runs there. */
export function frameOf(page: Page) {
  const f = page.frames().find((f) => f !== page.mainFrame());
  if (!f) throw new Error('no player frame');
  return f;
}

export const call = <T = unknown>(page: Page, method: string, ...args: unknown[]) =>
  page.evaluate(([m, a]) => (window as any).pp[m as string](...(a as unknown[])), [method, args] as const) as Promise<T>;

export const events = (page: Page, type?: string) =>
  page.evaluate((t) => (window as any).events.filter((e: { type: string }) => !t || e.type === t), type) as Promise<
    { type: string; at: number; data: any }[]
  >;

/** Every word element shows its exact words, nothing is left over from another scene, one scene root. */
export async function expectSound(page: Page, label = '') {
  const i = await call<Inspection>(page, 'inspect');
  const p = i.position;
  expect(p.sceneIndex, label).toBeGreaterThanOrEqual(0);
  expect(p.sceneIndex, label).toBeLessThan(p.scenes);
  expect(p.step, label).toBeGreaterThanOrEqual(0);
  expect(p.step, label).toBeLessThan(p.steps);
  expect(i.words.filter((w) => !w.exact).map((w) => ({ id: w.id, shown: w.shown, expected: w.expected })), label).toEqual([]);
  expect(i.orphans, label).toEqual([]);
  expect(i.roots, label).toBe(1);
  return i;
}

/** Everything the page decides about a frame: per element its computed transform, opacity, box and attributes, and
 *  every animation's state and time. */
export const pageState = (page: Page) =>
  frameOf(page).evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll('.pp-stage *')) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const attrs = [...el.attributes].map((a) => `${a.name}=${a.value}`).join(' ');
      out.push([el.tagName, cs.transform, cs.opacity, cs.filter, r.x, r.y, r.width, r.height, attrs, el.textContent?.length].join('|'));
    }
    for (const a of document.getAnimations()) out.push(`${a.playState}@${a.currentTime}`);
    return out.join('\n');
  });

