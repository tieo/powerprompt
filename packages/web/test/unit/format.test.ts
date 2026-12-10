import { describe, expect, it } from 'vitest';
import { duration, modelName, money } from '../../src/model/format';
import { estimate, estimateText, type Run } from '../../src/model/estimates';
import { keyOf, search } from '../../src/model/actions';
import { editorWidth } from '../../src/model/settings';
import { neighbours, previewLayout } from '../../src/model/layout';

describe('format', () => {
  it('names models', () => {
    expect(modelName('claude-haiku-5-5')).toBe('Haiku 5.5');
    expect(modelName('claude-opus-5-5')).toBe('Opus 5.5');
    expect(modelName('gpt-5.5')).toBe('GPT-5.5');
    expect(modelName('gemini-3-pro')).toBe('Gemini 3 Pro');
    expect(modelName('org/some_model:latest')).toBe('org/some_model:latest');
  });
  it('writes money and durations', () => {
    expect(money(0)).toBe('$0');
    expect(money(0.0031, true)).toBe('~$0.003');
    expect(money(0.241)).toBe('$0.24');
    expect(duration(9_600)).toBe('10 s');
    expect(duration(150_000)).toBe('2.5 min');
    expect(duration(360_000)).toBe('6 min');
  });
  it('estimates from past runs and has none without', () => {
    const runs: Run[] = [0.17, 0.2, 0.25, 0.3].map((c, i) => ({ scene: `s${i}`, way: 'redesign', model: 'h', costUsd: c, ms: [150_000, 200_000, 300_000, 360_000][i] }));
    const e = estimate(runs, 'redesign', 'h')!;
    expect(estimateText(e)).toBe('$0.17 to $0.30 · 2.5 to 6 min');
    expect(estimate(runs, 'redesign', 'other')).toBeNull();
    expect(estimate(runs, 'patch', 'h')).toBeNull();
    const p = estimate([{ scene: 'a', way: 'patch', model: 'h', costUsd: 0.003, ms: 10_000 }], 'patch', 'h')!;
    expect(estimateText(p)).toBe('~$0.003 · ~10 s');
  });
});

describe('actions', () => {
  it('finds the exports by "exp"', () => {
    expect(search('exp').map((h) => h.action.label)).toEqual(['Export to PDF', 'Export to PowerPoint', 'Export to Confluence', 'Export documentation version']);
  });
  it('lists everything for an empty query and nothing for a query no label holds', () => {
    expect(search('').length).toBeGreaterThan(30);
    expect(search('zzz')).toEqual([]);
  });
  it('reads shortcuts as the menu writes them', () => {
    const k = (key: string, m: Partial<KeyboardEvent> = {}) => keyOf({ key, code: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...m });
    expect(k('z', { ctrlKey: true, code: 'KeyZ' })).toBe('Ctrl Z');
    expect(k('Z', { ctrlKey: true, shiftKey: true, code: 'KeyZ' })).toBe('Ctrl Shift Z');
    expect(k('ø', { altKey: true, code: 'KeyO' })).toBe('Alt O');
    expect(k('/', { ctrlKey: true, shiftKey: true, code: 'Digit7' })).toBe('Ctrl /');
    expect(k('Enter', { ctrlKey: true })).toBe('Ctrl Enter');
    expect(k('ArrowRight', { altKey: true })).toBe('Alt →');
  });
});

describe('layout', () => {
  it('gives the editor 35 % between 440 and 720 px', () => {
    expect(editorWidth(1440, null)).toBe(504);
    expect(editorWidth(1100, null)).toBe(440);
    expect(editorWidth(2560, null)).toBe(720);
    expect(editorWidth(900, 800)).toBe(540);
  });
  it('fills the preview of a 1440 by 900 window as the mock does', () => {
    const L = previewLayout(1440 - 504 - 32, 900 - 45 - 16, 3, 12);
    expect(L.stage).toBe(904);
    expect(L.thumb).toBeGreaterThan(150);
    expect(L.tiles).toBeGreaterThanOrEqual(4);
  });
  it('centres the neighbours on the current scene', () => {
    const o = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(neighbours(o, 'd', 2)).toEqual(['c', 'e']);
    expect(neighbours(o, 'a', 3)).toEqual(['b', 'c', 'd']);
    expect(neighbours(o, 'f', 3)).toEqual(['c', 'd', 'e']);
  });
});
