import { describe, expect, it } from 'vitest';
import { diff, parse } from '@powerprompt/syntax';
import { needOf } from '../../src/model/edit';
import { doc, source } from './talk';

const need = (next: string) => {
  const d = parse(next, doc);
  return needOf(d, d.diagnostics.some((x) => x.severity === 'error') ? null : diff(doc, d));
};

describe('what an edit needs', () => {
  it('swaps changed words without a model', () => {
    expect(need(source.replace('Every clock lies.', 'Every clock lies a bit.')).kind).toBe('swap');
  });
  it('marks a scene whose look changed', () => {
    const n = need(source.replace('the arrows morph into one net arrow', 'the arrows merge into one thick arrow'));
    expect(n).toMatchObject({ kind: 'model', stale: ['gps'] });
  });
  it('marks every scene of a chapter whose look changed', () => {
    const n = need(source.replace('a warm gradient sky', 'a cold gradient sky'));
    expect(n.kind).toBe('model');
    if (n.kind === 'model') expect(n.stale.sort()).toEqual(['cloudflare', 'falsehoods', 'leap', 'smear', 'unix', 'y2038']);
  });
  it('changes nothing for a comment', () => {
    expect(need(source.replace('// tier: complex', '// tier: simple')).kind).toBe('none');
  });
  it('stops at a source that does not parse', () => {
    const n = need(source.replace('#scene(look: "camera at', '#scene(look: camera at'));
    expect(n.kind).toBe('parse-error');
  });
});
