// The messages between the VS Code extension (packages/vscode) and the client in its webview. The extension owns the
// document, the files beside it, VS Code's settings store and its language models; the webview owns the preview.
import type { ChatAnswer, ChatRequest } from '../generate/endpoint';
import type { HostModels } from './index';

/** Files of the talk's `.powerprompt/` folder by path below the talk's folder; null deletes one. */
export type TalkFiles = Record<string, string | null>;

export type ToWebview =
  /** Everything the preview needs to start; answers `ready`. */
  | {
      type: 'init';
      /** The talk's name: the file name without .typ. */
      name: string;
      source: string;
      /** The cursor of the text editor on the talk, as an offset; null without one. */
      cursor: number | null;
      dirty: boolean;
      /** The `.powerprompt/` files beside the talk, as they are on disk. */
      files: Record<string, string>;
      /** The client's settings keys as VS Code's global state holds them. */
      settings: Record<string, string>;
      /** The player's frame as a URL; null: the frame is srcdoc, the only way a webview's frame can load it. */
      frameUrl: string | null;
      /** `script`: the talk edited in the UI beside the preview; `preview`: only the preview, beside VS Code's text editor. */
      layout?: 'script' | 'preview';
    }
  /** The document changed (typing, undo, a git checkout); `cursor` where a text editor on it has one. */
  | { type: 'source'; source: string; cursor: number | null; dirty: boolean }
  /** The text editor's cursor or selection start moved. */
  | { type: 'cursor'; offset: number }
  /** The document was saved or reverted. */
  | { type: 'dirty'; dirty: boolean }
  | { type: 'models'; models: Omit<HostModels, 'name' | 'pricing'> }
  | { type: 'chat-answer'; id: number; answer: ChatAnswer }
  | { type: 'chat-error'; id: number; message: string }
  /** A write of `.powerprompt/` files failed. */
  | { type: 'store-error'; message: string };

export type FromWebview =
  | { type: 'ready' }
  /** Reload from the page that shows the preview did not start. */
  | { type: 'reload' }
  /** Move the text editor's cursor to the offset and reveal it. */
  | { type: 'move'; offset: number }
  | { type: 'command'; command: 'undo' | 'redo' | 'save' | 'find' }
  /** The script changed the talk: the document's whole new text, applied as one edit. */
  | { type: 'edit'; source: string }
  /** Text in the script's Text / UI switch: the talk reopens in VS Code's text editor with the preview beside it. */
  | { type: 'edit-as-text' }
  /** A model run starting, with its cause, for the extension's log. */
  | { type: 'run'; scene: string; way: 'patch' | 'redesign'; model: string; why?: string }
  | { type: 'run-end'; scene: string; ms: number; model: string; error?: string }
  /** A console error or warning of the preview. */
  | { type: 'console'; level: 'error' | 'warn'; message: string }
  /** The preview's state in brief, as JSON, whenever it changed. */
  | { type: 'state'; json: string }
  | { type: 'store'; files: TalkFiles }
  | { type: 'setting'; key: string; value: string }
  | { type: 'models-refresh' }
  | { type: 'chat'; id: number; req: ChatRequest; timeoutMs: number }
  | { type: 'chat-cancel'; id: number }
  /** Something failed in the webview: shown there, and logged in the extension's output. */
  | { type: 'error'; message: string };
