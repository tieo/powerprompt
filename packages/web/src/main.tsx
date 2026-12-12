import { createRoot } from 'react-dom/client';
import { editorHost } from './editor/browser';
import { App } from './app/App';
import { Store, type Overlay } from './app/store';
import { Talks } from './app/talk';
import { EXAMPLE, EXAMPLE_TALK } from './fixtures/example';
import { fakeGenerator } from './fixtures/generator';
import { fixtureLink } from './fixtures/link';
import { fixtureOf } from './fixtures/states';
import { createGenerator } from './generate';
import { endpointSource } from './generate/endpoint';
import type { ModelSource } from './host';
import { browserCompute, browserHost, checkScene } from './generate/host';
import { startChecks } from './report/checks';
import { reporter, startReporting } from './report/report';
import { replayStore } from './report/replay';
import type { Snapshot } from './report/state';
import { watch } from './report/watch';
import './styles/app.css';

// First, so an error while the page starts is reported too.
void startReporting();
(window as unknown as { ppReport: typeof reporter }).ppReport = reporter;

/** Every event carries this store's state, its changes become steps, and the layout checks watch its screen. */
function report(store: Store) {
  watch(store);
  startChecks(store);
}

// ?fixture=working,problem shows those states on the measured talk and leaves this browser's own talk and settings
// alone; ?talk=example opens the measured talk; otherwise the talk last open comes back, and on a first visit the example talk.
const q = new URLSearchParams(location.search);
const fixture = q.get('fixture');
const storage = (() => {
  try {
    return localStorage;
  } catch {
    return null;
  }
})();

/** The generator that talks to the endpoint in settings; a relative endpoint ("v1") resolves against the page. */
function endpointGenerator(store: Store) {
  // One source per endpoint and key, so the generator's listing of its models holds across runs.
  let source: { key: string; it: ModelSource } | null = null;
  return createGenerator({
    source: () => {
      const s = store.get().settings;
      const url = new URL(s.endpoint.replace(/\/*$/, '/'), location.href).href.replace(/\/$/, '');
      const key = `${url} ${s.apiKey}`;
      if (source?.key !== key) source = { key, it: endpointSource({ url, apiKey: s.apiKey }) };
      return source.it;
    },
    host: browserHost(() => store.get().good),
    compute: browserCompute(),
  });
}

async function start() {
  const root = createRoot(document.getElementById('root')!);
  // ?replay: the state of a report (test/replay.mjs puts it in window.__ppReplay before the page loads).
  if (q.has('replay')) {
    const snap = (window as unknown as { __ppReplay?: Snapshot }).__ppReplay;
    if (!snap?.state) throw new Error('?replay without a report state in window.__ppReplay');
    const { store, after } = replayStore(snap);
    (window as unknown as { pp: Store }).pp = store;
    report(store);
    root.render(<App host={editorHost(store)} store={store} talks={null} />);
    setTimeout(() => after(store), 300);
    return;
  }
  if (fixture != null) {
    const f = fixtureOf(fixture.split(','));
    // ?line=155 puts the cursor on that source line.
    if (q.get('line')) f.cursorLine = Number(q.get('line'));
    const store = new Store({ talk: EXAMPLE, fixture: f, storage });
    // ?generator=fake: runs answer after ?ms (default 10 s) with the current result, or fail with ?fail.
    store.generator =
      q.get('generator') === 'fake' ? fakeGenerator({ ms: Number(q.get('ms') ?? 10_000), fail: q.get('fail') ?? undefined }) : endpointGenerator(store);
    // ?link=synced|writing|conflict|reconnect, or failed:<denied|file-gone|folder-gone|error>, shows the talk linked
    // to a folder in that state.
    const link = q.get('link');
    if (link) store.setLink(fixtureLink(link));
    (window as unknown as { pp: Store }).pp = store;
    report(store);
    root.render(<App host={editorHost(store)} store={store} talks={null} />);
    // ?screen=overview|present, ?open=menu|palette|settings|scenes and ?problem=<id> open those once the stage is there.
    const screen = q.get('screen');
    if (screen === 'overview' || screen === 'present' || screen === 'versions') store.show(screen);
    const overlay = q.get('open');
    const problem = q.get('problem');
    setTimeout(() => {
      if (overlay && ['menu', 'palette', 'settings', 'scenes', 'regenerate', 'updates', 'spend', 'final', 'link'].includes(overlay)) store.open(overlay as Overlay);
      if (problem) store.openProblem(problem);
    }, 500);
    return;
  }
  // A first visit opens the example talk with its finished scenes, so the app shows what it makes before anything is
  // written; the talk last open replaces it, and New talk in the menu starts an empty one.
  const firstVisit = EXAMPLE_TALK;
  // ?talk=example keeps the measured source line for line, as the tests address it by line.
  const store = new Store({ talk: q.get('talk') === 'example' ? EXAMPLE : firstVisit, storage });
  store.generator = endpointGenerator(store);
  store.checker = checkScene;
  store.scheduleChecks([]);
  const talks = new Talks(store);
  if (q.get('talk') !== 'example') {
    await talks.restore();
    // A kept talk that is still empty, with no results, holds nothing worth coming back to: the example opens instead.
    const s = store.get();
    if (!s.source.trim() && !Object.keys(s.versions).length && s.place == null) store.load(firstVisit, null, false);
  }
  talks.watch();
  (window as unknown as { pp: Store }).pp = store;
  report(store);
  root.render(<App host={editorHost(store)} store={store} talks={talks} />);
}

void start();
