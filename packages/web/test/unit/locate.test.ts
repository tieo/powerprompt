import { describe, expect, it } from 'vitest';
import { locate, offsetOf, stepFrom } from '../../src/model/locate';
import { doc, lineStart, source } from './talk';

describe('locate', () => {
  it('finds the scene and step under the cursor', () => {
    // Line 42 is inside the second #state of gps; line 36 inside its first.
    expect(locate(doc, lineStart(42))).toEqual({ scene: 'gps', step: 1 });
    expect(locate(doc, lineStart(36))).toEqual({ scene: 'gps', step: 0 });
    // The #scene line itself, before any #state: step 0.
    expect(locate(doc, lineStart(31))).toEqual({ scene: 'gps', step: 0 });
    // The indentation before a #state belongs to that step.
    expect(locate(doc, lineStart(40))).toEqual({ scene: 'gps', step: 1 });
    expect(locate(doc, lineStart(39))).toEqual({ scene: 'gps', step: 0 });
  });

  it('gives a chapter header to the scene after it, and the end of the file to the last scene', () => {
    expect(locate(doc, lineStart(49))).toEqual({ scene: 'unix', step: 0 });
    expect(locate(doc, 0)).toEqual({ scene: 'title', step: 0 });
    expect(locate(doc, source.length)).toEqual({ scene: 'end', step: 0 });
  });

  it('keeps the scene on its closing line: the label after `]` belongs to the scene it closes', () => {
    const at = source.indexOf('<y2038>');
    expect(locate(doc, at, source)?.scene).toBe('y2038');
    expect(locate(doc, at + '<y2038>'.length, source)?.scene).toBe('y2038');
  });

  it('moves to the #state of a step and back to the same spot', () => {
    for (const s of doc.scenes)
      for (let k = 0; k < Math.max(1, s.states); k++) {
        const at = offsetOf(doc, { scene: s.id, step: k })!;
        expect(locate(doc, at)).toEqual({ scene: s.id, step: k });
      }
  });

  it('steps across scenes and stops at either end', () => {
    expect(stepFrom(doc, { scene: 'cesium', step: 1 }, 1)).toEqual({ scene: 'gps', step: 0 });
    expect(stepFrom(doc, { scene: 'gps', step: 0 }, -1)).toEqual({ scene: 'cesium', step: 1 });
    expect(stepFrom(doc, { scene: 'title', step: 0 }, -1)).toBeNull();
    expect(stepFrom(doc, { scene: 'end', step: 0 }, 1)).toBeNull();
  });
});
