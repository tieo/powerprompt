import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { EXAMPLE } from '../../src/fixtures/example';
import { currentResults, fromFiles, toFiles } from '../../src/storage/files';
import { browserStore } from '../../src/storage/idb';
import { fromZip, toZip } from '../../src/storage/zip';

describe('a talk as files', () => {
  it('reads back what it wrote, as files, as a zip and from IndexedDB', async () => {
    const files = toFiles(EXAMPLE);
    expect(Object.keys(files)).toContain('clocks.typ');
    expect(Object.keys(files)).toContain('.powerprompt/scenes/gps/0001.json');
    expect(fromFiles(files)).toEqual(EXAMPLE);
    expect(fromZip(toZip(EXAMPLE))).toEqual(EXAMPLE);
    const db = browserStore();
    await db.saveTalk('clocks', files);
    expect(fromFiles((await db.loadTalk('clocks'))!)).toEqual(EXAMPLE);
    expect(await db.talkNames()).toEqual(['clocks']);
  });

  it('takes the last version of a scene as its result', () => {
    const v = EXAMPLE.versions.gps[0];
    const t = { ...EXAMPLE, versions: { ...EXAMPLE.versions, gps: [v, { ...v, result: { html: '<p>new</p>' } }] } };
    expect(currentResults(fromFiles(toFiles(t))).gps).toEqual({ html: '<p>new</p>' });
  });

  it('refuses a folder without exactly one .typ', () => {
    expect(() => fromFiles({ 'a.txt': '' })).toThrow('no .typ file');
    expect(() => fromFiles({ 'a.typ': '', 'b.typ': '' })).toThrow('more than one');
  });
});
