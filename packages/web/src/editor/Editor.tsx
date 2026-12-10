import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorSelection, EditorState, Prec } from '@codemirror/state';
import { EditorView, drawSelection, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, undo } from '@codemirror/commands';
import { openSearchPanel, search, searchKeymap } from '@codemirror/search';
import type { Document } from '@powerprompt/syntax';
import { useApp, type AppState, type Store } from '../app/store';
import type { Problem } from '../fixtures/states';
import { replacement } from '../model/sync';
import type { Updates } from '../model/updates';
import { NO_MARKS, ppEditor, setMarks, type Marks, type SceneStatus } from './marks';

export function Editor({ store }: { store: Store }) {
  const host = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<EditorView | null>(null);

  useEffect(() => {
    const s = store.get();
    const extensions = [
          lineNumbers(),
          ppEditor(),
          history(),
          drawSelection(),
          highlightActiveLine(),
          EditorView.lineWrapping,
          search({ top: true }),
          // Ctrl+Enter presents (spec/ui.yaml) rather than inserting a blank line.
          Prec.highest(keymap.of([{ key: 'Mod-Enter', run: () => (store.get().good.scenes.length ? (store.show('present'), true) : false) }])),
          keymap.of([...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
          EditorView.contentAttributes.of({ 'aria-label': 'Source of the talk', spellcheck: 'false' }),
          EditorView.updateListener.of((u) => {
            const at = u.state.selection.main.from;
            if (u.docChanged) store.edit(u.state.doc.toString(), at);
            else if (u.selectionSet) store.cursorAt(at);
          }),
        ];
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({ doc: s.source, selection: EditorSelection.cursor(Math.min(s.cursor, s.source.length)), extensions }),
    });
    store.editor = {
      moveCursor(offset) {
        const at = Math.min(offset, v.state.doc.length);
        v.dispatch({ selection: EditorSelection.cursor(at), effects: EditorView.scrollIntoView(at, { y: 'center' }) });
      },
      // A new talk starts with its own undo history.
      setText: (text) => v.setState(EditorState.create({ doc: text, extensions })),
      replace: (text, typing) => {
        const c = replacement(v.state.doc.toString(), text);
        if (c) v.dispatch({ changes: c, userEvent: typing ? 'input.type' : 'input.replace' });
      },
      undo: () => void undo(v),
      redo: () => void redo(v),
      find: () => void openSearchPanel(v),
      focus: () => v.focus(),
    };
    setView(v);
    v.dispatch({ effects: EditorView.scrollIntoView(v.state.selection.main.head, { y: 'center' }) });
    return () => {
      store.editor = null;
      v.destroy();
    };
  }, [store]);

  const doc = useApp(store, (s) => s.doc);
  const good = useApp(store, (s) => s.good);
  const updates = useApp(store, (s) => s.updates);
  const problems = useApp(store, (s) => s.problems);
  const errors = useApp(store, (s) => s.errors);
  const spot = useApp(store, (s) => s.spot);
  const hover = useApp(store, (s) => s.hover);
  const marks = useMemo(() => marksOf({ doc: errors.length ? good : doc, updates, problems, errors, spot, hover }), [doc, good, updates, problems, errors, spot, hover]);
  useEffect(() => {
    view?.dispatch({ effects: setMarks.of(marks) });
  }, [view, marks]);

  // Problem chips are drawn by CodeMirror; their clicks and hovers reach the store from here.
  useEffect(() => {
    const el = host.current!;
    const target = (e: Event) => (e.target as HTMLElement).closest<HTMLElement>('[data-problem]')?.dataset.problem ?? null;
    const click = (e: MouseEvent) => {
      const id = target(e);
      if (id && (e.target as HTMLElement).closest('.lchip')) {
        e.preventDefault();
        store.openProblem(id);
      }
    };
    const over = (e: MouseEvent) => store.hoverProblem(target(e));
    el.addEventListener('mousedown', click);
    el.addEventListener('mouseover', over);
    return () => {
      el.removeEventListener('mousedown', click);
      el.removeEventListener('mouseover', over);
    };
  }, [store]);

  return (
    <div className="ed">
      <div className="ed-host" ref={host} />
      {view && <Ruler view={view} marks={marks} store={store} />}
    </div>
  );
}

/** Marks on the editor's scrollbar: updating, failed, out of date and problem scenes, the cursor, the visible part. */
function Ruler({ view, marks, store }: { view: EditorView; marks: Marks; store: Store }) {
  const [vp, setVp] = useState({ top: 0, height: 0 });
  const lines = view.state.doc.lines;
  const cur = useApp(store, (s) => s.cursor);
  useEffect(() => {
    const sc = view.scrollDOM;
    const on = () => {
      const h = sc.scrollHeight || 1;
      setVp({ top: sc.scrollTop / h, height: sc.clientHeight / h });
    };
    on();
    sc.addEventListener('scroll', on, { passive: true });
    const ro = new ResizeObserver(on);
    ro.observe(sc);
    return () => {
      sc.removeEventListener('scroll', on);
      ro.disconnect();
    };
  }, [view]);
  const curLine = view.state.doc.lineAt(Math.min(cur, view.state.doc.length)).number;
  const pct = (n: number) => `${((n - 1) / Math.max(1, lines)) * 100}%`;
  // The ruler stands in for the scrollbar: a press or drag on it scrolls there, the visible part centred.
  const scrollTo = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const sc = view.scrollDOM;
    sc.scrollTop = ((e.clientY - r.top) / r.height) * sc.scrollHeight - sc.clientHeight / 2;
  };
  return (
    <div
      className="ruler"
      aria-hidden="true"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        scrollTo(e);
      }}
      onPointerMove={(e) => e.buttons === 1 && scrollTo(e)}
    >
      <div className="vp" style={{ top: `${vp.top * 100}%`, height: `${vp.height * 100}%` }} />
      {marks.scenes
        .filter((s) => s.status)
        .map((s) => (
          <i key={s.id} className={s.status!} style={{ top: pct(s.from), height: `max(3px, ${((s.to - s.from) / lines) * 100}%)` }} />
        ))}
      <i className="cur" style={{ top: pct(curLine) }} />
    </div>
  );
}

function statusOf(u: Updates, problems: Problem[], id: string): SceneStatus {
  const x = u.scenes[id];
  if (x?.phase === 'running') return 'work';
  if (x?.phase === 'failed') return 'err';
  if (x?.phase === 'stale') return 'stale';
  if (problems.some((p) => p.scene === id)) return 'prob';
  if (x?.phase === 'done') return 'done';
  return null;
}

export function marksOf(a: Pick<AppState, 'updates' | 'problems' | 'errors' | 'spot' | 'hover'> & { doc: Document }): Marks {
  const { doc, updates, problems, errors, spot, hover } = a;
  if (!doc.scenes.length && !errors.length) return NO_MARKS;
  const scenes = doc.scenes.map((s) => ({ id: s.id, from: s.range.line, to: s.range.endLine, status: statusOf(updates, problems, s.id), current: s.id === spot?.scene }));
  let step: Marks['step'] = null;
  const sc = doc.scenes.find((s) => s.id === spot?.scene);
  if (sc && spot) {
    const states = sc.elements.filter((e) => e.kind === 'state').sort((x, y) => x.range.start - y.range.start);
    const st = states[spot.step];
    step = st ? [st.range.line, st.range.endLine] : null;
  }
  const chips: Marks['chips'] = [];
  const squiggles: Marks['squiggles'] = [];
  const lit: number[] = [];
  for (const p of problems) {
    const scene = doc.scenes.find((s) => s.id === p.scene);
    if (!scene) continue;
    const el = p.element ? scene.elements.find((e) => e.id === p.element) : null;
    const r = el?.range ?? scene.range;
    // An element's words sit on its last line; the chip goes there, a scene-wide problem on the #scene line.
    const line = el ? r.endLine : r.line;
    chips.push({ line, kind: 'warn', text: p.title, problem: p.id });
    if (el) squiggles.push({ from: r.start, to: r.end, kind: 'warn', problem: p.id });
    if (hover === p.id) lit.push(line);
  }
  for (const e of errors) {
    chips.push({ line: e.range.line, kind: 'err', text: e.message });
    squiggles.push({ from: e.range.start, to: Math.max(e.range.end, e.range.start + 1), kind: 'err' });
  }
  return { scenes, step, chips, squiggles, lit };
}
