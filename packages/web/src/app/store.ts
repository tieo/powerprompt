// The workspace's state and every change to it. The editor owns the text; each change is parsed at once, and what
// it needs is decided from the parser's diff (model/edit.ts) and the update step function (model/updates.ts).
// Components read through useApp and call the methods; nothing else writes the state.
import { setResolvedModels } from '../model/format';
import { ChangeSet, type ChangeDesc } from '@codemirror/state';
import { useSyncExternalStore } from 'react';
import type { SceneResult } from '@powerprompt/player';
import { diff, parse, type Diagnostic, type Diff, type Document } from '@powerprompt/syntax';
import { errorsOf, needOf } from '../model/edit';
import type { Run } from '../model/estimates';
import type { Basis, Generator } from '../model/generate';
import { locate, offsetOf, stepFrom, type Spot } from '../model/locate';
import { DEFAULTS, loadSettings, saveSpend, shownTheme, loadSpend, saveSettings, today, underLimit, type Settings, type Source, type Spend } from '../model/settings';
import { idle, step as updateStep, type Policy, type UpdateEvent, type Updates } from '../model/updates';
import { FIXTURE_NOW, type Fixture, type Problem } from '../fixtures/states';
import { currentResults, type StoredTalk, type Version } from '../storage/files';
import type { HostModels, Pricing } from '../host';
import { replacement, type FolderLink } from '../model/sync';
import type { ExportKind } from '../export';
import { downloadFile, type Saver } from '../export/save';

export type Screen = 'workspace' | 'overview' | 'present' | 'versions';
export type Overlay = null | 'link' | 'menu' | 'palette' | 'settings' | 'scenes' | 'rename' | 'replace' | 'regenerate' | 'updates' | 'spend' | 'final' | 'export' | 'report';

export interface EditorApi {
  moveCursor(offset: number): void;
  setText(text: string): void;
  /** Replaces the text as one edit: the cursor keeps its place, undo brings the text before back. `typing` joins it
   *  with the edits just before it into one undo step, as keystrokes are. */
  replace(text: string, typing?: boolean): void;
  undo(): void;
  redo(): void;
  find(): void;
  focus(): void;
  /** Saves the source where the editor keeps it (VS Code's document); absent where Talks saves. */
  save?(): void;
}

export interface AppState {
  name: string;
  source: string;
  /** The last parse, errors included. */
  doc: Document;
  /** The last parse without errors: what the preview shows. */
  good: Document;
  errors: Diagnostic[];
  cursor: number;
  spot: Spot | null;
  results: Record<string, SceneResult>;
  versions: Record<string, Version[]>;
  runs: Run[];
  updates: Updates;
  problems: Problem[];
  settings: Settings;
  spend: Spend;
  screen: Screen;
  overlay: Overlay;
  /** The problem whose popover is open. */
  problem: string | null;
  /** The problem whose mark and source line are highlighted. */
  hover: string | null;
  /** The scene whose update details are open. */
  details: string | null;
  dirty: boolean;
  /** Where the talk is kept: a folder on disk, this browser, or nowhere yet. */
  place: 'folder' | 'browser' | null;
  /** A file dropped while there were unsaved changes, waiting for the answer. */
  pending: StoredTalk | null;
  /** The last thing that went wrong with storage, as its own message. */
  storageError: string | null;
  /** The folder the talk is synced with, and how that stands; null where it has none. */
  link: FolderLink | null;
  /** Models the host provides in place of the endpoint in settings (VS Code); null on the web. */
  access: HostModels | null;
}

const EMPTY_SOURCE = '';
/** The models of the endpoint the measured talk ran on. */
const FIXTURE_MODELS = ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5', 'gpt-5.5', 'gemini-3-pro'];
const parseOrEmpty = (src: string, prev?: Document | null) => parse(src, prev ?? undefined);

export class Store {
  private state: AppState;
  private listeners = new Set<() => void>();
  editor: EditorApi | null = null;
  /** What the export dialog was opened for; the dialog's own choice after that. */
  exportKind: ExportKind = 'docs';
  /** Hands a file to the person: a download on the web, the host's save dialog in VS Code. */
  saveFile: Saver = downloadFile;
  /** Where Text in the edit pane's switch goes when the host keeps the text itself (VS Code); null on the web. */
  editAsText: (() => void) | null = null;
  generator: Generator | null = null;
  /** Measures a scene on a stage of its own and returns what is wrong with it; null where nothing checks (fixtures). */
  checker: ((doc: Document, results: Record<string, SceneResult>, scene: string, signal: AbortSignal) => Promise<Problem[]>) | null = null;
  private checked = new Map<string, string>();
  private checkTimer: ReturnType<typeof setTimeout> | null = null;
  /** Scenes whose words just changed (a swap), and scenes the checks have looked at at least once. */
  private wordEdits = new Set<string>();
  private baseline = new Set<string>();
  private checking: AbortController | null = null;
  /** Asks the host for its models again (Retry in the models' state); null where the endpoint in settings serves. */
  refreshModels: (() => void) | null = null;
  private runs = new Map<string, AbortController>();
  /** Per scene, the model and source its current result was made from, which a patch edits from. */
  private basis = new Map<string, Basis>();
  private timer: ReturnType<typeof setInterval> | null = null;
  /** Settings changed by fixtures stay in memory, so tests and the playground leave the browser's own alone. */
  private persist: boolean;
  private clockOffset = 0;
  /** When the last edit came, and how long parses and word swaps took, for the budgets in spec/ui.yaml. */
  editAt = 0;
  moveAt = 0;
  metrics = { parseMs: [] as number[], swapMs: [] as number[], moveMs: [] as number[], moveSplit: [] as { render: number; player: number }[], moveCost: [] as { settle: number; work: number }[] };

  constructor(init: { talk: StoredTalk; fixture?: Fixture; settings?: Settings; storage?: Pick<Storage, 'getItem' | 'setItem'> | null; place?: AppState['place']; access?: HostModels }) {
    const store = init.storage ?? null;
    this.persist = !init.fixture;
    const f = init.fixture ?? {};
    const source = f.fresh ? EMPTY_SOURCE : init.talk.source + (f.extraSource ?? '');
    const doc = parseOrEmpty(source);
    const good = errorsOf(doc).length ? parseOrEmpty('') : doc;
    let settings = init.settings ?? loadSettings(store);
    if (init.fixture && !f.fresh)
      settings = {
        ...settings,
        endpoint: settings.endpoint || 'v1',
        endpointModels: settings.endpointModels.length ? settings.endpointModels : FIXTURE_MODELS,
        models: { patch: 'claude-haiku-5-5', redesign: 'claude-sonnet-5-5', final: 'claude-opus-5-5' },
      };
    if (f.fresh) settings = { ...DEFAULTS, theme: settings.theme };
    const results: Record<string, SceneResult> = { ...currentResults(init.talk) };
    for (const [id, r] of Object.entries(f.results ?? {})) results[id] = { ...results[id], ...r } as SceneResult;
    // Fixture times count from FIXTURE_NOW; mapped so a running update shows its real elapsed time.
    this.clockOffset = init.fixture ? Date.now() - FIXTURE_NOW : 0;
    const lines = source.split('\n');
    const cursor = f.cursorLine ? lines.slice(0, f.cursorLine - 1).join('\n').length + 1 : 0;
    this.state = {
      name: f.fresh ? 'Untitled talk' : f.talkName ?? init.talk.name,
      source,
      doc,
      good,
      errors: errorsOf(doc),
      cursor,
      spot: locate(good, cursor, source),
      results: f.fresh ? {} : results,
      versions: f.fresh ? {} : withEarlier(init.talk.versions, f.versions),
      runs: f.fresh ? [] : init.talk.runs,
      updates: shiftTimes(f.updates ?? idle, this.clockOffset),
      problems: f.problems ?? [],
      settings,
      spend: f.spendUsd != null ? { day: today(), usd: f.spendUsd } : loadSpend(store),
      screen: 'workspace',
      overlay: null,
      problem: null,
      hover: null,
      details: null,
      dirty: false,
      place: init.place ?? null,
      pending: null,
      storageError: null,
      link: null,
      access: init.access ?? null,
    };
    this.storage = store;
    this.resetBasis();
    this.armTimer();
  }

  /** The loaded results count as made from the loaded source. */
  private resetBasis() {
    this.basis.clear();
    for (const sc of this.state.good.scenes) this.basis.set(sc.id, { doc: this.state.good, source: this.state.source });
  }

  private storage: Pick<Storage, 'getItem' | 'setItem'> | null;

  get = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private set(patch: Partial<AppState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  now = () => Date.now();

  policy(): Policy {
    const s = this.state.settings;
    return {
      auto: s.auto,
      // A seat has no per-call price, so no daily limit applies to it.
      underLimit: pricingOf(this.state) === 'included' || underLimit(s, this.state.spend),
      canGenerate: canRunOf(this.state, this.generator),
      delayMs: 2000,
      model: s.models.patch,
      redesignModel: s.models.redesign,
      designed: (id) => !!this.state.results[id]?.html,
    };
  }

  private dispatch(e: UpdateEvent) {
    const prev = this.state.updates;
    const r = updateStep(prev, e, this.policy());
    if (this.afterFinal && (e.type === 'finished' || e.type === 'failed' || e.type === 'cancel')) {
      const left = this.afterFinal.ids.filter((id) => r.state.scenes[id]?.phase === 'running');
      if (!left.length) {
        const allDone = this.afterFinal.ids.every((id) => r.state.scenes[id]?.phase === 'done');
        if (allDone && this.afterFinal.then === 'present') queueMicrotask(() => this.show('present'));
        this.afterFinal = null;
      }
    }
    for (const id of r.abort) {
      this.runs.get(id)?.abort();
      this.runs.delete(id);
    }
    if (r.state !== this.state.updates) this.set({ updates: r.state });
    for (const s of r.start) {
      const was = prev.scenes[s.id];
      const why = this.afterFinal?.ids.includes(s.id) ? 'Final generation' : was?.phase === 'stale' && was.why ? was.why : s.way === 'redesign' ? 'Redesign' : 'Update';
      void this.run(s.id, s.way, s.model, why);
    }
    this.armTimer();
  }

  /**
   * Checks the scenes (the one on stage, and those an edit or a run touched) once their words or result changed:
   * 0.8 s after the last change, one scene at a time, each replacing that scene's problems.
   */
  scheduleChecks(ids: string[], byWords = false) {
    if (!this.checker) return;
    for (const id of ids) {
      this.checked.delete(id);
      if (byWords) this.wordEdits.add(id);
    }
    if (this.checkTimer) clearTimeout(this.checkTimer);
    this.checkTimer = setTimeout(() => void this.runChecks(), 800);
  }
  private keyOf(id: string): string | null {
    const sc = this.state.good.scenes.find((s) => s.id === id);
    const r = this.state.results[id];
    return sc && r ? JSON.stringify([sc.elements.map((e) => [e.id, e.state, e.words?.plain, e.look]), sc.words?.plain, r.html?.length, r.css?.length, r.js?.length]) : null;
  }
  private async runChecks() {
    this.checkTimer = null;
    const check = this.checker;
    if (!check) return;
    this.checking?.abort();
    const ac = (this.checking = new AbortController());
    const order = [this.state.spot?.scene, ...this.state.good.scenes.map((s) => s.id)].filter((x): x is string => !!x);
    for (const id of new Set(order)) {
      const key = this.keyOf(id);
      if (key == null || this.checked.get(id) === key) continue;
      if (ac.signal.aborted) return;
      try {
        const found = await check(this.state.good, this.state.results, id, ac.signal);
        if (ac.signal.aborted) return;
        this.checked.set(id, key);
        const hadCut = this.state.problems.some((p) => p.scene === id && p.kind === 'cut');
        const fromWords = this.wordEdits.delete(id);
        const known = this.baseline.has(id);
        this.baseline.add(id);
        const ignored = this.ignored;
        const next = [...this.state.problems.filter((p) => p.scene !== id), ...found.filter((p) => !ignored.has(p.id))];
        const same = next.length === this.state.problems.length && next.every((p, i) => p.id === this.state.problems[i].id);
        if (!same) this.set({ problems: next });
        // S93: a change of words that makes text run off the stage redesigns that scene (rare), once, where updates
        // run by themselves and the scene was fine before.
        const p = this.policy();
        if (fromWords && known && !hadCut && found.some((x) => x.kind === 'cut') && p.auto && p.underLimit && p.canGenerate) this.updateNow([id], 'redesign');
      } catch (e) {
        if (ac.signal.aborted) return;
        // A check that fails is reported once and not retried until the scene changes.
        this.checked.set(id, key);
        console.error('scene check failed', id, e);
      }
    }
  }
  private ignored = new Set<string>();
  /** Told of every model run as it starts, with what caused it, for the host's log. */
  onRun?: (scene: string, way: 'patch' | 'redesign', model: string, why?: string) => void;
  /** Told when a run ends: its time, the model that answered, and the error where it failed. Cancelled runs are not told. */
  onRunEnd?: (scene: string, end: { ms: number; model: string; error?: string }) => void;

  /** Ticks only while a scheduled run waits, so an idle workspace runs no timer. */
  private armTimer() {
    const waiting = Object.values(this.state.updates.scenes).some((u) => u.phase === 'stale' && u.due != null);
    if (waiting && !this.timer) this.timer = setInterval(() => this.dispatch({ type: 'tick', now: this.now() }), 250);
    if (!waiting && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async run(id: string, way: 'patch' | 'redesign', model: string, why?: string) {
    const g = this.generator;
    if (!g) return;
    const ac = new AbortController();
    this.runs.set(id, ac);
    const t0 = Date.now();
    this.onRun?.(id, way, model, why);
    try {
      const basis = { doc: this.state.good, source: this.state.source };
      const s = this.state.settings;
      const out = await g.run(
        { scene: id, way, model, doc: basis.doc, source: basis.source, current: this.state.results[id], basis: this.basis.get(id), critic: s.models.final || s.models.redesign || model, rules: s.rules },
        ac.signal,
      );
      // A run that was cancelled or replaced while it ran may still answer; only the run the scene holds counts.
      if (ac.signal.aborted || this.runs.get(id) !== ac) return;
      this.basis.set(id, basis);
      const paid = out.included ? { included: true } : {};
      const v: Version = { result: out.result, model: out.model, way, costUsd: out.costUsd, ...paid, ms: out.ms, at: new Date().toISOString(), score: out.score, why, fed: out.fed };
      const day = today();
      const spend = { day, usd: (this.state.spend.day === day ? this.state.spend.usd : 0) + (out.costUsd ?? 0) };
      this.set({
        results: { ...this.state.results, [id]: out.result },
        versions: { ...this.state.versions, [id]: [...(this.state.versions[id] ?? []), v] },
        runs: [...this.state.runs, { scene: id, way, model: out.model, costUsd: out.costUsd, ...paid, ms: out.ms }],
        spend,
        dirty: true,
      });
      if (this.persist) saveSpend(this.storage, spend);
      this.scheduleChecks([id]);
      this.onRunEnd?.(id, { ms: out.ms, model: out.model });
      this.dispatch({ type: 'finished', id, now: this.now() });
    } catch (e) {
      if (ac.signal.aborted) return;
      const message = e instanceof Error ? e.message : String(e);
      this.onRunEnd?.(id, { ms: Date.now() - t0, model, error: e instanceof Error && e.stack ? `${message}\n${e.stack}` : message });
      this.dispatch({ type: 'failed', id, message, now: this.now() });
    } finally {
      if (this.runs.get(id) === ac) this.runs.delete(id);
    }
  }

  // ---- the editor ----

  // The player still uses the last valid source's offsets while the editor holds incomplete syntax.
  private pendingText?: { source: string; changes: ChangeDesc };

  private spotAt(cursor: number) {
    const pending = this.pendingText;
    return locate(this.state.good, pending ? pending.changes.invertedDesc.mapPos(cursor) : cursor, pending?.source ?? this.state.source);
  }

  private editorOffset(at: number) {
    return this.pendingText?.changes.mapPos(at, 1) ?? at;
  }

  /** The editor's text changed: parse within the keystroke, route what changed. */
  edit(source: string, cursor: number) {
    const t0 = performance.now();
    this.editAt = t0;
    const prev = this.state.good;
    const doc = parseOrEmpty(source, prev);
    this.metrics.parseMs.push(performance.now() - t0);
    const errors = errorsOf(doc);
    const d = errors.length ? null : diff(prev, doc);
    const need = needOf(doc, d);
    if (need.kind === 'parse-error') {
      // The last good model stays on stage; the cursor still picks the step in it.
      const before = this.state.source;
      const change = replacement(before, source);
      if (change) {
        const delta = ChangeSet.of(change, before.length, '\n').desc;
        const pending = this.pendingText;
        this.pendingText = { source: pending?.source ?? before, changes: pending ? pending.changes.composeDesc(delta) : delta };
      }
      this.set({ source, doc, errors, cursor, spot: this.spotAt(cursor), dirty: true });
      return;
    }
    this.pendingText = undefined;
    const removed = prev.scenes.filter((s) => !doc.scenes.some((n) => n.id === s.id)).map((s) => s.id);
    this.set({ source, doc, good: doc, errors: [], cursor, spot: locate(doc, cursor, source), dirty: true, problems: this.state.problems.filter((p) => !removed.includes(p.scene)) });
    if (removed.length) this.dispatch({ type: 'removed', ids: removed });
    if (need.kind === 'none' || !d) return;
    const stale = need.kind === 'model' ? need.stale : [];
    const swapped = d.scenes.filter((c) => !stale.includes(c.id) && (c.words || c.elements.some((e) => e.words))).map((c) => c.id);
    this.recordSwaps(swapped);
    this.scheduleChecks(swapped, true);
    this.dispatch({ type: 'edited', stale, cause: causeOf(prev, doc, stale), why: whyOf(d, stale), now: this.now() });
  }

  /** Word changes cost nothing and need no model; each pause in typing counts as one swap of the scenes it touched. */
  private recordSwaps(ids: string[]) {
    if (!ids.length) return;
    const now = Date.now();
    const runs = [...this.state.runs];
    for (const id of ids) {
      const last = this.lastSwap.get(id);
      if (last != null && now - last.at < 2000) {
        last.at = now;
        continue;
      }
      runs.push({ scene: id, way: 'swap', model: '', costUsd: 0, ms: 0 });
      this.lastSwap.set(id, { at: now });
    }
    if (runs.length !== this.state.runs.length) this.set({ runs });
  }
  private lastSwap = new Map<string, { at: number }>();

  /** The cursor moved in the editor (or the selection's start). */
  cursorAt(cursor: number) {
    if (cursor === this.state.cursor) return;
    const spot = this.spotAt(cursor);
    const same = spot?.scene === this.state.spot?.scene && spot?.step === this.state.spot?.step;
    if (!same) this.moveAt = performance.now();
    this.set(same ? { cursor } : { cursor, spot });
    if (!same && spot) this.scheduleChecks([]);
  }

  /** Moves the cursor (and with it the stage) to a scene and step. */
  goTo(spot: Spot) {
    const offset = offsetOf(this.state.good, spot);
    if (offset == null) return;
    const at = this.editorOffset(offset);
    this.set({ spot, cursor: at });
    this.scheduleChecks([]);
    this.editor?.moveCursor(at);
  }

  /** Moves the cursor to a scene's #scene line. */
  goToScene(id: string) {
    const sc = this.state.good.scenes.find((s) => s.id === id);
    if (!sc) return;
    const at = this.editorOffset(sc.range.start);
    this.set({ spot: { scene: id, step: 0 }, cursor: at });
    this.editor?.moveCursor(at);
  }

  /** Next or previous step; past the last step of a scene, the next scene. */
  stepBy(by: 1 | -1) {
    const s = this.state.spot;
    if (!s) return;
    const n = stepFrom(this.state.good, s, by);
    if (n) this.goTo(n);
  }

  // ---- screens and overlays ----

  show(screen: Screen) {
    this.set({ screen, overlay: null, problem: null, details: null });
  }
  openExport(kind: ExportKind) {
    this.exportKind = kind;
    this.open('export');
  }
  open(overlay: Overlay) {
    this.set({ overlay, problem: null, details: null });
  }
  close() {
    this.set({ overlay: null });
  }
  openProblem(id: string | null) {
    this.set({ problem: id, details: null });
    const p = this.state.problems.find((x) => x.id === id);
    if (p && (p.scene !== this.state.spot?.scene || p.step !== this.state.spot?.step)) this.goTo({ scene: p.scene, step: p.step });
  }
  hoverProblem(id: string | null) {
    if (id !== this.state.hover) this.set({ hover: id });
  }
  ignoreProblem(id: string) {
    this.ignored.add(id);
    this.set({ problems: this.state.problems.filter((p) => p.id !== id), problem: null });
  }
  nextProblem() {
    const ps = this.state.problems;
    if (!ps.length) return;
    const order = this.state.good.scenes.map((s) => s.id);
    const key = (p: { scene: string; step: number }) => order.indexOf(p.scene) * 1000 + p.step;
    const here = this.state.spot ? key(this.state.spot) : -1;
    const sorted = [...ps].sort((a, b) => key(a) - key(b));
    const next = sorted.find((p) => key(p) > here) ?? sorted[0];
    this.openProblem(next.id);
  }
  openDetails(scene: string | null) {
    this.set({ details: scene, problem: null });
  }

  // ---- updates ----

  cancel(scene: string) {
    this.dispatch({ type: 'cancel', id: scene });
    this.set({ details: null });
  }
  /** Starts again the runs a preview had going when it closed, each on its way and model. */
  resume(runs: { id: string; way: 'patch' | 'redesign'; model: string }[]) {
    const known = new Set(this.state.good.scenes.map((s) => s.id));
    for (const r of runs) if (known.has(r.id)) this.dispatch({ type: 'update-now', ids: [r.id], now: this.now(), way: r.way, model: r.model, resume: true });
  }
  updateNow(ids?: string[], way: 'patch' | 'redesign' = 'patch', model?: string) {
    const stale = ids ?? Object.entries(this.state.updates.scenes).filter(([, u]) => u.phase === 'stale' || u.phase === 'failed').map(([id]) => id);
    this.dispatch({ type: 'update-now', ids: stale, now: this.now(), way, model });
    this.set({ details: null, problem: null });
  }
  /** Makes an earlier version current; the current one stays a version. */
  /**
   * Runs one scene on several models, one after the other: every run is kept as a version with its model, cost and
   * score, the last one stays current, and the versions screen compares any two. A failed or cancelled run ends it.
   */
  async compare(scene: string, way: 'patch' | 'redesign', models: string[]) {
    const phase = () => this.state.updates.scenes[scene]?.phase;
    for (const m of models) {
      this.updateNow([scene], way, m);
      await new Promise<void>((resolve) => {
        const check = () => {
          if (phase() !== 'running' && phase() !== 'stale') {
            off();
            resolve();
          }
        };
        const off = this.subscribe(check);
        check();
      });
      if (phase() !== 'done') return;
    }
  }
  restoreVersion(scene: string, index: number) {
    const vs = this.state.versions[scene] ?? [];
    const v = vs[index];
    if (!v || index === vs.length - 1) return;
    const copy: Version = { ...v, at: new Date().toISOString(), restores: index, costUsd: 0, ms: 0 };
    this.set({ versions: { ...this.state.versions, [scene]: [...vs, copy] }, results: { ...this.state.results, [scene]: v.result }, dirty: true });
    this.basis.set(scene, { doc: this.state.good, source: this.state.source });
  }

  /** What to do once a final generation has finished every scene. */
  private afterFinal: { ids: string[]; then: 'present' | 'stay' } | null = null;

  /** Redesigns every scene from a clean start with `model`, then presents or stays. */
  finalGeneration(model: string, then: 'present' | 'stay') {
    const ids = this.state.good.scenes.map((s) => s.id);
    this.afterFinal = { ids, then };
    this.set({ overlay: null });
    this.dispatch({ type: 'update-now', ids, now: this.now(), way: 'redesign', model });
  }

  // ---- settings ----

  /** The host's models changed (listed, gone, failed); a model per action is picked where none of them is set. */
  setAccess(access: HostModels) {
    setResolvedModels(access.resolved);
    this.set({ access });
    if (access.state === 'ready') this.pickModels();
    this.armTimer();
  }

  /** Offers the models of one source (Claude Code or VS Code's own); the actions move to that source's models. */
  setSource(source: Source) {
    this.setSettings({ source });
    this.pickModels();
  }

  /** Keeps each action's model where the offered models still have it, else picks that action's default from them. */
  private pickModels() {
    const offered = offeredModels(this.state);
    if (!offered.length) return;
    const m = this.state.settings.models;
    const picked = hostDefaults(offered);
    const keep = (a: 'patch' | 'redesign' | 'final') => (offered.includes(m[a]) ? m[a] : picked[a]);
    const models = { patch: keep('patch'), redesign: keep('redesign'), final: keep('final') };
    if (models.patch !== m.patch || models.redesign !== m.redesign || models.final !== m.final) this.setSettings({ models });
  }

  setSettings(patch: Partial<Settings>) {
    const settings = { ...this.state.settings, ...patch };
    this.set({ settings });
    if (this.persist) saveSettings(this.storage, settings);
    this.armTimer();
  }

  /** Switches to the other scheme than the one on screen, which then stays chosen. */
  toggleTheme(systemDark = matchMedia('(prefers-color-scheme: dark)').matches) {
    this.setSettings({ theme: shownTheme(this.state.settings.theme, systemDark) === 'dark' ? 'light' : 'dark' });
  }

  // ---- the talk ----

  rename(name: string) {
    const n = name.trim();
    if (n && n !== this.state.name) this.set({ name: n, dirty: true });
    this.close();
  }

  /** The talk as stored files take it. */
  stored(): StoredTalk {
    return { name: this.state.name, source: this.state.source, versions: this.state.versions, runs: this.state.runs };
  }

  /** The talk was written; with `as` (the state the write was taken from), it stays dirty where it changed since. */
  saved(place: AppState['place'], as?: AppState) {
    const s = this.state;
    const same = !as || (as.source === s.source && as.versions === s.versions && as.runs === s.runs && as.name === s.name);
    this.set({ dirty: same ? false : s.dirty, place, storageError: null });
  }

  /** The host's document was saved, reverted or changed (VS Code): its dirty state is the talk's. */
  setDirty(dirty: boolean) {
    if (dirty !== this.state.dirty) this.set({ dirty });
  }

  setLink(link: FolderLink | null) {
    this.set({ link });
  }

  clearStorageError() {
    this.set({ storageError: null });
  }

  storageFailed(e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    console.error('storage', e);
    this.set({ storageError: message });
  }

  /** Replaces the talk (open, new, drop); with unsaved changes the caller asks first through `pending`. */
  load(t: StoredTalk, place: AppState['place'], dirty = false) {
    for (const ac of this.runs.values()) ac.abort();
    this.runs.clear();
    this.pendingText = undefined;
    const doc = parseOrEmpty(t.source);
    const good = errorsOf(doc).length ? parseOrEmpty('') : doc;
    this.set({
      name: t.name,
      source: t.source,
      doc,
      good,
      errors: errorsOf(doc),
      cursor: 0,
      spot: locate(good, 0),
      results: currentResults(t),
      versions: t.versions,
      runs: t.runs,
      updates: idle,
      problems: [],
      dirty,
      place,
      pending: null,
      overlay: null,
      screen: 'workspace',
    });
    this.editor?.setText(t.source);
    this.resetBasis();
    this.armTimer();
  }

  ask(t: StoredTalk) {
    this.set({ pending: t, overlay: 'replace' });
  }
  dismissPending() {
    this.set({ pending: null, overlay: null });
  }

  destroy() {
    if (this.timer) clearInterval(this.timer);
    for (const ac of this.runs.values()) ac.abort();
  }
}

export function shiftTimes(u: Updates, by: number): Updates {
  if (!by) return u;
  const scenes: Updates['scenes'] = {};
  for (const [id, x] of Object.entries(u.scenes))
    scenes[id] =
      x.phase === 'running' ? { ...x, startedAt: x.startedAt + by } : x.phase === 'stale' ? { ...x, due: x.due == null ? null : x.due + by } : { ...x, at: x.at + by };
  return { ...u, scenes };
}

/** Per scene that needs a model, what changed, in the words of the update list: "scene look", "chapter look". */
function whyOf(d: Diff, stale: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const c of d.scenes) {
    if (!stale.includes(c.id)) continue;
    const el = c.elements.find((e) => e.look || e.structure);
    out[c.id] =
      c.status === 'added' ? 'new scene' : d.file.look && c.context ? 'talk look' : c.context ? 'chapter look' : c.look ? 'scene look' : el?.look ? 'element look' : c.structure || el ? 'structure' : 'change';
  }
  return out;
}

/** What started a round of updates, in the words of the top bar: "Chapter 3 look", "Talk look", "gps". */
function causeOf(prev: Document, next: Document, stale: string[]): string {
  if (!stale.length) return '';
  const d = diff(prev, next);
  if (d.file.look) return 'Talk look';
  const ctx = d.scenes.filter((s) => s.context);
  if (ctx.length) {
    const ch = next.scenes.find((s) => s.id === ctx[0].id)?.chapter;
    const n = next.chapters.findIndex((c) => c.id === ch);
    return n >= 0 ? `Chapter ${n + 1} look` : 'Look';
  }
  return stale.length === 1 ? `${stale[0]} changed` : `${stale.length} scenes changed`;
}

export const isClaudeCodeModel = (id: string) => id.startsWith('claude-code-');

/** The source whose models are offered, where the host lists both Claude Code's and VS Code's own; else null. */
export function sourceOf(s: AppState): Source | null {
  const all = s.access?.models ?? [];
  if (!all.some(isClaudeCodeModel) || all.every(isClaudeCodeModel)) return null;
  return s.settings.source ?? 'claude-code';
}

// One array per listing and source, so a component that reads the offered models re-renders only when they change.
let offeredCache: { from: string[]; source: Source | null; models: string[] } | null = null;

/** The models the user can pick from: the host's of the chosen source, else the endpoint's last listing. */
export const offeredModels = (s: AppState): string[] => {
  if (!s.access) return s.settings.endpointModels;
  const source = sourceOf(s);
  if (!source) return s.access.models;
  if (offeredCache?.from !== s.access.models || offeredCache.source !== source)
    offeredCache = { from: s.access.models, source, models: s.access.models.filter((m) => isClaudeCodeModel(m) === (source === 'claude-code')) };
  return offeredCache.models;
};

export const pricingOf = (s: AppState): Pricing => s.access?.pricing ?? 'metered';

/** Whether a model can run now: a generator, and the host's models listed or an endpoint saved. */
export const canRunOf = (s: AppState, generator: Generator | null): boolean => !!generator && (s.access ? s.access.state === 'ready' : !!s.settings.endpoint);

export const useCanRun = (store: Store) => useApp(store, (s) => canRunOf(s, store.generator));
export const usePricing = (store: Store) => useApp(store, pricingOf);

/** Per action, the newest of the family it starts with where the host offers one (Haiku for patches, Sonnet for
 *  redesigns, Opus for the final generation; spec/requirements.md S100), else the first model offered. */
export function hostDefaults(models: string[]): Record<'patch' | 'redesign' | 'final', string> {
  const newest = (family: string) =>
    models
      .filter((m) => m.toLowerCase().includes(family))
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];
  const first = models[0] ?? '';
  return { patch: newest('haiku') ?? first, redesign: newest('sonnet') ?? first, final: newest('opus') ?? newest('sonnet') ?? first };
}

export function useApp<T>(store: Store, pick: (s: AppState) => T): T {
  return useSyncExternalStore(store.subscribe, () => pick(store.get()));
}

/** Fixture versions go before the stored ones, so the stored result stays current. */
function withEarlier(vs: Record<string, Version[]>, earlier?: Record<string, Version[]>): Record<string, Version[]> {
  if (!earlier) return vs;
  const out = { ...vs };
  for (const [id, e] of Object.entries(earlier)) out[id] = [...e, ...(vs[id] ?? [])];
  return out;
}
