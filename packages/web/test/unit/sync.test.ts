import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { changedLines, failureOf, reconcile, replacement } from '../../src/model/sync';

describe('what a read of <name>.typ means (spec/ui.yaml folder-link)', () => {
  it('a file changed outside, editor unchanged: the editor takes it', () => expect(reconcile('a', 'a', 'b')).toBe('take'));
  it('the editor changed, file unchanged: written', () => expect(reconcile('a', 'b', 'a')).toBe('write'));
  it('both changed: conflict', () => expect(reconcile('a', 'b', 'c')).toBe('conflict'));
  it('the file changed to what the editor shows: synced, nothing written', () => expect(reconcile('a', 'b', 'b')).toBe('same'));
  it('never synced and the folder holds other text: conflict, never written over', () => expect(reconcile(undefined, 'b', 'c')).toBe('conflict'));

  it('never writes over a file changed since the last sync, never drops editor changes', () =>
    fc.assert(
      fc.property(fc.option(fc.string(), { nil: undefined }), fc.string(), fc.string(), (base, editor, file) => {
        const r = reconcile(base, editor, file);
        if (r === 'write') expect(file).toBe(base);
        if (r === 'take') expect(editor).toBe(base);
        if (r === 'same') expect(file).toBe(editor);
      }),
    ));
});

describe('the edit that takes the file in', () => {
  it('turns one text into the other with one replacement', () =>
    fc.assert(
      fc.property(fc.string(), fc.string(), (a, b) => {
        const c = replacement(a, b);
        if (a === b) expect(c).toBeNull();
        else expect(a.slice(0, c!.from) + c!.insert + a.slice(c!.to)).toBe(b);
      }),
    ));
  it('leaves text before and after a changed line alone', () => {
    expect(replacement('one\ntwo\nthree', 'one\n2\nthree')).toEqual({ from: 4, to: 7, insert: '2' });
  });
});

describe('changed lines', () => {
  it('counts lines between the common first and last ones', () => {
    expect(changedLines('a\nb\nc', 'a\nx\ny\nc')).toEqual({ added: 2, removed: 1 });
    expect(changedLines('a', 'a')).toEqual({ added: 0, removed: 0 });
  });
});

describe('failures', () => {
  it('names the cause from the DOMException', () => {
    expect(failureOf(new DOMException('no', 'NotAllowedError')).failure).toBe('denied');
    expect(failureOf(new DOMException('gone', 'NotFoundError')).failure).toBe('file-gone');
    expect(failureOf(new DOMException('The disk is full.', 'QuotaExceededError'))).toEqual({ failure: 'error', message: 'The disk is full.' });
  });
});
