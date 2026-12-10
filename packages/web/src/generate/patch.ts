// A patch: the model gets the scene's source before and after, what the parser found changed, the new structure
// and the current result, and answers with search and replace edits of that result (proto/pipeline
// talk/replay.mjs, the "patch" arm). An edit that writes the author's words or drops a word element is refused.
import type { SceneResult } from '@powerprompt/player';
import type { SceneChange } from '@powerprompt/syntax';
import { looksOf, type ModelScene } from './scene';

export interface PatchReply {
  steps?: number | null;
  edits?: { field: string; search?: string; replace?: string }[];
}

export function patchPrompt(a: { id: string; contextBefore: ModelScene['context'] | null; sourceBefore: string; sourceAfter: string; changes: SceneChange | null; scene: ModelScene; current: SceneResult }): string {
  const { scene } = a;
  return `Scene ${a.id}.\n\nContext before: ${JSON.stringify(a.contextBefore)}\nContext after: ${JSON.stringify(scene.context)}\n\nSource before:\n${a.sourceBefore}\nSource after:\n${a.sourceAfter}\nChanges: ${JSON.stringify(a.changes)}\n\nNew scene structure:\n${JSON.stringify({ id: scene.id, look: scene.look, context: scene.context, states: scene.states, elements: scene.elements })}\n\nCurrent render:\n${JSON.stringify(a.current)}\n`;
}

/** The first JSON object in a reply, fences and prose around it ignored. */
export function jsonOf<T>(text: string | null | undefined): T | null {
  if (!text) return null;
  const s = text.replace(/^```(?:json)?\s*/m, '').replace(/```\s*$/m, '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b < a) return null;
  try {
    return JSON.parse(s.slice(a, b + 1)) as T;
  } catch {
    return null;
  }
}

export function applyPatch(out: SceneResult, reply: PatchReply | null, scene: ModelScene, words: string[]): { out: SceneResult } | { refused: string } {
  if (!reply || !Array.isArray(reply.edits)) return { refused: 'no edits' };
  const lines = words.filter((l) => l.length >= 5);
  const looks = looksOf(scene).join(' ');
  const next: SceneResult = { ...out };
  for (const e of reply.edits) {
    if (e.field !== 'html' && e.field !== 'css' && e.field !== 'js') return { refused: `field ${e.field}` };
    const cur = String(next[e.field] ?? '');
    const rep = String(e.replace ?? '');
    if (lines.some((l) => rep.includes(l) && !looks.includes(l))) return { refused: 'writes words' };
    if (!e.search) {
      if (cur) return { refused: 'empty search on a non-empty field' };
      next[e.field] = rep;
      continue;
    }
    const at = cur.indexOf(e.search);
    if (at < 0 || cur.indexOf(e.search, at + 1) >= 0) return { refused: 'search not found exactly once' };
    next[e.field] = cur.slice(0, at) + rep + cur.slice(at + e.search.length);
  }
  if (reply.steps != null && Number.isFinite(reply.steps)) next.steps = reply.steps;
  const has = (html: string | undefined, id: string) => new RegExp(`(id|data-pp)=["']${id.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}["']`).test(html ?? '');
  const dropped = scene.elements.filter((e) => has(out.html, e.id) && !has(next.html, e.id));
  if (dropped.length) return { refused: `drops word elements ${dropped.map((e) => e.id).join(' ')}` };
  return { out: next };
}
