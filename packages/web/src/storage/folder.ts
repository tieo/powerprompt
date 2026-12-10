// A talk folder on disk through the File System Access API, where the browser has it (Chromium).
import type { Files } from './files';

interface DirectoryPicker {
  showDirectoryPicker(o?: { mode?: 'read' | 'readwrite'; id?: string }): Promise<FileSystemDirectoryHandle>;
}
type Permissioned = FileSystemDirectoryHandle & {
  queryPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission(o: { mode: 'readwrite' }): Promise<PermissionState>;
  values(): AsyncIterable<FileSystemHandle>;
  keys(): AsyncIterator<string>;
};

export const hasFolders = (w: object = globalThis) => 'showDirectoryPicker' in w;

export const pickFolder = () => (globalThis as unknown as DirectoryPicker).showDirectoryPicker({ mode: 'readwrite', id: 'talk' });

/** Whether the folder may be written now, without asking. */
export const permission = (dir: FileSystemDirectoryHandle) => (dir as Permissioned).queryPermission({ mode: 'readwrite' });

/** Asks again for write access to a folder kept from an earlier session; only works from a click or key. */
export async function allowed(dir: FileSystemDirectoryHandle): Promise<boolean> {
  const d = dir as Permissioned;
  if ((await d.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
  return (await d.requestPermission({ mode: 'readwrite' })) === 'granted';
}

/** Whether the folder itself is still there: any read of a moved or deleted folder fails with NotFoundError. */
export async function folderExists(dir: FileSystemDirectoryHandle): Promise<boolean> {
  try {
    await (dir as Permissioned).keys().next();
    return true;
  } catch (e) {
    if ((e as Error).name === 'NotFoundError') return false;
    throw e;
  }
}

/** When a file last changed and its size: two writes within one millisecond share a time, rarely a size too. */
export interface Stamp {
  modified: number;
  size: number;
}
export const sameStamp = (a: Stamp | null, b: Stamp | null) => !!a && !!b && a.modified === b.modified && a.size === b.size;

/** A file at the folder's top: its text and stamp, or null where there is none. */
export async function readTop(dir: FileSystemDirectoryHandle, name: string): Promise<({ text: string } & Stamp) | null> {
  let h: FileSystemFileHandle;
  try {
    h = await dir.getFileHandle(name);
  } catch (e) {
    if ((e as Error).name === 'NotFoundError' && (await folderExists(dir))) return null;
    throw e;
  }
  const f = await h.getFile();
  return { text: await f.text(), modified: f.lastModified, size: f.size };
}

/** A file's stamp at the folder's top, or null where there is none; reads no content. */
export async function stampTop(dir: FileSystemDirectoryHandle, name: string): Promise<Stamp | null> {
  try {
    const f = await (await dir.getFileHandle(name)).getFile();
    return { modified: f.lastModified, size: f.size };
  } catch (e) {
    if ((e as Error).name === 'NotFoundError' && (await folderExists(dir))) return null;
    throw e;
  }
}

interface Observer {
  observe(h: FileSystemHandle, o?: { recursive?: boolean }): Promise<void>;
  disconnect(): void;
}
type ObserverCtor = new (cb: (records: { type: string }[]) => void) => Observer;

/**
 * Calls `changed` when anything at the folder's top changes, where the browser reports file changes
 * (FileSystemObserver); answers null where it does not, so the caller polls. An `errored` record means the browser
 * stopped observing: `lost` is called and the caller polls from then on.
 */
export async function observe(dir: FileSystemDirectoryHandle, changed: () => void, lost: () => void): Promise<(() => void) | null> {
  const Ctor = (globalThis as unknown as { FileSystemObserver?: ObserverCtor }).FileSystemObserver;
  if (!Ctor) return null;
  const o = new Ctor((records) => (records.some((r) => r.type === 'errored') ? lost() : changed()));
  try {
    await o.observe(dir);
  } catch (e) {
    console.error('folder sync: the browser cannot observe the folder, polling instead', e);
    o.disconnect();
    return null;
  }
  return () => o.disconnect();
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

/** Writes the files that differ from `before` (what this session last wrote or read there), and removes a .typ at
 *  the top that `before` held and `files` no longer does (the talk was renamed), where it still holds what was
 *  written. Answers the paths written. */
export async function writeFolder(dir: FileSystemDirectoryHandle, files: Files, before: Files = {}): Promise<string[]> {
  const wrote: string[] = [];
  for (const [path, text] of Object.entries(files)) {
    if (before[path] === text) continue;
    const parts = path.split('/');
    let d = dir;
    for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true });
    const w = await (await d.getFileHandle(parts[parts.length - 1], { create: true })).createWritable();
    try {
      await w.write(text);
      await w.close();
    } catch (e) {
      // An unclosed writer leaves its swap file behind; the file itself keeps what it held.
      await w.abort().catch(() => undefined);
      throw e;
    }
    wrote.push(path);
  }
  for (const path of Object.keys(before)) {
    if (path in files || path.includes('/') || !path.toLowerCase().endsWith('.typ')) continue;
    const old = await readTop(dir, path);
    if (old && old.text === before[path]) await dir.removeEntry(path);
  }
  return wrote;
}
