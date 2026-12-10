// The browser's own store: every talk saved here by name, and the talk last open (with its folder handle, where
// the browser has folder access), so a reload comes back to it.
import type { Files } from './files';

const DB = 'powerprompt';
const TALKS = 'talks';
const SESSION = 'session';

function open(idb: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = idb.open(DB, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore(TALKS);
      r.result.createObjectStore(SESSION);
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function req<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest, idb: IDBFactory): Promise<T> {
  return open(idb).then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const r = fn(tx.objectStore(store));
        tx.oncomplete = () => {
          db.close();
          resolve(r.result as T);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      }),
  );
}

export interface Session {
  files: Files;
  dirty: boolean;
  /** The folder the talk lives in, where the browser can keep one. */
  folder?: FileSystemDirectoryHandle;
  /** What the folder held at the last sync, so a reload tells changes made outside from changes made here. */
  synced?: Files;
}

export const browserStore = (idb: IDBFactory = indexedDB) => ({
  saveTalk: (name: string, files: Files) => req<void>(TALKS, 'readwrite', (s) => s.put(files, name), idb),
  loadTalk: (name: string) => req<Files | undefined>(TALKS, 'readonly', (s) => s.get(name), idb),
  talkNames: () => req<string[]>(TALKS, 'readonly', (s) => s.getAllKeys(), idb),
  saveSession: (v: Session) => req<void>(SESSION, 'readwrite', (s) => s.put(v, 'last'), idb),
  loadSession: () => req<Session | undefined>(SESSION, 'readonly', (s) => s.get('last'), idb),
});
