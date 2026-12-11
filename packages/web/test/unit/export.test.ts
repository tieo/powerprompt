import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { documentationHtml, confluenceStorage, confluenceZip } from '../../src/export/pages';
import { winAnsi, writePdf } from '../../src/export/pdf';
import { writePptx } from '../../src/export/pptx';
import type { Reel } from '../../src/export/reel';
import { doc } from './talk';
import { stepWords } from '../../src/export/reel';

// A 1x1 JPEG.
const JPEG = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const reel: Reel = {
  name: 'Uhren & Zeit',
  lang: 'de',
  look: 'flat',
  width: 960,
  height: 540,
  scenes: [
    { id: 'title', look: 'a hairline', notes: 'Opening (see "notes")', steps: [{ n: 1, look: null, words: ['Every clock lies.'], jpeg: JPEG }] },
    { id: 'cesium', look: null, notes: null, steps: [{ n: 1, look: null, words: ['What is a second?', 'Größe < 9 & "x"'], jpeg: JPEG }, { n: 2, look: 'huge number', words: ['9,192,631,770'], jpeg: JPEG }] },
  ],
};

describe('exports', () => {
  it('writes a PDF with a page per step and an xref that points at its objects', () => {
    const pdf = writePdf(reel);
    const s = Buffer.from(pdf).toString('latin1');
    expect(s.startsWith('%PDF-1.4')).toBe(true);
    expect(s).toMatch(/\/Count 3 /);
    const start = Number(/startxref\n(\d+)\n%%EOF/.exec(s)![1]);
    expect(s.slice(start, start + 4)).toBe('xref');
    const offsets = [...s.slice(start).matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(s.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`));
    expect(s).toContain('Gr\xF6\xDFe'); // WinAnsi umlaut and sharp s
  });
  it('escapes what a PDF string needs and keeps Latin-1', () => {
    expect(winAnsi('a(b)c\\d')).toBe('a\\(b\\)c\\\\d');
    expect(winAnsi('ü€…')).toBe('\xFC\x80\x85');
    expect(winAnsi('日')).toBe('?');
  });
  it('writes a PowerPoint package with a slide and a picture per step', () => {
    const z = unzipSync(writePptx(reel));
    expect(Object.keys(z).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k))).toHaveLength(3);
    expect(Object.keys(z).filter((k) => k.startsWith('ppt/media/'))).toHaveLength(3);
    expect(strFromU8(z['ppt/presentation.xml'])).toContain('<p:sldSz cx="12192000" cy="6858000"/>');
    expect(strFromU8(z['ppt/slides/slide2.xml'])).toContain('Größe &lt; 9 &amp; &quot;x&quot;');
    for (const [k, v] of Object.entries(z)) if (k.endsWith('.xml') || k.endsWith('.rels')) expect(strFromU8(v).startsWith('<?xml')).toBe(true);
  });
  it('writes the documentation page and the Confluence page with the pictures as attachments', () => {
    const html = documentationHtml(reel);
    expect(html).toContain('<h2>2. cesium</h2>');
    expect(html).toContain('Größe &lt; 9 &amp; &quot;x&quot;');
    expect(html).toContain('lang="de"');
    const body = confluenceStorage(reel);
    expect(body).toContain('<ri:attachment ri:filename="s2-2.jpg" />');
    expect(body).toContain('<ac:structured-macro ac:name="info">');
    const z = unzipSync(confluenceZip(reel));
    expect(Object.keys(z).sort()).toEqual(['attachments/s1-1.jpg', 'attachments/s2-1.jpg', 'attachments/s2-2.jpg', 'uhren-zeit.storage.html']);
  });
  it('reads the words of each step from the model', () => {
    const cesium = doc.scenes.find((s) => s.id === 'cesium')!;
    expect(stepWords(cesium, 1)).toEqual(['What is a second?', 'Since 1967, a count']);
    expect(stepWords(cesium, 2).join(' ')).toContain('9,192,631,770');
    const title = doc.scenes.find((s) => s.id === 'title')!;
    expect(stepWords(title, 1)).toEqual(expect.arrayContaining(['Every clock lies.']));
  });
});
