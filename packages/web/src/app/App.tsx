import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { X } from 'lucide-react';
import { Button, Dialog, Form, Heading, Input, Label, Modal, ModalOverlay, TextField } from 'react-aria-components';
import { Menu, type Actions } from '../chrome/Menu';
import { Report } from '../chrome/Report';
import { reportProblem } from '../report/problem';
import { reporter } from '../report/report';
import { TopBar } from '../chrome/TopBar';
import { byKeys, keyOf, type ActionId } from '../model/actions';
import { modelName, money } from '../model/format';
import { estimate, talkEstimate, basis } from '../model/estimates';
import { shownTheme } from '../model/settings';
import { Overview } from '../screens/Overview';
import { Present } from '../screens/Present';
import { Settings } from '../screens/Settings';
import { Spend } from '../screens/Spend';
import { FinalGeneration } from '../screens/FinalGeneration';
import { Versions } from '../screens/Versions';
import { Workspace } from '../screens/Workspace';
import { useApp, type Store } from './store';
import { EXAMPLE_TALK } from '../fixtures/example';
import type { Talks } from './talk';

/** What each action does, whether it can run now, and the value the menu shows beside it. */
export function useActions(store: Store, talks: Talks | null): Actions {
  // Only what the actions depend on; the cursor and the text change on every key and need no new action list.
  const good = useApp(store, (x) => x.good);
  const spot = useApp(store, (x) => x.spot);
  const updates = useApp(store, (x) => x.updates);
  const problems = useApp(store, (x) => x.problems);
  const settings = useApp(store, (x) => x.settings);
  const spend = useApp(store, (x) => x.spend);
  const screen = useApp(store, (x) => x.screen);
  const versions = useApp(store, (x) => x.versions);
  const runs = useApp(store, (x) => x.runs);
  const reporting = useSyncExternalStore(reporter.subscribe, () => reporter.status);
  return useMemo(() => {
    const s = { good, spot, updates, problems, settings, spend, screen, versions };
    const has = s.good.scenes.length > 0;
    const running = Object.values(s.updates.scenes).some((u) => u.phase === 'running' || (u.phase === 'stale' && u.due != null));
    const canRun = !!store.generator && !!s.settings.endpoint;
    const run: Record<ActionId, (() => void) | null> = {
      new: talks && (() => talks.newTalk()),
      example: talks && (() => talks.newTalk(EXAMPLE_TALK)),
      open: talks && (() => void talks.open()),
      save: talks && (() => void talks.save()),
      rename: () => store.open('rename'),
      import: talks && (() => talks.importZip()),
      'export-zip': talks && (() => talks.exportZip()),
      undo: () => store.editor?.undo(),
      redo: () => store.editor?.redo(),
      find: () => store.editor?.find(),
      'go-to-scene': has ? () => store.open('scenes') : null,
      overview: has ? () => store.show(s.screen === 'overview' ? 'workspace' : 'overview') : null,
      theme: () => store.toggleTheme(),
      'next-step': has ? () => store.stepBy(1) : null,
      'prev-step': has ? () => store.stepBy(-1) : null,
      regenerate: canRun && s.spot ? () => store.updateNow([s.spot!.scene], 'redesign') : null,
      'regenerate-with': canRun && s.spot ? () => store.open('regenerate') : null,
      versions: s.spot && (s.versions[s.spot.scene]?.length ?? 0) > 0 ? () => store.show('versions') : null,
      'next-problem': s.problems.length ? () => store.nextProblem() : null,
      'update-now': canRun && Object.values(s.updates.scenes).some((u) => u.phase === 'stale' || u.phase === 'failed') ? () => store.updateNow() : null,
      'cancel-update': running && s.spot && s.updates.scenes[s.spot.scene] ? () => store.cancel(s.spot!.scene) : null,
      present: has ? () => store.show('present') : null,
      'open-on-phone': null,
      'final-generation': has ? () => store.open('final') : null,
      'export-pdf': null,
      'export-pptx': null,
      'export-confluence': null,
      'export-docs': null,
      endpoint: () => store.open('settings'),
      models: () => store.open('settings'),
      'auto-updates': () => store.open('settings'),
      spend: () => store.open('spend'),
      shortcuts: () => store.open('menu'),
      help: null,
      report:
        reporting === 'on'
          ? () => {
              void reportProblem(store);
              store.open('report');
            }
          : null,
    };
    const value = (id: ActionId): string | null => {
      if (id === 'theme') return shownTheme(s.settings.theme, matchMedia('(prefers-color-scheme: dark)').matches) === 'dark' ? 'Dark' : 'Light';
      if (id === 'endpoint') return s.settings.endpoint || 'none';
      if (id === 'auto-updates') return s.settings.auto ? `${money(s.settings.dailyLimitUsd)} a day` : 'off';
      if (id === 'spend') return money(s.spend.usd);
      if (id === 'report' && reporting === 'off') return 'off';
      // What a run would use and cost, from the talk's own runs or the measured seed values.
      const m = s.settings.models;
      if (id === 'regenerate' && m.redesign) {
        const e = estimate(runs, 'redesign', m.redesign);
        return `${modelName(m.redesign)} · ${e ? `${money((e.usd[0] + e.usd[1]) / 2, true)} ${basis(e)}` : 'cost unknown'}`;
      }
      if (id === 'final-generation' && m.final) {
        const t = talkEstimate(runs, m.final, s.good.scenes.length);
        return `${modelName(m.final)} · ${t ?? 'cost unknown'}`;
      }
      if (id === 'models' && m.patch) return [m.patch, m.redesign, m.final].map(modelName).join(' · ');
      return null;
    };
    return { run: (id) => run[id]?.(), enabled: (id) => !!run[id], value };
  }, [good, spot, updates, problems, settings, spend, screen, versions, runs, reporting, store, talks]);
}

export function App({ store, talks }: { store: Store; talks: Talks | null }) {
  const theme = useApp(store, (s) => s.settings.theme);
  const screen = useApp(store, (s) => s.screen);
  const dirty = useApp(store, (s) => s.dirty);
  const menuRef = useRef<HTMLButtonElement>(null);
  const actions = useActions(store, talks);
  const [dropping, setDropping] = useState(false);

  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Shortcuts of the menu, anywhere; keys the editor or an open dialog took for themselves come in prevented.
  const acts = useRef(actions);
  acts.current = actions;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const k = keyOf(e);
      if (k === 'Ctrl K') {
        e.preventDefault();
        store.open('palette');
        return;
      }
      if (store.get().screen === 'present') return;
      if (k === 'Esc' && (store.get().screen === 'overview' || store.get().screen === 'versions') && !store.get().overlay) {
        e.preventDefault();
        store.show('workspace');
        return;
      }
      const a = byKeys(k);
      // Undo and redo belong to the editor's own keymap while it has focus.
      if (!a || ((a.id === 'undo' || a.id === 'redo' || a.id === 'find') && (e.target as HTMLElement).closest?.('.cm-editor'))) return;
      e.preventDefault();
      acts.current.run(a.id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  return (
    <div
      className="app"
      onDragOver={(e) => {
        if ([...e.dataTransfer.items].some((i) => i.kind === 'file')) {
          e.preventDefault();
          setDropping(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDropping(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDropping(false);
        const f = [...e.dataTransfer.files].find((x) => /\.typ$/i.test(x.name));
        if (f && talks) void talks.drop(f);
      }}
    >
      {screen !== 'present' && <TopBar store={store} talks={talks} ref={menuRef} present={screen === 'workspace' || screen === 'versions'} />}
      <div className="screen" hidden={screen !== 'workspace'}>
        <Workspace store={store} />
      </div>
      {screen === 'overview' && <Overview store={store} />}
      {screen === 'present' && <Present store={store} />}
      {screen === 'versions' && <Versions store={store} />}
      <Menu store={store} trigger={menuRef} actions={actions} />
      <Settings store={store} />
      <Spend store={store} />
      <FinalGeneration store={store} />
      <Rename store={store} />
      <Report store={store} />
      <Replace store={store} talks={talks} />
      <StorageError store={store} />
      {dropping && <div className="dropzone" aria-hidden />}
    </div>
  );
}

function Rename({ store }: { store: Store }) {
  const open = useApp(store, (s) => s.overlay === 'rename');
  const name = useApp(store, (s) => s.name);
  const [v, setV] = useState(name);
  useEffect(() => setV(name), [name, open]);
  return (
    <ModalOverlay isOpen={open} onOpenChange={(o) => !o && store.close()} isDismissable className="scrim">
      <Modal className="dlg small">
        <Dialog aria-label="Rename talk">
          <Form
            onSubmit={(e) => {
              e.preventDefault();
              store.rename(v);
            }}
          >
            <TextField className="fld" value={v} onChange={setV} autoFocus>
              <Label>Name</Label>
              <Input className="inp" />
            </TextField>
            <div className="actions">
              <Button className="btn ghost" slot="close">
                Cancel
              </Button>
              <Button type="submit" className="btn pri" isDisabled={!v.trim()}>
                Rename
              </Button>
            </div>
          </Form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/** Opening another talk over unsaved changes. */
function Replace({ store, talks }: { store: Store; talks: Talks | null }) {
  const pending = useApp(store, (s) => s.pending);
  const name = useApp(store, (s) => s.name);
  return (
    <ModalOverlay isOpen={!!pending} onOpenChange={(o) => !o && talks?.answer('keep')} isDismissable className="scrim">
      <Modal className="dlg small">
        <Dialog aria-label="Unsaved changes" role="alertdialog">
          <Heading slot="title" className="dlg-h">
            Unsaved changes in {name}
          </Heading>
          <div className="actions">
            <Button className="btn ghost" onPress={() => talks?.answer('keep')}>
              Cancel
            </Button>
            <Button className="btn" onPress={() => talks?.answer('discard')}>
              Discard and open {pending?.name}
            </Button>
            <Button className="btn pri" autoFocus onPress={() => talks?.answer('save')}>
              Save and open
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

function StorageError({ store }: { store: Store }) {
  const e = useApp(store, (s) => s.storageError);
  if (!e) return null;
  return (
    <div className="banner err" role="alert">
      <span>Not saved: {e}</span>
      <Button className="ib" aria-label="Dismiss" onPress={() => store.clearStorageError()}>
        <X size={14} aria-hidden />
      </Button>
    </div>
  );
}
