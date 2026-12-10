// A talk folder on disk through the File System Access API, where the browser has it (Chromium).
import type { Files } from './files';

interface DirectoryPicker {
  showDirectoryPicker(o?: { mode?: 'read' | 'readwrite'; id?: string }): Promise<FileSystemDirectoryHandle>;
}
type Permissioned = FileSystemDirectoryHandle & {
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  values(): AsyncIterable<FileSystemHandle>;
};

export const hasFolders = (w: object = globalThis) => 'showDirectoryPicker' in w;

export const pickFolder = () => (globalThis as unknown as DirectoryPicker).showDirectoryPicker({ mode: 'readwrite', id: 'talk' });

/** Asks again for write access to a folder kept from an earlier session; only works from a click or key. */
export async function allowed(dir: FileSystemDirectoryHandle): Promise<boolean> {
  const d = dir as Permissioned;
  if ((await d.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
  return (await d.requestPermission({ mode: 'readwrite' })) === 'granted';
}

export async function readFolder(dir: FileSystemDirectoryHandle): Promise<Files> {
  const out: Files = {};
  async function walk(d: FileSystemDirectoryHandle, prefix: string) {
    for await (const h of (d as Permissioned).values()) {
      if (h.kind === 'file' && (prefix || h.name.toLowerCase().endsWith('.typ'))) out[prefix + h.name] = await (await (h as FileSystemFileHandle).getFile()).text();
      else if (h.kind === 'directory' && (prefix || h.name === '.powerprompt')) await walk(h as FileSystemDirectoryHandle, `${prefix}${h.name}/`);
    }
  }
  await walk(dir, '');
  return out;
}

/** Writes the files that differ from `before` (what this session last wrote or read there). */
export async function writeFolder(dir: FileSystemDirectoryHandle, files: Files, before: Files = {}): Promise<void> {
  for (const [path, text] of Object.entries(files)) {
    if (before[path] === text) continue;
    const parts = path.split('/');
    let d = dir;
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
    const w = await (await d.getFileHandle(parts[parts.length - 1], { create: true })).createWritable();
    await w.write(text);
    await w.close();
  }
}
