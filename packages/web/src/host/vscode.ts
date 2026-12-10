// The client's side of the VS Code host: messages to and from the extension (host/protocol.ts), the models VS Code
// offers as a model source, VS Code's global state as the settings store, and the text editor as the EditorApi.
import type { EditorApi } from '../app/store';
import { EndpointError, type ChatAnswer } from '../generate/endpoint';
import type { ModelSource } from './index';
import type { FromWebview, ToWebview } from './protocol';

interface VsCodeApi {
  postMessage(m: unknown): void;
}
declare function acquireVsCodeApi(): VsCodeApi;

/** Messages from the extension carry this key, which tells them from the player frames' own messages. */
export const CHANNEL = 'powerprompt';

export class Bridge {
  private api: VsCodeApi = acquireVsCodeApi();
  private handlers = new Set<(m: ToWebview) => void>();
  private chats = new Map<number, { resolve: (a: ChatAnswer) => void; reject: (e: unknown) => void }>();
  private nextId = 1;

  constructor() {
    window.addEventListener('message', (e) => {
      const m = (e.data as { [CHANNEL]?: ToWebview } | null)?.[CHANNEL];
      if (!m || typeof m.type !== 'string') return;
      if (m.type === 'chat-answer' || m.type === 'chat-error') {
        const c = this.chats.get(m.id);
        this.chats.delete(m.id);
        if (m.type === 'chat-answer') c?.resolve(m.answer);
        else c?.reject(new EndpointError(m.message));
        return;
      }
      for (const h of this.handlers) h(m);
    });
  }

  post(m: FromWebview) {
    this.api.postMessage(m);
  }

  on(h: (m: ToWebview) => void) {
    this.handlers.add(h);
    return () => this.handlers.delete(h);
  }

  /** The first message of a type, after asking for it with `ask`. */
  next<T extends ToWebview['type']>(type: T, ask?: FromWebview): Promise<Extract<ToWebview, { type: T }>> {
    return new Promise((resolve) => {
      const off = this.on((m) => {
        if (m.type !== type) return;
        off();
        resolve(m as Extract<ToWebview, { type: T }>);
      });
      if (ask) this.post(ask);
    });
  }

  /** The models VS Code offers, answered by the extension through vscode.lm. A seat pays for them. */
  source(models: () => { state: string; models: string[]; message?: string }): ModelSource {
    return {
      name: 'VS Code',
      pricing: 'included',
      list: async (signal) => {
        let m = models();
        if (m.state === 'listing') m = (await Promise.race([this.next('models'), aborted(signal)])).models;
        if (m.state === 'failed') throw new EndpointError(m.message ?? 'no answer');
        return m.models;
      },
      chat: (req, signal, timeoutMs) =>
        new Promise<ChatAnswer>((resolve, reject) => {
          const id = this.nextId++;
          const end = () => {
            clearTimeout(timer);
            signal.removeEventListener('abort', abort);
            this.chats.delete(id);
          };
          const abort = () => {
            end();
            this.post({ type: 'chat-cancel', id });
            reject(signal.reason ?? new DOMException('cancelled', 'AbortError'));
          };
          const timer = setTimeout(() => {
            end();
            this.post({ type: 'chat-cancel', id });
            reject(new EndpointError(`no answer within ${Math.round(timeoutMs / 1000)} s`));
          }, timeoutMs);
          if (signal.aborted) return abort();
          signal.addEventListener('abort', abort);
          this.chats.set(id, {
            resolve: (a) => (end(), resolve(a)),
            reject: (e) => (end(), reject(e)),
          });
          this.post({ type: 'chat', id, req, timeoutMs });
        }),
      cost: () => 0,
    };
  }

  /** VS Code's text editor on the talk: the preview moves its cursor; undo, redo, find and save act on it. */
  editor(): EditorApi {
    return {
      moveCursor: (offset) => this.post({ type: 'move', offset }),
      // A new talk is a file VS Code opens; the script's edits go to the document as edits.
      setText: () => {},
      replace: (source) => this.post({ type: 'edit', source }),
      undo: () => this.post({ type: 'command', command: 'undo' }),
      redo: () => this.post({ type: 'command', command: 'redo' }),
      find: () => this.post({ type: 'command', command: 'find' }),
      focus: () => {},
      save: () => this.post({ type: 'command', command: 'save' }),
    };
  }

  /** A synchronous settings store over VS Code's global state: read from the copy `init` brought, written through. */
  storage(initial: Record<string, string>): Pick<Storage, 'getItem' | 'setItem'> {
    const kv = new Map(Object.entries(initial));
    return {
      getItem: (k) => kv.get(k) ?? null,
      setItem: (k, v) => {
        if (kv.get(k) === v) return;
        kv.set(k, v);
        this.post({ type: 'setting', key: k, value: v });
      },
    };
  }
}

const aborted = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    if (signal.aborted) reject(signal.reason);
    signal.addEventListener('abort', () => reject(signal.reason));
  });
