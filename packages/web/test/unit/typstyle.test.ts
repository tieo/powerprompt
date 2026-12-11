import { describe, expect, it } from 'vitest';
import { parse } from '@powerprompt/syntax';
import { formatSource } from '../../src/model/typstyle';
import { source } from './talk';

describe('formatting with typstyle at 100 columns', () => {
  it('is stable on the measured talk: formatting twice changes nothing more', async () => {
    const once = await formatSource(source);
    expect(await formatSource(once)).toBe(once);
  });
  it('keeps the talk: same scenes, steps, looks and exact words', async () => {
    const a = parse(source);
    const b = parse(await formatSource(source), a);
    expect(b.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(b.scenes.map((s) => [s.id, s.look, s.states, s.elements.map((e) => [e.id, e.kind, e.look, e.words?.plain])])).toEqual(a.scenes.map((s) => [s.id, s.look, s.states, s.elements.map((e) => [e.id, e.kind, e.look, e.words?.plain])]));
    expect(b.look).toBe(a.look);
  });
  it('keeps every line within 100 columns where the language allows a break', async () => {
    const out = await formatSource('#scene(look: "a")[\n#state(look: "short")[Hello]\n]\n');
    expect(out.split('\n').every((l) => l.length <= 100)).toBe(true);
  });
});
