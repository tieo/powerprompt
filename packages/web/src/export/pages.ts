// The reel as pages people read: a self-contained HTML documentation page, and the same content as Confluence storage
// format with its pictures as attachments, written to a zip a person imports by hand or the extension uploads.
import { zipSync, strToU8 } from 'fflate';
import type { Reel } from './reel';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'talk';
const picName = (scene: number, step: number) => `s${scene + 1}-${step}.jpg`;

/** One page: the talk's name, then each scene with its steps as a reel (picture beside its explanation). */
export function documentationHtml(reel: Reel): string {
  const scenes = reel.scenes
    .map(
      (s, i) => `<section><h2>${i + 1}. ${esc(s.id)}</h2>${s.look ? `<p class="look">${esc(s.look)}</p>` : ''}
${s.steps.map((st) => `<figure><img src="data:image/jpeg;base64,${st.jpeg}" width="${reel.width}" height="${reel.height}" alt="${esc(st.words.join(' ') || s.id)}"><figcaption><b>Step ${st.n} of ${s.steps.length}</b>${st.look ? `<span class="look">${esc(st.look)}</span>` : ''}${st.words.map((w) => `<p>${esc(w)}</p>`).join('')}</figcaption></figure>`).join('\n')}
${s.notes ? `<aside><b>Notes</b><p>${esc(s.notes)}</p></aside>` : ''}</section>`,
    )
    .join('\n');
  return `<!doctype html><html lang="${esc(reel.lang ?? 'en')}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(reel.name)}</title><style>
body{margin:0;background:#fff;color:#1a1d21;font:16px/1.5 system-ui,sans-serif}main{max-width:1100px;margin:0 auto;padding:32px 20px}
h1{font-size:28px;margin:0 0 4px}h2{font-size:20px;margin:36px 0 8px;border-top:1px solid #d8dce1;padding-top:16px}
figure{display:flex;gap:20px;align-items:flex-start;margin:14px 0;flex-wrap:wrap}img{max-width:100%;height:auto;border:1px solid #d8dce1;border-radius:6px}
figcaption{flex:1 1 240px;min-width:0}figcaption p{margin:4px 0}.look{display:block;color:#5a6270;font-size:14px;margin:2px 0}
aside{background:#f4f5f7;border-radius:6px;padding:8px 14px;margin:10px 0}aside p{margin:2px 0}
</style></head><body><main><h1>${esc(reel.name)}</h1>${reel.look ? `<p class="look">${esc(reel.look)}</p>` : ''}${scenes}</main></body></html>`;
}

/** The page in Confluence storage format: headings, each step's picture as an attachment, its words under it. */
export function confluenceStorage(reel: Reel): string {
  return reel.scenes
    .map(
      (s, i) =>
        `<h2>${i + 1}. ${esc(s.id)}</h2>${s.look ? `<p><em>${esc(s.look)}</em></p>` : ''}` +
        s.steps
          .map((st) => `<p><strong>Step ${st.n} of ${s.steps.length}</strong>${st.look ? ` <em>${esc(st.look)}</em>` : ''}</p><p><ac:image ac:width="${reel.width}"><ri:attachment ri:filename="${picName(i, st.n)}" /></ac:image></p>${st.words.map((w) => `<p>${esc(w)}</p>`).join('')}`)
          .join('') +
        (s.notes ? `<ac:structured-macro ac:name="info"><ac:rich-text-body><p>${esc(s.notes)}</p></ac:rich-text-body></ac:structured-macro>` : ''),
    )
    .join('');
}

/** What an upload to Confluence sends: the storage body and each picture as a file of the page. */
export function confluenceParts(reel: Reel): { body: string; attachments: { name: string; jpeg: string }[] } {
  return { body: confluenceStorage(reel), attachments: reel.scenes.flatMap((s, i) => s.steps.map((st) => ({ name: picName(i, st.n), jpeg: st.jpeg }))) };
}

/** The import file: `<name>.storage.html` (the page's storage format) and `attachments/` (its pictures), zipped. */
export function confluenceZip(reel: Reel): Uint8Array {
  const { body, attachments } = confluenceParts(reel);
  const files: Record<string, Uint8Array> = { [`${slug(reel.name)}.storage.html`]: strToU8(body) };
  for (const a of attachments) files[`attachments/${a.name}`] = Uint8Array.from(atob(a.jpeg), (c) => c.charCodeAt(0));
  return zipSync(files, { level: 0 });
}
