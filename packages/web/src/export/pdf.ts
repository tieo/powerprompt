// A PDF of the reel, written by hand: one A4 landscape page per step, the picture on top, the scene and the step's
// words and look under it, in Helvetica (WinAnsi), the pictures as the JPEGs they are.
import type { Reel } from './reel';

const W = 842;
const H = 595;
const M = 36;

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** WinAnsi text for a PDF string: what Latin-1 and the euro, dashes and quotes of Windows-1252 hold; the rest is `?`. */
export function winAnsi(s: string): string {
  const extra: Record<string, number> = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '−': 45, '·': 183 };
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    const b = c < 256 ? c : (extra[ch] ?? 63);
    out += b === 40 || b === 41 || b === 92 ? '\\' + String.fromCharCode(b) : b < 32 ? ' ' : String.fromCharCode(b);
  }
  return out;
}

/** Helvetica widths are close to 0.5 em for lower case; a conservative 0.52 keeps wrapped lines inside the page. */
const wrap = (text: string, size: number, width: number): string[] => {
  const max = Math.max(8, Math.floor(width / (size * 0.52)));
  const lines: string[] = [];
  let cur = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (cur && (cur + ' ' + w).length > max) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
};

export function writePdf(reel: Reel): Uint8Array {
  const objs: (Uint8Array | string)[] = [];
  const add = (o: Uint8Array | string) => objs.push(o) && objs.length;
  const catalog = add('');
  const pages = add('');
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids: number[] = [];
  const pic = { w: W - 2 * M, h: Math.round(((W - 2 * M) * reel.height) / reel.width) };
  const room = H - M - pic.h - M - 20;
  const pic2 = room < 70 ? { w: Math.round(((H - 2 * M - 90) * reel.width) / reel.height), h: H - 2 * M - 90 } : pic;
  let pageNo = 0;
  for (const sc of reel.scenes) {
    for (const st of sc.steps) {
      pageNo++;
      const jpeg = unb64(st.jpeg);
      const img = add(concat(bytes(`<< /Type /XObject /Subtype /Image /Width ${reel.width} /Height ${reel.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`), jpeg, bytes('\nendstream')));
      const x = Math.round((W - pic2.w) / 2);
      const y = H - M - pic2.h;
      let c = `q ${pic2.w} 0 0 ${pic2.h} ${x} ${y} cm /Im0 Do Q\n`;
      let ty = y - 22;
      const line = (font: string, size: number, text: string, gray = 0) => {
        c += `BT /${font} ${size} Tf ${gray} g ${M} ${ty} Td (${winAnsi(text)}) Tj ET\n`;
        ty -= size + 4;
      };
      line('F2', 13, `${sc.id}  ·  step ${st.n} of ${sc.steps.length}`);
      if (st.look) for (const l of wrap(st.look, 10, W - 2 * M)) ty > M + 12 && line('F1', 10, l, 0.4);
      for (const w of st.words) for (const l of wrap(w, 11, W - 2 * M)) ty > M + 12 && line('F1', 11, l);
      if (st.n === 1 && sc.notes) for (const l of wrap('Notes: ' + sc.notes, 9, W - 2 * M)) ty > M + 12 && line('F1', 9, l, 0.35);
      c += `BT /F1 8 Tf 0.5 g ${W - M - 20} 18 Td (${pageNo}) Tj ET\n`;
      const stream = add(`<< /Length ${c.length} >>\nstream\n${c}endstream`);
      kids.push(add(`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> /XObject << /Im0 ${img} 0 R >> >> /Contents ${stream} 0 R >>`));
    }
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pages} 0 R >>`;
  objs[pages - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  const parts: Uint8Array[] = [bytes('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')];
  const offsets: number[] = [];
  let at = parts[0].length;
  objs.forEach((o, i) => {
    offsets.push(at);
    const b = concat(bytes(`${i + 1} 0 obj\n`), typeof o === 'string' ? bytes(o) : o, bytes('\nendobj\n'));
    parts.push(b);
    at += b.length;
  });
  const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${at}\n%%EOF\n`;
  parts.push(bytes(xref));
  return concat(...parts);
}

function concat(...a: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0));
  let o = 0;
  for (const x of a) {
    out.set(x, o);
    o += x.length;
  }
  return out;
}
