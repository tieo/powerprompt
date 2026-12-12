// The preview of a talk: a custom editor on the same TextDocument VS Code's text editor holds, so undo, git, dirty
// state and save stay VS Code's. Its webview runs the web client's preview (packages/web/src/vscode.tsx); this side
// hands it the document, the cursor, the .powerprompt files beside the talk, the settings and the models.
import { createHash } from 'node:crypto';
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import * as vscode from 'vscode';
import type { FromWebview, ToWebview } from '../../web/src/host/protocol';
import { chat, messageOf, type Models } from './lm';

export const VIEW_TYPE = 'powerprompt.preview';
/** The talk edited in the script (UI) beside its preview, in place of VS Code's text editor. */
export const SCRIPT_TYPE = 'powerprompt.script';
/** Settings keys the client keeps are stored in VS Code's global state under this prefix. */
const SETTING = 'client:';
/** How long the webview's script may take to answer before the preview shows that it did not start. */
const BOOT_MS = 10_000;

export class PreviewProvider implements vscode.CustomTextEditorProvider {
  /** The open previews per document, for the command that shows a preview already open. */
  readonly panels = new Map<string, vscode.WebviewPanel>();

  constructor(
    private context: vscode.ExtensionContext,
    private models: Models,
    private log: vscode.LogOutputChannel,
    /** `script`: the script beside the preview; `preview`: the preview alone. */
    private layout: 'script' | 'preview' = 'preview',
  ) {}

  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): void {
    const key = document.uri.toString();
    this.panels.set(key, panel);
    const media = vscode.Uri.joinPath(this.context.extensionUri, 'media');
    const webview = panel.webview;
    webview.options = { enableScripts: true, localResourceRoots: [media] };
    const subs: vscode.Disposable[] = [];
    const chats = new Map<number, vscode.CancellationTokenSource>();
    const post = (m: ToWebview) => void webview.postMessage({ powerprompt: m });
    let ready = false;
    let boot: ReturnType<typeof setTimeout> | undefined;

    const readFiles = () => readTalkFiles(document.uri).catch((e) => {
      this.log.error(`${document.uri.fsPath}: .powerprompt not read: ${messageOf(e)}`);
      return {};
    });
    let opening: ReturnType<typeof readFiles> | undefined;
    const load = async () => {
      // Read the scene results while the webview loads its modules.
      opening = readFiles();
      ready = false;
      clearTimeout(boot);
      try {
        webview.html = await page(webview, media);
      } catch (e) {
        return fail(`the preview's page is missing from the extension: ${messageOf(e)}`);
      }
      boot = setTimeout(() => !ready && fail(`the preview did not start within ${BOOT_MS / 1000} s`), BOOT_MS);
    };
    const fail = (message: string) => {
      this.log.error(`${document.uri.fsPath}: ${message}`);
      webview.html = failedPage(message);
    };

    const cursor = (): number | null => {
      const ed = vscode.window.visibleTextEditors.find((e) => e.document === document);
      return ed ? document.offsetAt(ed.selection.start) : null;
    };

    subs.push(
      webview.onDidReceiveMessage(async (m: FromWebview) => {
        switch (m.type) {
          case 'ready': {
            ready = true;
            clearTimeout(boot);
            // Capture source and selection together after I/O: edits made before init have no listener yet.
            const files = await (opening ?? readFiles());
            opening = undefined;
            post({
              type: 'init',
              name: talkName(document.uri),
              source: document.getText(),
              cursor: cursor(),
              dirty: document.isDirty,
              files,
              settings: this.settings(),
              // A frame's navigation never reaches the webview's resource loader, so the frame is srcdoc.
              frameUrl: null,
              layout: this.layout,
            });
            post({ type: 'models', models: this.models.state });
            return;
          }
          case 'reload':
            return void load();
          case 'move': {
            const pos = document.positionAt(m.offset);
            for (const ed of vscode.window.visibleTextEditors.filter((e) => e.document === document)) {
              ed.selection = new vscode.Selection(pos, pos);
              ed.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenterIfOutsideViewport);
            }
            return;
          }
          case 'command':
            if (m.command === 'save') return void document.save();
            if (m.command === 'find') {
              const ed = vscode.window.visibleTextEditors.find((e) => e.document === document);
              await vscode.window.showTextDocument(document, { viewColumn: ed?.viewColumn ?? vscode.ViewColumn.One });
              return void vscode.commands.executeCommand('actions.find');
            }
            return void vscode.commands.executeCommand(m.command);
          case 'edit': {
            if (m.source === document.getText()) return;
            // One edit over the part that changed, so VS Code's undo steps and the text editor's cursor stay sensible.
            const old = document.getText();
            let a = 0;
            while (a < old.length && a < m.source.length && old[a] === m.source[a]) a++;
            let b = 0;
            while (b < old.length - a && b < m.source.length - a && old[old.length - 1 - b] === m.source[m.source.length - 1 - b]) b++;
            const edit = new vscode.WorkspaceEdit();
            edit.replace(document.uri, new vscode.Range(document.positionAt(a), document.positionAt(old.length - b)), m.source.slice(a, m.source.length - b));
            if (!(await vscode.workspace.applyEdit(edit))) {
              this.log.error(`${document.uri.fsPath}: the script's edit was not applied`);
              post({ type: 'source', source: document.getText(), cursor: cursor(), dirty: document.isDirty });
            }
            return;
          }
          case 'run':
            return void this.log.info(`${document.uri.fsPath}: ${m.way} of ${m.scene} on ${m.model}${m.why ? ` (${m.why})` : ''}`);
          case 'run-end':
            if (m.error) return void this.log.error(`${document.uri.fsPath}: ${m.scene} failed after ${Math.round(m.ms / 1000)} s on ${m.model}: ${m.error}`);
            return void this.log.info(`${document.uri.fsPath}: ${m.scene} done in ${Math.round(m.ms / 1000)} s on ${m.model}`);
          case 'console':
            return void this.log[m.level](`${document.uri.fsPath}: preview console: ${m.message}`);
          case 'state':
            running.set(document.uri.toString(), runningIn(m.json));
            return void writeState(document.uri.fsPath, m.json, this.log);
          case 'edit-as-text':
            return void vscode.commands.executeCommand('powerprompt.editAsText', document.uri);
          case 'store':
            try {
              await writeTalkFiles(document.uri, m.files);
            } catch (e) {
              const message = messageOf(e);
              this.log.error(`${document.uri.fsPath}: results not written: ${message}`);
              post({ type: 'store-error', message });
            }
            return;
          case 'setting':
            return void this.context.globalState.update(SETTING + m.key, m.value);
          case 'models-refresh':
            return void this.models.refresh();
          case 'chat': {
            const cts = new vscode.CancellationTokenSource();
            chats.set(m.id, cts);
            try {
              post({ type: 'chat-answer', id: m.id, answer: await chat(m.req, cts.token) });
            } catch (e) {
              if (!cts.token.isCancellationRequested) {
                const message = messageOf(e);
                this.log.warn(`${document.uri.fsPath}: ${m.req.model}: ${message}`);
                post({ type: 'chat-error', id: m.id, message });
              }
            } finally {
              chats.delete(m.id);
              cts.dispose();
            }
            return;
          }
          case 'chat-cancel':
            return void chats.get(m.id)?.cancel();
          case 'error':
            return void this.log.error(`${document.uri.fsPath}: preview: ${m.message}`);
        }
      }),
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document === document && e.contentChanges.length) post({ type: 'source', source: document.getText(), cursor: cursor(), dirty: document.isDirty });
      }),
      vscode.workspace.onDidSaveTextDocument((d) => d === document && post({ type: 'dirty', dirty: false })),
      vscode.window.onDidChangeTextEditorSelection((e) => {
        if (e.textEditor.document === document) post({ type: 'cursor', offset: document.offsetAt(e.selections[0].start) });
      }),
      this.models.onDidChange((models) => post({ type: 'models', models })),
    );

    panel.onDidDispose(() => {
      clearTimeout(boot);
      for (const c of chats.values()) c.cancel();
      for (const s of subs) s.dispose();
      if (this.panels.get(key) === panel) this.panels.delete(key);
    });
    void load();
  }

  /** The client's settings as it stored them. */
  private settings(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const k of this.context.globalState.keys()) {
      const v = this.context.globalState.get(k);
      if (k.startsWith(SETTING) && typeof v === 'string') out[k.slice(SETTING.length)] = v;
    }
    return out;
  }
}

const talkName = (uri: vscode.Uri) => decodeURIComponent(uri.path.split('/').pop() ?? 'talk').replace(/\.typ$/i, '');

/** The folder of the talk; an untitled talk has none. */
function folderOf(uri: vscode.Uri): vscode.Uri | null {
  return uri.scheme === 'untitled' ? null : vscode.Uri.joinPath(uri, '..');
}

/** The `.powerprompt/` files beside the talk, by path below its folder; none where the folder has no such folder. */
async function readTalkFiles(uri: vscode.Uri): Promise<Record<string, string>> {
  const dir = folderOf(uri);
  if (!dir) return {};
  const out: Record<string, string> = {};
  const walk = async (rel: string): Promise<void> => {
    let entries: [string, vscode.FileType][];
    try {
      entries = await vscode.workspace.fs.readDirectory(vscode.Uri.joinPath(dir, rel));
    } catch (e) {
      // A talk without results yet has no .powerprompt folder; anything else is a failure to report.
      if (e instanceof vscode.FileSystemError && e.code === 'FileNotFound') return;
      throw e;
    }
    for (const [name, type] of entries) {
      const p = `${rel}/${name}`;
      if (type & vscode.FileType.Directory) await walk(p);
      else if (name.endsWith('.json')) out[p] = new TextDecoder().decode(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(dir, p)));
    }
  };
  await walk('.powerprompt');
  return out;
}

async function writeTalkFiles(uri: vscode.Uri, files: Record<string, string | null>) {
  const dir = folderOf(uri);
  if (!dir) throw new Error('an untitled talk has no folder to keep its results in; save it first');
  for (const [p, text] of Object.entries(files)) {
    if (!p.startsWith('.powerprompt/') || p.split('/').includes('..')) throw new Error(`not a result file: ${p}`);
    const at = vscode.Uri.joinPath(dir, p);
    if (text == null) await vscode.workspace.fs.delete(at).then(undefined, () => undefined);
    else await vscode.workspace.fs.writeFile(at, new TextEncoder().encode(text));
  }
}

/** The client's page with its script allowed by nonce and every relative URL resolved among the extension's files. */
async function page(webview: vscode.Webview, media: vscode.Uri): Promise<string> {
  const html = new TextDecoder().decode(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(media, 'vscode.html')));
  const frame = new TextDecoder().decode(await vscode.workspace.fs.readFile(vscode.Uri.joinPath(media, 'player-frame.html')));
  const nonce = nonceOf();
  const base = webview.asWebviewUri(media).toString().replace(/\/?$/, '/');
  return html
    .replace('<head>', `<head>\n<meta http-equiv="Content-Security-Policy" content="${csp(webview, nonce, scriptHash(frame))}">\n<base href="${base}">`)
    .replace(/<script /g, `<script nonce="${nonce}" `);
}

function failedPage(message: string): string {
  const nonce = nonceOf();
  const esc = message.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'">
<style>body{font:13px var(--vscode-font-family);color:var(--vscode-foreground);padding:32px}pre{white-space:pre-wrap;color:var(--vscode-errorForeground)}
button{font:inherit;padding:6px 14px;color:var(--vscode-button-foreground);background:var(--vscode-button-background);border:0;border-radius:2px;cursor:pointer}</style></head>
<body data-testid="load-failed"><h3>The preview did not start</h3><pre>${esc}</pre><button id="reload">Reload</button>
<script nonce="${nonce}">const vs = acquireVsCodeApi(); document.getElementById('reload').onclick = () => vs.postMessage({ type: 'reload' });</script></body></html>`;
}

/** The CSP hash of the player frame's one inline script, which its srcdoc frame runs under the page's policy. */
function scriptHash(frameHtml: string): string {
  const m = /<script>([\s\S]*)<\/script>/.exec(frameHtml);
  if (!m) throw new Error('the player frame holds no script');
  return `'sha256-${createHash('sha256').update(m[1], 'utf8').digest('base64')}'`;
}

/**
 * Only the extension's own files: the client's script (and the parser's wasm), its styles, and the workers and
 * pictures the client makes itself (blob:, data:). Nothing loads from the network. The player's frame is srcdoc and
 * runs under this policy: its runtime by hash, and the scene code it compiles with new Function, hence unsafe-eval;
 * that code stays in the sandboxed frame's opaque origin, away from this page and the extension.
 */
function csp(webview: vscode.Webview, nonce: string, frame: string): string {
  const own = webview.cspSource;
  return [
    "default-src 'none'",
    `script-src 'nonce-${nonce}' ${frame} ${own} 'unsafe-eval' 'wasm-unsafe-eval'`,
    `style-src ${own} 'unsafe-inline'`,
    `img-src ${own} data: blob:`,
    `font-src ${own} data:`,
    `connect-src ${own}`,
    'worker-src blob:',
  ].join('; ');
}

const nonceOf = () => {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return Buffer.from(a).toString('base64').replace(/[^A-Za-z0-9]/g, '');
};

/**
 * The preview's state in brief, in ~/.local/state/powerprompt/<talk path with / as %>.json: what a session reads to
 * see what the preview shows. Written whole through a temporary file, so a reader never sees half of it.
 */
function writeState(talk: string, json: string, log: vscode.LogOutputChannel) {
  const dir = join(homedir(), '.local', 'state', 'powerprompt');
  const file = join(dir, `${talk.replace(/[\\/:]/g, '%')}.json`);
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${file}.tmp`, json);
    renameSync(`${file}.tmp`, file);
  } catch (e) {
    log.warn(`${talk}: state file not written: ${messageOf(e)}`);
  }
}

/** Per talk, the scenes its preview is running a model on, from the state it last sent. */
const running = new Map<string, number>();
/** How many runs the open previews have going: a reload of the extension waits until there are none. */
export const runsInProgress = () => [...running.values()].reduce((a, b) => a + b, 0);

function runningIn(json: string): number {
  try {
    const s = JSON.parse(json) as { scenes?: { update?: { phase?: string } | null }[] };
    return (s.scenes ?? []).filter((x) => x.update?.phase === 'running').length;
  } catch {
    return 0;
  }
}
