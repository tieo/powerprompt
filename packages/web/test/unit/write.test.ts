import { describe, expect, it } from 'vitest';
import { parse, type Document } from '@powerprompt/syntax';
import { addScene, addStep, bodyOf, dedent, fillStep, markSpan, moveScene, removeElement, removeScene, setLookAt, setNotes, setTalkLook, setWords } from '../../src/model/write';
import { doc, source } from './talk';

const ok = (src: string): Document => {
  const d = parse(src, doc);
  expect(d.diagnostics.filter((x) => x.severity === 'error')).toEqual([]);
  return d;
};
const scene = (d: Document, id: string) => d.scenes.find((s) => s.id === id)!;
const states = (d: Document, id: string) => scene(d, id).elements.filter((e) => e.kind === 'state' && e.parent == null);
const kids = (d: Document, st: string) => scene(d, st.split('/')[0]).elements.filter((e) => e.parent === st);

describe('the script writes the source', () => {
  it('reads a step body as its field text, without the source indentation', () => {
    const t = states(doc, 'cesium')[0];
    expect(dedent(source, bodyOf(source, t))).toBe('= What is a second?\nSince 1967, a count');
  });

  it('sets the words of a step over several lines', () => {
    const d = ok(setWords(source, states(doc, 'cesium')[0], '= What is a second?\nSince 1967, a count of atoms'));
    expect(states(d, 'cesium')[0].words!.plain).toContain('Since 1967, a count of atoms');
  });

  it('sets the words of loose text in a step and keeps it in its step', () => {
    const t = scene(doc, 'cesium').elements.find((e) => e.kind === 'text')!;
    const d = ok(setWords(source, t, 'periods of one caesium-133 atom'));
    const t2 = scene(d, 'cesium').elements.find((e) => e.kind === 'text')!;
    expect(t2).toMatchObject({ state: t.state, words: { plain: 'periods of one caesium-133 atom' } });
  });

  it('sets the words of a span and keeps its label and look', () => {
    const sp = scene(doc, 'cesium').elements.find((e) => e.kind === 'span')!;
    const d = ok(setWords(source, sp, '9 192 631 770'));
    const sp2 = scene(d, 'cesium').elements.find((e) => e.kind === 'span')!;
    expect(sp2).toMatchObject({ label: sp.label, look: sp.look, words: { plain: '9 192 631 770' } });
  });

  it('sets the code of a code block', () => {
    const c = scene(doc, 'unix').elements.find((e) => e.kind === 'code')!;
    const d = ok(setWords(source, c, 'time_t now = time(0);'));
    expect(scene(d, 'unix').elements.find((e) => e.kind === 'code')!.words!.plain).toBe('time_t now = time(0);');
  });

  it('changes, adds and removes a look', () => {
    const gps = scene(doc, 'gps');
    let d = ok(setLookAt(source, gps.range.start, 'a satellite "in orbit"'));
    expect(scene(d, 'gps').look).toBe('a satellite "in orbit"');
    const st = states(doc, 'cesium')[0];
    d = ok(setLookAt(source, st.range.start, 'a title card'));
    expect(states(d, 'cesium')[0].look).toBe('a title card');
    const s2 = states(doc, 'cesium')[1];
    d = ok(setLookAt(source, s2.range.start, ''));
    expect(states(d, 'cesium')[1].look).toBeNull();
  });

  it('changes the talk look, and adds #talk to a source without one', () => {
    expect(ok(setTalkLook(source, 'ink on paper')).look).toBe('ink on paper');
    expect(ok(setTalkLook('#scene[Hello]', 'ink on paper')).look).toBe('ink on paper');
  });

  it('adds an empty step after a step and fills it', () => {
    const r = addStep(source, scene(doc, 'cesium'), 0);
    let d = ok(r.src);
    expect(states(d, 'cesium')).toHaveLength(3);
    const added = states(d, 'cesium')[1];
    expect(kids(d, added.id)).toHaveLength(0);
    d = ok(fillStep(r.src, added, 'A new click'));
    expect(states(d, 'cesium')[1].words!.plain).toBe('A new click');
  });

  it('adds a step to a scene without steps', () => {
    const d = ok(addStep(source, scene(doc, 'title'), 0).src);
    expect(states(d, 'title')).toHaveLength(1);
  });

  it('removes a step', () => {
    const d = ok(removeElement(source, states(doc, 'cesium')[0]));
    expect(states(d, 'cesium')).toHaveLength(1);
  });

  it('adds a scene after a scene, and the first scene of an empty talk', () => {
    const r = addScene(source, doc, 'cesium');
    const d = ok(r.src);
    expect(d.scenes).toHaveLength(doc.scenes.length + 1);
    expect(d.scenes.findIndex((s) => s.id === 'cesium') + 1).toBe(d.scenes.findIndex((s) => !doc.scenes.some((o) => o.id === s.id)));
    const e = addScene('', parse(''), null);
    const d2 = ok(e.src);
    expect(d2.scenes).toHaveLength(1);
    expect(d2.scenes[0].states).toBe(1);
    const filled = ok(fillStep(e.src, states(d2, d2.scenes[0].id)[0], 'Hello'));
    expect(states(filled, filled.scenes[0].id)[0].words!.plain).toBe('Hello');
  });

  it('removes a scene', () => {
    const d = ok(removeScene(source, scene(doc, 'gps')));
    expect(d.scenes.map((s) => s.id)).not.toContain('gps');
    expect(d.scenes).toHaveLength(doc.scenes.length - 1);
  });

  it('moves a scene before another and to the end', () => {
    const ids = doc.scenes.map((s) => s.id);
    let d = ok(moveScene(source, doc, 'ntp', 'truetime'));
    let want = ids.filter((x) => x !== 'ntp');
    want.splice(want.indexOf('truetime'), 0, 'ntp');
    expect(d.scenes.map((s) => s.id)).toEqual(want);
    d = ok(moveScene(source, doc, 'title', null));
    want = [...ids.filter((x) => x !== 'title'), 'title'];
    expect(d.scenes.map((s) => s.id)).toEqual(want);
  });

  it('marks words as a span', () => {
    const t = states(doc, 'cesium')[0];
    const field = dedent(source, bodyOf(source, t));
    const at = field.indexOf('1967');
    const d = ok(markSpan(source, t, at, at + 4, 'huge year'));
    const sp = scene(d, 'cesium').elements.find((e) => e.kind === 'span' && e.look === 'huge year');
    expect(sp?.words?.plain).toBe('1967');
  });

  it('sets, adds and removes notes', () => {
    let d = ok(setNotes(source, scene(doc, 'gps'), 'Short.'));
    expect(scene(d, 'gps').elements.find((e) => e.kind === 'notes')!.words!.plain).toBe('Short.');
    d = ok(setNotes(source, scene(doc, 'gps'), ''));
    expect(scene(d, 'gps').elements.some((e) => e.kind === 'notes')).toBe(false);
    const bare = '#scene[\n  Hello\n]\n';
    d = ok(setNotes(bare, parse(bare).scenes[0], 'Say hi.'));
    expect(d.scenes[0].elements.find((e) => e.kind === 'notes')!.words!.plain).toBe('Say hi.');
  });
});
