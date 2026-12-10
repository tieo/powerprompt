import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { Store } from './app/store';
import { EMPTY_TALK, Talks } from './app/talk';
import { EXAMPLE } from './fixtures/example';
import { fakeGenerator } from './fixtures/generator';
import { fixtureOf } from './fixtures/states';
import './styles/app.css';

// ?fixture=working,problem shows those states on the measured talk and leaves this browser's own talk and settings
// alone; ?talk=example opens the measured talk; otherwise the talk last open comes back.
const q = new URLSearchParams(location.search);
const fixture = q.get('fixture');
const storage = (() => {
  try {
    return localStorage;
  } catch {
    return null;
  }
})();

async function start() {
  const root = createRoot(document.getElementById('root')!);
  if (fixture != null) {
    const f = fixtureOf(fixture.split(','));
    // ?line=155 puts the cursor on that source line.
    if (q.get('line')) f.cursorLine = Number(q.get('line'));
    const store = new Store({ talk: EXAMPLE, fixture: f, storage });
    // ?generator=fake: runs answer after ?ms (default 10 s) with the current result, or fail with ?fail.
    if (q.get('generator') === 'fake') store.generator = fakeGenerator({ ms: Number(q.get('ms') ?? 10_000), fail: q.get('fail') ?? undefined });
    (window as unknown as { pp: Store }).pp = store;
    root.render(<App store={store} talks={null} />);
    // ?screen=overview|present, ?open=menu|palette|settings|scenes and ?problem=<id> open those once the stage is there.
    const screen = q.get('screen');
    if (screen === 'overview' || screen === 'present') store.show(screen);
    const overlay = q.get('open');
    const problem = q.get('problem');
    setTimeout(() => {
      if (overlay === 'menu' || overlay === 'palette' || overlay === 'settings' || overlay === 'scenes') store.open(overlay);
      if (problem) store.openProblem(problem);
    }, 500);
    return;
  }
  const store = new Store({ talk: q.get('talk') === 'example' ? EXAMPLE : EMPTY_TALK, storage });
  const talks = new Talks(store);
  if (q.get('talk') !== 'example') await talks.restore();
  talks.watch();
  (window as unknown as { pp: Store }).pp = store;
  root.render(<App store={store} talks={talks} />);
}

void start();
