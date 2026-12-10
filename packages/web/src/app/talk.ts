// Saving and opening talks: a folder on disk where the browser has folder access, else this browser's IndexedDB
// with zips to move a talk in and out. The talk last open comes back on reload.
import type { Store } from './store';
import { fromFiles, toFiles, type StoredTalk } from '../storage/files';
import { allowed, hasFolders, pickFolder, readFolder, writeFolder } from '../storage/folder';
import { browserStore } from '../storage/idb';
import { fromZip, toZip } from '../storage/zip';

export const EMPTY_TALK: StoredTalk = { name: 'Untitled talk', source: '', versions: {}, runs: [] };

export class Talks {
  private folder: FileSystemDirectoryHandle | null = null;
  /** What this session last wrote to or read from the folder, so a save writes only what changed. */
  private written: Record<string, string> = {};
  private idb = typeof indexedDB === 'undefined' ? null : browserStore();
  private mirror: ReturnType<typeof setTimeout> | null = null;

  constructor(private store: Store) {}

  /** The talk last open, if any; its folder needs a click before it can be written again. */
  async restore(): Promise<boolean> {
    const s = await this.idb?.loadSession().catch((e) => (console.error('no session', e), undefined));
    if (!s) return false;
    this.folder = s.folder ?? null;
    this.store.load(fromFiles(s.files), this.folder ? 'folder' : null, s.dirty);
    return true;
  }

  /** Keeps the talk in this browser as it is typed, so a reload loses nothing. */
  watch() {
    return this.store.subscribe(() => {
      if (this.mirror) clearTimeout(this.mirror);
      this.mirror = setTimeout(() => {
        const s = this.store.get();
        this.idb?.saveSession({ files: toFiles(this.store.stored()), dirty: s.dirty, folder: this.folder ?? undefined }).catch((e) => this.store.storageFailed(e));
      }, 1000);
    });
  }

  async save() {
    const t = this.store.stored();
    const files = toFiles(t);
    try {
      if (hasFolders()) {
        if (!this.folder) {
          this.folder = await pickFolder();
          this.written = {};
        }
        if (!(await allowed(this.folder))) throw new Error('no permission to write the folder');
        await writeFolder(this.folder, files, this.written);
        this.written = files;
        this.store.saved('folder');
      } else {
        await this.idb!.saveTalk(t.name, files);
        this.store.saved('browser');
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      this.store.storageFailed(e);
    }
  }

  /** Opens a talk folder (or, without folder access, a zip). */
  async open() {
    if (!hasFolders()) return this.importZip();
    try {
      const dir = await pickFolder();
      const files = await readFolder(dir);
      this.offer(fromFiles(files), () => {
        this.folder = dir;
        this.written = files;
      });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') this.store.storageFailed(e);
    }
  }

  /** An empty talk, or the one given (the example), not linked to any folder. */
  newTalk(t: StoredTalk = EMPTY_TALK) {
    this.offer(t, () => {
      this.folder = null;
      this.written = {};
    });
  }

  importZip() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip,application/zip';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        this.offer(fromZip(new Uint8Array(await f.arrayBuffer())), () => (this.folder = null));
      } catch (e) {
        this.store.storageFailed(e);
      }
    };
    input.click();
  }

  exportZip() {
    const t = this.store.stored();
    const url = URL.createObjectURL(new Blob([toZip(t) as BlobPart], { type: 'application/zip' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${t.name}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  /** A .typ file dropped on the window opens as a new talk. */
  async drop(file: File) {
    const source = await file.text();
    this.offer({ name: file.name.replace(/\.typ$/i, ''), source, versions: {}, runs: [] }, () => {
      this.folder = null;
      this.written = {};
    });
  }

  private next: (() => void) | null = null;

  /** Loads a talk, asking first when the open one has unsaved changes. */
  private offer(t: StoredTalk, then: () => void) {
    if (this.store.get().dirty) {
      this.next = then;
      this.store.ask(t);
      return;
    }
    then();
    this.store.load(t, null);
  }

  /** The answer to that question: discard the changes, save them first, or keep the open talk. */
  async answer(choice: 'discard' | 'save' | 'keep') {
    const t = this.store.get().pending;
    if (!t || choice === 'keep') return this.store.dismissPending();
    if (choice === 'save') {
      await this.save();
      if (this.store.get().dirty) return;
    }
    this.next?.();
    this.next = null;
    this.store.load(t, null);
  }
}
