// Every component in every state of spec/ui.yaml, on the measured talk, each in a frame of its real size. The
// states come from the same fixtures the app takes with ?fixture=, through the same components.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { UNSAFE_PortalProvider } from 'react-aria';
import { Button, ToggleButton } from 'react-aria-components';
import { Moon, Sun } from 'lucide-react';
import { editorHost } from '../editor/browser';
import { App } from '../app/App';
import { Store, type Overlay } from '../app/store';
import { TopBar } from '../chrome/TopBar';
import { fixtureLink } from '../fixtures/link';
import { Editor } from '../editor/Editor';
import { EXAMPLE } from '../fixtures/example';
import { fakeGenerator } from '../fixtures/generator';
import { fixtureOf, type Fixture } from '../fixtures/states';
import { Rail } from '../stage/Rail';
import { Stage } from '../stage/Stage';
import { Strip } from '../stage/Strip';
import { Toolbar } from '../stage/Toolbar';
import { useApp } from '../app/store';
import '../styles/app.css';
import './playground.css';

interface Setup {
  fixture?: string[];
  extra?: Fixture;
  cursorLine?: number;
  overlay?: Overlay;
  problem?: string;
  screen?: 'overview' | 'present';
  generator?: 'slow' | 'fail';
  edit?: (src: string) => string;
  /** The talk linked to a folder in this state (fixtures/link.ts). */
  link?: string;
}

interface Entry {
  name: string;
  w: number;
  h: number;
  setup: Setup;
  show: (s: Store) => ReactNode;
}

function makeStore(s: Setup, theme: 'dark' | 'light'): Store {
  const f = { ...fixtureOf(s.fixture ?? []), ...s.extra };
  if (s.cursorLine) f.cursorLine = s.cursorLine;
  const store = new Store({ talk: EXAMPLE, fixture: f, storage: null });
  store.setSettings({ theme });
  if (s.generator) store.generator = fakeGenerator(s.generator === 'fail' ? { ms: 3000, fail: '429 Too Many Requests: rate limit reached for requests' } : { ms: 12_000 });
  if (s.link) store.setLink(fixtureLink(s.link));
  if (s.edit) store.edit(s.edit(store.get().source), store.get().cursor);
  if (s.screen) store.show(s.screen);
  if (s.overlay) store.open(s.overlay);
  if (s.problem) store.openProblem(s.problem);
  return store;
}

const at = (line: number) => ({ cursorLine: line });
const TRUETIME = 155;
const lookEdit = (src: string) => src.replace('a band of uncertainty that widens', 'a band of uncertainty in the accent colour that widens');

const app = (s: Store) => <App host={editorHost(s)} store={s} talks={null} />;
const stageOnly = (w: number) => (s: Store) => <StageBox store={s} width={w} />;

const GROUPS: Record<string, Entry[]> = {
  Workspace: [
    { name: 'At rest (frame 1)', w: 1440, h: 900, setup: at(TRUETIME), show: app },
    { name: 'Updating and a problem (frame 2)', w: 1440, h: 900, setup: { fixture: ['working', 'problem'], problem: 'gps-cut' }, show: app },
    { name: 'Automatic update waiting, then running (frames 10, 11)', w: 1440, h: 900, setup: { ...at(TRUETIME), generator: 'slow', edit: lookEdit }, show: app },
    { name: 'Failed', w: 1440, h: 900, setup: { fixture: ['failed'], cursorLine: 97 }, show: app },
    { name: 'Limit reached (frame 13)', w: 1440, h: 900, setup: { fixture: ['limit'] }, show: app },
    { name: 'Parse error', w: 1440, h: 900, setup: { ...at(TRUETIME), edit: (s) => s.replace('#scene(look: "camera at', '#scene(look: camera at') }, show: app },
    { name: 'First run (frame 9)', w: 1440, h: 900, setup: { fixture: ['fresh'] }, show: app },
    { name: 'Very full', w: 1440, h: 900, setup: { fixture: ['full'] }, show: app },
    { name: '1100 wide', w: 1100, h: 800, setup: at(TRUETIME), show: app },
    { name: '1920 wide', w: 1920, h: 1080, setup: at(TRUETIME), show: app },
  ],
  Menu: [
    { name: 'Menu (frame 3)', w: 1440, h: 900, setup: { ...at(TRUETIME), overlay: 'menu' }, show: app },
    { name: 'Palette', w: 1440, h: 900, setup: { ...at(TRUETIME), overlay: 'palette' }, show: app },
    { name: 'Scene list', w: 1440, h: 900, setup: { ...at(TRUETIME), overlay: 'scenes' }, show: app },
  ],
  'Top bar': [
    { name: 'At rest', w: 1100, h: 44, setup: {}, show: (s) => <TopBar store={s} /> },
    { name: 'Updating', w: 1100, h: 44, setup: { fixture: ['working'] }, show: (s) => <TopBar store={s} /> },
    { name: 'Limit reached', w: 1100, h: 44, setup: { fixture: ['limit'] }, show: (s) => <TopBar store={s} /> },
    { name: 'Long name, unsaved', w: 700, h: 44, setup: { fixture: ['full'], edit: (s) => s + ' ' }, show: (s) => <TopBar store={s} /> },
    ...['synced', 'writing', 'conflict', 'reconnect', 'failed:denied', 'failed:file-gone', 'failed:folder-gone', 'failed:error'].map((l) => ({
      name: `Folder ${l.replace(':', ', ')}`,
      w: 1100,
      h: 44,
      setup: { link: l },
      show: (s: Store) => <TopBar store={s} />,
    })),
  ],
  Editor: [
    { name: 'At rest', w: 520, h: 420, setup: at(TRUETIME), show: (s) => <Editor store={s} /> },
    { name: 'Updating and a problem', w: 520, h: 420, setup: { fixture: ['working', 'problem'] }, show: (s) => <Editor store={s} /> },
    { name: 'Out of date', w: 520, h: 420, setup: { fixture: ['limit'] }, show: (s) => <Editor store={s} /> },
    { name: 'Failed', w: 520, h: 420, setup: { fixture: ['failed'], cursorLine: 97 }, show: (s) => <Editor store={s} /> },
    { name: 'Parse error', w: 520, h: 420, setup: { cursorLine: 19, edit: (s) => s.replace('#scene(look: "camera at', '#scene(look: camera at') }, show: (s) => <Editor store={s} /> },
  ],
  Stage: [
    { name: 'At rest', w: 904, h: 560, setup: at(TRUETIME), show: stageOnly(904) },
    { name: 'Problem, popover open', w: 904, h: 560, setup: { fixture: ['problem'], problem: 'gps-cut' }, show: stageOnly(904) },
    { name: 'Waiting, running', w: 904, h: 560, setup: { ...at(TRUETIME), generator: 'slow', edit: lookEdit }, show: stageOnly(904) },
    { name: 'Running', w: 904, h: 560, setup: { fixture: ['working'], cursorLine: 166 }, show: stageOnly(904) },
    { name: 'Out of date', w: 904, h: 560, setup: { fixture: ['limit'] }, show: stageOnly(904) },
    { name: 'Failed', w: 904, h: 560, setup: { fixture: ['failed'], cursorLine: 97 }, show: stageOnly(904) },
    { name: 'No result yet', w: 904, h: 560, setup: { extra: { ...fixtureOf(['full']), updates: undefined, problems: [] }, cursorLine: 290 }, show: stageOnly(904) },
  ],
  Steps: [
    { name: 'Two steps', w: 904, h: 140, setup: { fixture: ['problem'] }, show: (s) => <StripBox store={s} width={240} /> },
    { name: 'Three steps', w: 904, h: 140, setup: at(TRUETIME), show: (s) => <StripBox store={s} width={240} /> },
    { name: 'Nine steps', w: 904, h: 100, setup: { fixture: ['full'], cursorLine: 390 }, show: (s) => <StripBox store={s} width={80} /> },
  ],
  'Neighbouring scenes': [
    { name: 'At rest', w: 904, h: 260, setup: at(TRUETIME), show: (s) => <RailBox store={s} count={8} width={220} /> },
    { name: 'Updating, failed, problem', w: 904, h: 260, setup: { fixture: ['full'], cursorLine: 100 }, show: (s) => <RailBox store={s} count={8} width={220} /> },
  ],
  Settings: [{ name: 'Settings (frame 16)', w: 1440, h: 900, setup: { ...at(TRUETIME), overlay: 'settings' }, show: app }],
  Overview: [
    { name: 'At rest', w: 1440, h: 900, setup: { screen: 'overview' }, show: app },
    { name: 'Updating, problem, failed (frame 4)', w: 1440, h: 900, setup: { fixture: ['working', 'problem', 'failed'], screen: 'overview' }, show: app },
  ],
  Present: [{ name: 'Presenter view', w: 1440, h: 900, setup: { cursorLine: 27, screen: 'present' }, show: app }],
};

function StageBox({ store, width }: { store: Store; width: number }) {
  return (
    <div className="pv" style={{ paddingTop: 16 }}>
      <Toolbar store={store} />
      <Stage store={store} width={width} />
    </div>
  );
}
function StripBox({ store, width }: { store: Store; width: number }) {
  const doc = useApp(store, (s) => s.good);
  const results = useApp(store, (s) => s.results);
  const spot = useApp(store, (s) => s.spot);
  return <div className="pv" style={{ paddingTop: 16 }}>{spot && <Strip store={store} doc={doc} results={results} scene={spot.scene} width={width} />}</div>;
}
function RailBox({ store, count, width }: { store: Store; count: number; width: number }) {
  const doc = useApp(store, (s) => s.good);
  const results = useApp(store, (s) => s.results);
  const spot = useApp(store, (s) => s.spot);
  return <div className="pv" style={{ paddingTop: 16 }}>{spot && <Rail store={store} doc={doc} results={results} scene={spot.scene} count={count} width={width} />}</div>;
}

function Frame({ e, theme }: { e: Entry; theme: 'dark' | 'light' }) {
  const store = useMemo(() => makeStore(e.setup, theme), [e, theme]);
  useEffect(() => () => store.destroy(), [store]);
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(Math.min(1, (ref.current!.parentElement!.clientWidth - 2) / e.w));
    fit();
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  }, [e.w]);
  return (
    <figure className="pg-item">
      <figcaption>{e.name}</figcaption>
      <div className="pg-hold" style={{ height: e.h * scale }}>
        <div className="pg-frame" ref={ref} style={{ width: e.w, height: e.h, transform: `scale(${scale})` }}>
          <UNSAFE_PortalProvider getContainer={() => ref.current}>
            <div className="app">{e.show(store)}</div>
          </UNSAFE_PortalProvider>
        </div>
      </div>
    </figure>
  );
}

function Playground() {
  const groups = Object.keys(GROUPS);
  const [group, setGroup] = useState(() => decodeURIComponent(location.hash.slice(1)) || groups[0]);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    history.replaceState(null, '', `#${encodeURIComponent(group)}`);
  }, [group]);
  return (
    <div className="pg">
      <nav className="pg-nav" aria-label="Components">
        {groups.map((g) => (
          <Button key={g} className={`pg-link${g === group ? ' on' : ''}`} onPress={() => setGroup(g)}>
            {g}
            <span>{GROUPS[g].length}</span>
          </Button>
        ))}
        <ToggleButton className="pg-theme" isSelected={theme === 'light'} onChange={(on) => setTheme(on ? 'light' : 'dark')} aria-label="Light theme">
          {theme === 'light' ? <Sun size={15} aria-hidden /> : <Moon size={15} aria-hidden />}
          {theme === 'light' ? 'Light' : 'Dark'}
        </ToggleButton>
      </nav>
      <main className="pg-main" key={group}>
        {(GROUPS[group] ?? []).map((e) => (
          <Frame key={e.name} e={e} theme={theme} />
        ))}
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Playground />);
