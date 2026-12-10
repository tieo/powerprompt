// Import and export of a talk folder as a zip, for browsers without folder access.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { fromFiles, toFiles, type Files, type StoredTalk } from './files';

export function toZip(t: StoredTalk): Uint8Array {
  const files = toFiles(t);
  return zipSync(Object.fromEntries(Object.entries(files).map(([p, s]) => [`${t.name}/${p}`, strToU8(s)])));
}

/** A zip of a talk folder, with or without the folder itself at its top. */
export function fromZip(bytes: Uint8Array): StoredTalk {
  const raw = unzipSync(bytes);
  const paths = Object.keys(raw).filter((p) => !p.endsWith('/'));
  const top = paths.every((p) => p.includes('/')) && new Set(paths.map((p) => p.split('/')[0])).size === 1 ? paths[0].split('/')[0] + '/' : '';
  const files: Files = {};
  for (const p of paths) files[p.slice(top.length)] = strFromU8(raw[p]);
  return fromFiles(files);
}
