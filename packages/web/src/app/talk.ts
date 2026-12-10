// Saving and opening talks: a folder on disk where the browser has folder access, else this browser's IndexedDB
// with zips to move a talk in and out. The talk last open comes back on reload.
// A talk with a folder stays synced with it both ways: every change is written there about 1 s after the last one,
// and <name>.typ changed outside reaches the editor (FileSystemObserver where the browser has it, else a check every
// 2 s while the tab shows). What a read of the file means is decided in model/sync.ts.
import type { AppState, Store } from './store';
import { fromFiles, toFiles, type Files, type StoredTalk } from '../storage/files';
import { allowed, folderExists, hasFolders, observe, permission, pickFolder, readFolder, readTop, sameStamp, stampTop, writeFolder, type Stamp } from '../storage/folder';
import { browserStore } from '../storage/idb';
import { fromZip, toZip } from '../storage/zip';
import { changedLines, failureOf, reconcile, type Failure, type FolderLink } from '../model/sync';

export const EMPTY_TALK: StoredTalk = { name: 'Untitled talk', source: '', versions: {}, runs: [] };

/** How long after the last change the folder is written. */
export const WRITE_AFTER_MS = 1000;
/** How often <name>.typ is checked for outside changes where the browser does not report them. */
export const POLL_MS = 2000;
/** How long <name>.typ must stay unchanged before its text is taken: an editor that writes in steps (empty first,
 *  then the text) shows its steps in between. */
export const SETTLE_MS = 150;

type Stored = Pick<AppState, 'source' | 'versions' | 'runs' | 'name'>;
const sameStored = (a: Stored | null, b: Stored) => !!a && a.source === b.source && a.versions === b.versions && a.runs === b.runs && a.name === b.name;

export class Talks {
  private folder: FileSystemDirectoryHandle | null = null;
  /** What the folder held at the last sync (written or read), so a write writes only what changed and a read tells
   *  changes made outside from changes made here. */
  private written: Files = {};
  /** The talk's state the folder last matched; a change of it is a change to write. */
  private wroteAs: Stored | null = null;
  /** The last state seen by the subscription, so cursor moves and the like are not taken for changes. */
  private seenAs: Stored | null = null;
  /** <name>.typ's stamp at the last read, so a poll reads the content only when it changed. */
  private seen: Stamp | null = null;
  private idb = typeof indexedDB === 'undefined' ? null : browserStore();
  private mirror: ReturnType<typeof setTimeout> | null = null;
  private pending: ReturnType<typeof setTimeout> | null = null;
  private poller: ReturnType<typeof setInterval> | null = null;
  private unobserve: (() => void) | null = null;
  private onVisible: (() => void) | null = null;
  /** A check queued and not started yet, and whether the browser reported the change it is for. */
  private waiting: Promise<void> | null = null;
  private reported = false;
  /** Folder work runs one piece at a time, so a check never reads between a write and its record. */
  private queue: Promise<void> = Promise.resolve();

  constructor(private store: Store) {}

  /** The talk last open, if any. Its folder comes back too: synced at once where the browser still allows it, else
   *  waiting for the click that allows it again. */
  async restore(): Promise<boolean> {
    const s = await this.idb?.loadSession().catch((e) => (console.error('no session', e), undefined));
    if (!s) return false;
    this.store.load(fromFiles(s.files), s.folder ? 'folder' : null, s.dirty);
    if (s.folder && hasFolders()) {
      this.attach(s.folder, s.synced ?? {}, 'reconnect');
      const dir = s.folder;
      void this.serial(async () => {
        const p = await permission(dir).catch((e) => (console.error('folder sync: permission query failed', e), 'prompt' as PermissionState));
        if (this.folder !== dir) return;
        if (p === 'granted') await this.connect();
        else if (p === 'denied') this.fail('denied');
      });
    }
    return true;
  }

  /** Keeps the talk in this browser as it is typed, so a reload loses nothing, and schedules the folder's writes. */
  watch() {
    return this.store.subscribe(() => {
      if (this.mirror) clearTimeout(this.mirror);
      this.mirror = setTimeout(() => {
        const s = this.store.get();
        this.idb
          ?.saveSession({ files: toFiles(this.store.stored()), dirty: s.dirty, folder: this.folder ?? undefined, synced: this.folder ? this.written : undefined })
          .catch((e) => this.store.storageFailed(e));
      }, 1000);
      this.changed();
    });
  }

  /** A change of the talk while it has a folder: writing at once, written once changes stop for WRITE_AFTER_MS. */
  private changed() {
    const s = this.store.get();
    if (!this.folder || !s.link || sameStored(this.seenAs, s)) return;
    this.seenAs = { source: s.source, versions: s.versions, runs: s.runs, name: s.name };
    if (s.link.phase !== 'synced' && s.link.phase !== 'writing') return;
    // Back to what the folder holds (an undo, or the file's own text taken in): nothing to write.
    const w = this.wroteAs;
    if (w && s.source === this.written[`${s.name}.typ`] && s.versions === w.versions && s.runs === w.runs && s.name === w.name) {
      if (this.pending) clearTimeout(this.pending);
      this.pending = null;
      if (s.dirty) this.store.saved('folder');
      if (s.link.phase !== 'synced') this.phase('synced');
      return;
    }
    if (s.link.phase === 'synced') this.phase('writing');
    if (this.pending) clearTimeout(this.pending);
    this.pending = setTimeout(() => {
      this.pending = null;
      void this.serial(() => this.write());
    }, WRITE_AFTER_MS);
  }

  /** Ctrl+S: writes now; links a folder first where there is none; allows the folder again where it waits for that. */
  async save() {
    if (!hasFolders()) {
      const t = this.store.stored();
      try {
        await this.idb!.saveTalk(t.name, toFiles(t));
        this.store.saved('browser');
      } catch (e) {
        this.store.storageFailed(e);
      }
      return;
    }
    const link = this.store.get().link;
    if (!this.folder || !link) return this.chooseFolder();
    if (link.phase === 'reconnect') return this.reconnect();
    if (link.phase === 'conflict') return this.store.open('link');
    if (link.phase === 'failed') return this.retry();
    if (this.pending) clearTimeout(this.pending);
    this.pending = null;
    await this.serial(() => this.write());
  }

  /** Picks a folder and moves the link there; the whole talk is written to it. A picker closed changes nothing. */
  async chooseFolder() {
    let dir: FileSystemDirectoryHandle;
    try {
      dir = await pickFolder();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') this.store.storageFailed(e);
      return;
    }
    this.detach();
    this.attach(dir, {}, 'writing');
    await this.serial(() => this.connect());
  }

  /** The talk stays in this browser only. */
  unlink() {
    this.detach();
    this.store.close();
  }

  /** Allows the folder again (a click or key: the browser asks), then syncs. */
  async reconnect() {
    const dir = this.folder;
    if (!dir) return;
    let ok: boolean;
    try {
      ok = await allowed(dir);
    } catch (e) {
      return this.failed(e);
    }
    if (this.folder !== dir) return;
    if (!ok) return this.fail('denied');
    this.store.close();
    await this.serial(() => this.connect());
  }

  /** After a failure: a deleted <name>.typ is written again from the editor; anything else is allowed and synced again. */
  async retry() {
    const link = this.store.get().link;
    if (!this.folder || !link) return;
    if (link.failure === 'file-gone') {
      delete this.written[`${this.store.get().name}.typ`];
      this.phase('writing');
      this.store.close();
      await this.serial(() => this.connect());
      return;
    }
    await this.reconnect();
  }

  /** Ends a conflict: the editor takes the file's text, or the file takes the editor's. */
  async resolve(keep: 'file' | 'editor') {
    this.store.close();
    await this.serial(async () => {
      const dir = this.folder;
      if (!dir || this.store.get().link?.phase !== 'conflict') return;
      const typ = `${this.store.get().name}.typ`;
      try {
        const file = await readTop(dir, typ);
        if (!file) return this.fail('file-gone');
        this.seen = file;
        this.written[typ] = file.text;
        this.phase('writing');
        if (keep === 'file') this.take(file.text);
        else await this.write();
      } catch (e) {
        this.failed(e);
      }
    });
  }

  // ---- the folder ----

  private serial(fn: () => Promise<void>): Promise<void> {
    const p = this.queue.then(fn);
    this.queue = p.catch((e) => console.error('folder sync', e));
    return p;
  }

  private attach(dir: FileSystemDirectoryHandle, written: Files, phase: FolderLink['phase']) {
    this.folder = dir;
    this.written = { ...written };
    this.wroteAs = null;
    this.seenAs = null;
    this.seen = null;
    this.store.setLink({ folder: dir.name, phase, at: null });
  }

  private detach() {
    this.stopWatching();
    if (this.pending) clearTimeout(this.pending);
    this.pending = null;
    this.folder = null;
    this.written = {};
    this.wroteAs = null;
    this.seen = null;
    if (this.store.get().link) this.store.setLink(null);
  }

  private phase(phase: FolderLink['phase'], extra: Partial<FolderLink> = {}) {
    const l = this.store.get().link;
    if (!l) return;
    this.store.setLink({ folder: l.folder, at: l.at, phase, ...extra });
  }

  /** Syncs once (compare, then write), then follows <name>.typ for outside changes. */
  private async connect() {
    this.phase('writing');
    await this.write();
    const l = this.store.get().link;
    if (l && l.phase !== 'failed' && l.phase !== 'reconnect') await this.startWatching();
  }

  /** Compares <name>.typ with the editor, then writes every file that changed; an outside change of the file is
   *  never written over: the editor takes it, or the two show as a conflict. */
  private async write(): Promise<void> {
    const dir = this.folder;
    const l = this.store.get().link;
    if (!dir || !l || (l.phase !== 'synced' && l.phase !== 'writing')) return;
    const at = this.store.get();
    const typ = `${at.name}.typ`;
    try {
      const file = await readTop(dir, typ);
      const base = this.written[typ];
      if (!file && base !== undefined) return this.fail('file-gone');
      if (file) {
        this.seen = file;
        const r = reconcile(base, at.source, file.text);
        if (r === 'conflict') return this.conflict(base ?? '', at.source, file.text);
        if (r === 'take') return this.take(file.text);
        if (r === 'same') this.written[typ] = file.text;
      }
      // Typed while the file was read: compared again against the newer text.
      if (this.store.get().source !== at.source || this.store.get().name !== at.name) return this.write();
      const now = this.store.get();
      const files = toFiles(this.store.stored());
      const wrote = await writeFolder(dir, files, this.written);
      if (this.folder !== dir) return;
      this.written = files;
      this.wroteAs = { source: now.source, versions: now.versions, runs: now.runs, name: now.name };
      if (wrote.includes(typ)) this.seen = await stampTop(dir, typ);
      this.store.saved('folder', now);
      this.phase(sameStored(this.wroteAs, this.store.get()) ? 'synced' : 'writing', { at: Date.now() });
    } catch (e) {
      this.failed(e);
    }
  }

  /** An outside change: reads <name>.typ where its stamp moved (on every change the browser reports, and always while
   *  in conflict) once it has stayed unchanged for SETTLE_MS, and decides. A deleted file is looked for again: an
   *  editor that saves by deleting and writing anew brings it back at once, and a file brought back (or its folder
   *  gone) moves the state on. */
  private check(reported = false): Promise<void> {
    // A burst of reports (a write in steps) waits as one check, which starts after the burst's last step.
    this.reported ||= reported;
    if (this.waiting) return this.waiting;
    return (this.waiting = this.serial(async () => {
      this.waiting = null;
      reported = this.reported;
      this.reported = false;
      const dir = this.folder;
      const l = this.store.get().link;
      const gone = l?.phase === 'failed' && l.failure === 'file-gone';
      if (!dir || !l || (l.phase !== 'synced' && l.phase !== 'writing' && l.phase !== 'conflict' && !gone)) return;
      const typ = `${this.store.get().name}.typ`;
      try {
        let m = await stampTop(dir, typ);
        if (!reported && !gone && l.phase !== 'conflict' && sameStamp(m, this.seen)) return;
        // Settled: unchanged over SETTLE_MS, or gone over it. A file still changing after a second is taken as it is.
        for (let i = 0; i < 8; i++) {
          await new Promise((r) => setTimeout(r, SETTLE_MS));
          const again = await stampTop(dir, typ);
          if ((again === null && m === null) || sameStamp(again, m)) break;
          m = again;
        }
        if (this.folder !== dir) return;
        if (m === null) return this.written[typ] !== undefined && !gone ? this.fail('file-gone') : undefined;
        const file = await readTop(dir, typ);
        if (!file) return;
        this.seen = file;
        const s = this.store.get();
        if (gone) this.phase('writing');
        const base = this.written[typ];
        const r = reconcile(base, s.source, file.text);
        if (r === 'conflict') return this.conflict(base ?? '', s.source, file.text);
        if (r === 'take') return this.take(file.text);
        if (r === 'same') this.written[typ] = file.text;
        if (l.phase === 'conflict' || gone) {
          // Resolved outside: the file holds the editor's text again, or what was last synced.
          this.phase('writing');
          await this.write();
        }
      } catch (e) {
        await this.failed(e);
      }
    }));
  }

  /** The editor takes the file's text as one edit: the cursor keeps its place and undo brings the text before back. */
  private take(text: string) {
    const s = this.store.get();
    this.written[`${s.name}.typ`] = text;
    if (s.link?.phase === 'conflict') this.phase('writing');
    if (this.store.editor) this.store.editor.replace(text);
    else this.store.edit(text, Math.min(s.cursor, text.length));
  }

  private conflict(base: string, editor: string, file: string) {
    this.phase('conflict', { conflict: { file: changedLines(base, file), editor: changedLines(base, editor) } });
  }

  /** A failure the code found itself (a file gone, a permission refused). */
  private fail(failure: Failure, message?: string) {
    console.error(`folder sync: ${failure}`, this.store.get().link?.folder, message ?? '');
    // A deleted file is still looked for, every POLL_MS too: a browser that reports changes may report none once
    // the folder itself is gone.
    if (failure !== 'file-gone') this.stopWatching();
    else if (!this.poller) this.poller = setInterval(() => document.visibilityState === 'visible' && void this.check(), POLL_MS);
    this.phase('failed', { failure, message });
  }

  /** A failure the browser reported; a NotFoundError is the folder gone where the folder no longer reads. */
  private async failed(e: unknown) {
    console.error('folder sync', e);
    let { failure, message } = failureOf(e);
    if (failure === 'file-gone' && this.folder && !(await folderExists(this.folder).catch(() => false))) failure = 'folder-gone';
    this.stopWatching();
    this.phase('failed', { failure, message });
  }

  private async startWatching() {
    this.stopWatching();
    const dir = this.folder!;
    const tick = () => document.visibilityState === 'visible' && void this.check();
    const poll = () => {
      if (!this.poller) this.poller = setInterval(tick, POLL_MS);
    };
    this.onVisible = tick;
    document.addEventListener('visibilitychange', tick);
    this.unobserve = await observe(
      dir,
      () => void this.check(true),
      () => {
        console.error('folder sync: the browser stopped reporting changes of the folder, polling instead');
        poll();
      },
    );
    if (!this.unobserve) poll();
  }

  private stopWatching() {
    this.unobserve?.();
    this.unobserve = null;
    if (this.poller) clearInterval(this.poller);
    this.poller = null;
    if (this.onVisible) document.removeEventListener('visibilitychange', this.onVisible);
    this.onVisible = null;
  }

  /** Opens a talk folder (or, without folder access, a zip). */
  async open() {
    if (!hasFolders()) return this.importZip();
    try {
      const dir = await pickFolder();
      const files = await readFolder(dir);
      this.offer(fromFiles(files), () => {
        this.attach(dir, files, 'synced');
        const s = this.store.get();
        this.wroteAs = { source: s.source, versions: s.versions, runs: s.runs, name: s.name };
        this.store.saved('folder');
        this.phase('synced', { at: Date.now() });
        void this.serial(() => this.connect());
      });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') this.store.storageFailed(e);
    }
  }

  /** An empty talk, or the one given (the example), not linked to any folder. */
  newTalk(t: StoredTalk = EMPTY_TALK) {
    this.offer(t);
  }

  importZip() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip,application/zip';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        this.offer(fromZip(new Uint8Array(await f.arrayBuffer())));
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
    this.offer({ name: file.name.replace(/\.typ$/i, ''), source, versions: {}, runs: [] });
  }

  private next: (() => void) | null = null;

  /** Loads a talk, asking first when the open one has unsaved changes. The open talk's folder is let go before the
   *  new talk loads, so nothing of the new talk is written there; `then` runs once it is loaded. */
  private offer(t: StoredTalk, then?: () => void) {
    if (this.store.get().dirty) {
      this.next = then ?? null;
      this.store.ask(t);
      return;
    }
    this.detach();
    this.store.load(t, null);
    then?.();
  }

  /** The answer to that question: discard the changes, save them first, or keep the open talk. */
  async answer(choice: 'discard' | 'save' | 'keep') {
    const t = this.store.get().pending;
    if (!t || choice === 'keep') return this.store.dismissPending();
    if (choice === 'save') {
      await this.save();
      if (this.store.get().dirty) return;
    }
    this.detach();
    this.store.load(t, null);
    this.next?.();
    this.next = null;
  }
}
