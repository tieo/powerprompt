// What a model sees of a scene, the shape proto/pipeline hands its prompts (data.mjs forModel): ids, kinds, looks,
// steps and letter counts per line, never the words themselves; the player puts those in.
import { wordElements } from '@powerprompt/player';
import type { Document, Element, Inline, Scene } from '@powerprompt/syntax';

export interface ModelElement {
  id: string;
  kind: 'text' | 'heading' | 'list' | 'code' | 'table';
  letters: number[];
  lines: number;
  look: string | null;
  /** 0-based step it enters at; null when shown at every step. */
  state: number | null;
  carried?: true;
  /** The steps an element carried within the scene appears in, with its letters per step. */
  states?: number[];
}

export interface ModelScene {
  id: string;
  look: string | null;
  context: { talkLook: string | null; chapterLook: string | null; lang: string | null };
  states: { index: number; look: string | null }[];
  elements: ModelElement[];
}

function kindOf(e: Element): ModelElement['kind'] {
  if (e.kind === 'code') return 'code';
  if (e.kind === 'table') return 'table';
  const first = e.words?.inline.find((i: Inline) => i.t !== 'par' && i.t !== 'br');
  if (first?.t === 'heading') return 'heading';
  if (first?.t === 'listItem' || first?.t === 'enumItem') return 'list';
  return 'text';
}

export function forModel(doc: Document, scene: Scene): ModelScene {
  const chapter = doc.chapters.find((c) => c.id === scene.chapter);
  const states = scene.elements.filter((e) => e.kind === 'state').sort((a, b) => (a.state ?? 0) - (b.state ?? 0));
  const carried = new Set(doc.carried.map((c) => c.id));
  const byId = new Map<string, Element[]>();
  for (const e of wordElements(scene)) (byId.get(e.id) ?? byId.set(e.id, []).get(e.id)!).push(e);
  const elements = [...byId.values()].map((es): ModelElement => {
    const e = es[0];
    const lines = (e.words?.plain ?? '').split('\n');
    const out: ModelElement = {
      id: e.id,
      kind: kindOf(e),
      letters: lines.map((l) => [...l].length),
      lines: lines.length,
      look: e.look,
      state: e.state == null ? null : e.state - 1,
    };
    if (carried.has(e.id)) out.carried = true;
    if (es.length > 1) out.states = es.map((x) => (x.state ?? 1) - 1);
    return out;
  });
  return {
    id: scene.id,
    look: scene.look,
    context: { talkLook: doc.look, chapterLook: chapter?.look ?? null, lang: scene.lang ?? doc.lang },
    states: states.map((s, i) => ({ index: i, look: s.look })),
    elements,
  };
}

/** The scene's own text in the source, for a patch's before and after. */
export const sceneSource = (source: string, scene: Scene) => {
  // The range starts at the function name; the call's "#" belongs to it.
  const a = source[scene.range.start - 1] === '#' ? scene.range.start - 1 : scene.range.start;
  return source.slice(a, scene.range.end);
};

/** Every look of a scene, as the critic reads them. */
export function looksOf(m: ModelScene): string[] {
  return [
    m.context.talkLook && `talk: ${m.context.talkLook}`,
    m.context.chapterLook && `chapter: ${m.context.chapterLook}`,
    m.look && `scene: ${m.look}`,
    ...m.states.map((s, i) => s.look && `state ${i + 1}: ${s.look}`),
    ...m.elements.map((e) => e.look && `${e.id}: ${e.look}`),
  ].filter((x): x is string => !!x);
}

/** The author's words of a scene, line by line, to refuse a patch that writes them. */
export function wordLines(scene: Scene): string[] {
  return wordElements(scene).flatMap((e) => (e.words?.plain ?? '').split('\n'));
}
