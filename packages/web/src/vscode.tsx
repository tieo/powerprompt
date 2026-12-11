// The client in VS Code's webview: the preview of the talk VS Code's text editor holds (spec/ui.yaml, vscode).
// The extension sends the document, the cursor, the .powerprompt files beside the talk and its settings; the preview
// moves VS Code's cursor, keeps results beside the talk, and generates through the models VS Code offers.
import { createRoot } from 'react-dom/client';
import { App, type AppHost } from './app/App';
import { Store } from './app/store';
import { createGenerator } from './generate';
import { browserCompute, browserHost, checkScene } from './generate/host';
import { Bridge } from './host/vscode';
import type { HostModels } from './host';
import type { TalkFiles } from './host/protocol';
import { setFrameUrl } from './stage/PlayerFrame';
import { fromFiles, toFiles } from './storage/files';
import './styles/app.css';

const bridge = new Bridge();
const root = document.getElementById('root')!;

/** A failure before or while the preview starts: its own message, Reload, and the extension's output channel. */
function failed(e: unknown) {
  const message = e instanceof Error ? `${e.message}${e.stack ? `\n${e.stack}` : ''}` : String(e);
  bridge.post({ type: 'error', message });
  if (root.dataset.started) return;
  root.innerHTML = '';
  const box = Object.assign(document.createElement('div'), { className: 'setup boot-failed' });
  box.dataset.testid = 'load-failed';
  box.append(Object.assign(document.createElement('h3'), { textContent: 'The preview did not start' }), Object.assign(document.createElement('pre'), { className: 'errline', textContent: message }));
  const reload = Object.assign(document.createElement('button'), { className: 'btn pri', textContent: 'Reload' });
  reload.onclick = () => location.reload();
  box.append(reload);
  root.append(box);
}
window.addEventListener('error', (e) => failed(e.error ?? e.message));
window.addEventListener('unhandledrejection', (e) => failed(e.reason));

/** VS Code's color theme, read off the classes it puts on the body. */
const vscodeTheme = (): 'dark' | 'light' => (document.body.classList.contains('vscode-light') || document.body.classList.contains('vscode-high-contrast-light') ? 'light' : 'dark');


async function start() {
  const init = await bridge.next('init', { type: 'ready' });
  setFrameUrl(init.frameUrl ?? undefined);
  const written: Record<string, string> = { ...init.files };
  const talk = fromFiles({ [`${init.name}.typ`]: init.source, ...init.files });
  const access: HostModels = { name: 'VS Code', pricing: 'included', state: 'listing', models: [] };
  const store = new Store({ talk, storage: bridge.storage(init.settings), access });
  store.setDirty(init.dirty);
  if (init.cursor != null) store.cursorAt(init.cursor);
  store.setSettings({ theme: vscodeTheme() });
  new MutationObserver(() => store.setSettings({ theme: vscodeTheme() })).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  store.editor = bridge.editor();
  store.checker = checkScene;
  store.scheduleChecks([]);
  store.editAsText = () => bridge.post({ type: 'edit-as-text' });
  // The script beside the preview where the talk was opened to edit; the preview alone beside VS Code's text editor.
  const host: AppHost = { side: init.layout === 'script' ? undefined : null, keys: ['save', 'undo', 'redo'], rename: false, theme: false };
  store.generator = createGenerator({
    source: (() => {
      const s = bridge.source(() => store.get().access ?? access);
      return () => s;
    })(),
    host: browserHost(() => store.get().good),
    compute: browserCompute(),
  });
  store.refreshModels = () => {
    store.setAccess({ ...(store.get().access ?? access), state: 'listing' });
    bridge.post({ type: 'models-refresh' });
  };

  bridge.on((m) => {
    if (m.type === 'source') {
      const s = store.get();
      if (m.source !== s.source) store.edit(m.source, m.cursor ?? Math.min(s.cursor, m.source.length));
      else if (m.cursor != null) store.cursorAt(m.cursor);
      store.setDirty(m.dirty);
    } else if (m.type === 'cursor') store.cursorAt(m.offset);
    else if (m.type === 'dirty') store.setDirty(m.dirty);
    else if (m.type === 'models') store.setAccess({ ...access, ...m.models });
    else if (m.type === 'store-error') store.storageFailed(new Error(m.message));
  });

  // Results and runs go beside the talk as soon as a run made them; the .typ itself is VS Code's to save.
  let kept = { versions: store.get().versions, runs: store.get().runs };
  let timer: ReturnType<typeof setTimeout> | null = null;
  store.subscribe(() => {
    const s = store.get();
    if (s.versions === kept.versions && s.runs === kept.runs) return;
    kept = { versions: s.versions, runs: s.runs };
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      const files: TalkFiles = {};
      for (const [path, text] of Object.entries(toFiles(store.stored())))
        if (path.startsWith('.powerprompt/') && written[path] !== text) files[path] = written[path] = text;
      if (Object.keys(files).length) bridge.post({ type: 'store', files });
    }, 300);
  });

  (window as unknown as { pp: Store }).pp = store;
  root.dataset.started = '1';
  createRoot(root).render(<App store={store} talks={null} host={host} />);
}

start().catch(failed);
