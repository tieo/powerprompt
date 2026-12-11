// The UI way to edit a talk (spec/ui.yaml, script): one card per step with its words, a marker for every click and
// every change of scene; the preview beside it shows the result.
// Every change is a change of the source text, applied through the text editor (or VS Code's document), so undo,
// the folder and the preview see an ordinary edit.
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Menu, MenuItem, MenuTrigger, Popover, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { ArrowDown, ArrowUp, Code, Ellipsis, Heading, Layers, List, ListOrdered, MessageSquareText, MousePointerClick, Plus, Spline, Scissors, Pilcrow, Trash2, WandSparkles } from 'lucide-react';
import { parse, type Document, type Element, type Scene } from '@powerprompt/syntax';
import { useApp, usePricing, type Store } from '../app/store';
import { estimate, estimateText } from '../model/estimates';
import { modelName } from '../model/format';
import { sameSpot } from '../model/locate';
import { addScene, addStep, bodyOf, dedent, markSpan, moveScene, removeElement, removeScene, setChapterLook, setLookAt, setNotes, setTalkLook, setWords } from '../model/write';
import { Tip } from '../ui/Tip';
import { Editor } from './Editor';

/** The left part: Text (the source editor) or UI (the script). The editor stays mounted in UI: it holds the undo history. */
export function EditPane({ store }: { store: Store }) {
  // Where the host keeps the text (VS Code), this pane is always the script.
  const mode = useApp(store, (s) => (store.editAsText ? 'ui' : s.settings.editMode));
  const errors = useApp(store, (s) => s.errors.length);
  return (
    <div className="ep">
      <div className="ep-bar">
        <ToggleButtonGroup className="seg2" selectionMode="single" disallowEmptySelection selectedKeys={[mode]} onSelectionChange={(k) => {
            const m = [...k][0] as 'text' | 'ui';
            if (m === 'text' && store.editAsText) store.editAsText();
            else store.setSettings({ editMode: m });
          }} aria-label="Edit as">
          <ToggleButton id="text" className={errors ? 'bad' : undefined} aria-label={errors ? `Text, ${errors} error${errors > 1 ? 's' : ''}` : 'Text'}>
            <Code size={14} aria-hidden />
            Text
            {errors > 0 && <span className="cnt">{errors}</span>}
          </ToggleButton>
          <ToggleButton id="ui">
            <Layers size={14} aria-hidden />
            UI
          </ToggleButton>
        </ToggleButtonGroup>
      </div>
      {!store.editAsText && (
        <div className="ep-text" hidden={mode !== 'text'}>
          <Editor store={store} />
        </div>
      )}
      {mode === 'ui' && <Script store={store} />}
    </div>
  );
}

/** Writes a new source: through the editor when there is one, else straight into the store. */
function write(store: Store, next: string, at?: number, typing = false) {
  const s = store.get();
  if (next === s.source) return;
  if (store.editor) {
    store.editor.replace(next, typing);
    // The text editor's change reaches the store at once; VS Code's document answers later, so the store takes it now
    // and the echo is the same text.
    if (store.get().source !== next) store.edit(next, at ?? s.cursor);
    else if (at != null) store.cursorAt(at);
  } else store.edit(next, at ?? s.cursor);
}

/**
 * The element in the store's latest parse, for a write at its current place. Labels repeat across steps (a span
 * carried from step to step), so an element is found by its kind and its place among the scene's elements of that kind.
 */
function latest(store: Store, scene: string, el: Element): Element | null {
  const s = store.get();
  const old = s.doc.scenes.find((x) => x.id === scene) ?? s.good.scenes.find((x) => x.id === scene);
  const n = ordinals.get(el);
  if (!old || n == null) return null;
  return old.elements.filter((e) => e.kind === el.kind)[n] ?? null;
}
/** Each rendered element's place among its scene's elements of its kind. */
const ordinals = new WeakMap<Element, number>();
function number(s: Scene) {
  const seen: Record<string, number> = {};
  for (const e of s.elements) ordinals.set(e, (seen[e.kind] = (seen[e.kind] ?? -1) + 1));
}

const statesOf = (s: Scene) => s.elements.filter((e) => e.kind === 'state' && e.parent == null).sort((a, b) => a.range.start - b.range.start);
const FIELD_KINDS = new Set(['text', 'span', 'code']);
/** The stand-in field of a scene whose words sit straight in its body. */
const isScene = (el: { kind: string }) => el.kind === 'scene';

interface Field {
  el: Element;
  kind: 'words' | 'text' | 'span' | 'code';
}
interface Row {
  step: number;
  state: Element | null;
  fields: Field[];
}

/** The rows of a scene: one per step, each with the fields of its words. */
function rowsOf(s: Scene): { every: Field[]; rows: Row[] } {
  number(s);
  const states = statesOf(s);
  const childFields = (parent: string | null, step: number | null) =>
    s.elements.filter((e) => e.parent === parent && FIELD_KINDS.has(e.kind) && (step == null || e.state == null || e.state === step)).map((el) => ({ el, kind: el.kind as Field['kind'] }));
  if (!states.length) {
    const fields = childFields(null, null);
    const sceneEl = { id: `${s.id}/scene`, kind: 'scene', range: s.range } as unknown as Element;
    return { every: [], rows: [{ step: 0, state: null, fields: fields.length ? fields : [{ el: sceneEl, kind: 'words' }] }] };
  }
  return {
    every: s.elements.filter((e) => e.parent == null && FIELD_KINDS.has(e.kind) && e.state == null).map((el) => ({ el, kind: el.kind as Field['kind'] })),
    rows: states.map((st, i) => {
      const kids = childFields(st.id, null);
      return { step: i, state: st, fields: kids.length ? kids : [{ el: st, kind: 'words' }] };
    }),
  };
}

export const Script = memo(function Script({ store }: { store: Store }) {
  const doc = useApp(store, (s) => (s.errors.length ? s.good : s.doc));
  const readOnly = useApp(store, (s) => s.errors.length > 0);
  const source = useApp(store, (s) => s.source);
  const spot = useApp(store, (s) => s.spot);
  const scroller = useRef<HTMLDivElement>(null);

  // A step made current anywhere (stage, thumbnails, scene list) scrolls its row into view, unless focus is in it.
  useEffect(() => {
    if (!spot) return;
    const el = scroller.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(`${spot.scene}|${spot.step}`)}"]`);
    if (!el || el.contains(document.activeElement)) return;
    const box = el.getBoundingClientRect();
    const view = scroller.current!.getBoundingClientRect();
    if (box.top < view.top || box.bottom > view.bottom) el.scrollIntoView({ block: 'center' });
  }, [spot]);

  const chapters = new Map(doc.chapters.map((c) => [c.id, c]));
  const carried = useMemo(() => doc.carried, [doc]);
  let lastChapter: string | null = null;

  if (!doc.scenes.length)
    return (
      <div className="sc-script" ref={scroller}>
        <TalkLook store={store} look={doc.look} readOnly={readOnly} />
        <div className="sc-row cur sc-first">
          <div className="sc-words">
            <div className="sc-field words">
              <textarea
                autoFocus
                rows={1}
                placeholder="Words"
                readOnly={readOnly}
                aria-label="Words of the first step"
                value=""
                onChange={(e) => {
                  // The first words make the talk's first scene with one step holding them.
                  const v = e.target.value;
                  const r = addScene(source, doc, null);
                  const d = parseFresh(r.src);
                  const st = d.scenes[d.scenes.length - 1]?.elements.find((x) => x.kind === 'state');
                  const next = st ? setWords(r.src, st, v) : r.src;
                  write(store, next, r.at);
                  requestAnimationFrame(() => {
                    const ta = scroller.current?.querySelector<HTMLTextAreaElement>('[data-row] textarea');
                    if (ta) {
                      ta.focus();
                      ta.setSelectionRange(ta.value.length, ta.value.length);
                    }
                  });
                }}
              />
            </div>
          </div>
        </div>
      </div>
    );

  return (
    <div className={`sc-script${readOnly ? ' ro' : ''}`} ref={scroller}>
      <TalkLook store={store} look={doc.look} readOnly={readOnly} />
      {doc.scenes.map((s, i) => {
        const ch = s.chapter && s.chapter !== lastChapter ? chapters.get(s.chapter) : null;
        lastChapter = s.chapter;
        const next = doc.scenes[i + 1];
        const shared = next ? carried.filter((c) => c.scenes.includes(s.id) && c.scenes.includes(next.id)).map((c) => c.id) : [];
        return (
          <div key={s.id} className="sc-block">
            {ch && <ChapterHead store={store} chapter={ch} doc={doc} readOnly={readOnly} />}
            <SceneBlock store={store} doc={doc} scene={s} index={i} total={doc.scenes.length} spot={spot} readOnly={readOnly} />
            {next && (
              <Tip text={`Plays the change from ${s.label ?? s.id} to ${next.label ?? next.id} on the stage`}>
                <Button
                  className={`sc-seam${shared.length ? ' morph' : ''}`}
                  onPress={() => {
                    const last = Math.max(1, s.states) - 1;
                    store.goTo({ scene: s.id, step: last });
                    setTimeout(() => store.goTo({ scene: next.id, step: 0 }), 50);
                  }}
                >
                  <span className="ln" />
                  <span className="tx">
                    {shared.length ? <Spline size={13} aria-hidden /> : <Scissors size={13} aria-hidden />}
                    Next scene · {shared.length ? `Morph ${shared.join(', ')}` : 'Cut'}
                  </span>
                  <span className="ln" />
                </Button>
              </Tip>
            )}
          </div>
        );
      })}
    </div>
  );
});

const parseFresh = (src: string) => parse(src);

function focusSoon(root: HTMLElement | null, sel: string, last = true) {
  requestAnimationFrame(() => {
    const all = root?.querySelectorAll<HTMLTextAreaElement>(sel);
    const el = all && (last ? all[all.length - 1] : all[0]);
    el?.focus();
  });
}

function TalkLook({ store, look, readOnly }: { store: Store; look: string | null; readOnly: boolean }) {
  const scenes = useApp(store, (s) => s.good.scenes.length);
  return (
    <div className="sc-talk">
      <LookChip store={store} look={look} what="Talk" way="patch" times={scenes} readOnly={readOnly} onSet={(v) => write(store, setTalkLook(store.get().source, v))} />
    </div>
  );
}

function ChapterHead({ store, chapter, doc, readOnly }: { store: Store; chapter: Document['chapters'][number]; doc: Document; readOnly: boolean }) {
  const n = doc.scenes.filter((s) => s.chapter === chapter.id).length;
  const num = doc.chapters.indexOf(chapter) + 1;
  return (
    <div className="sc-chapter">
      <span className="nm">{chapter.label ?? `Chapter ${num}`}</span>
      <LookChip
        store={store}
        look={chapter.look}
        what="Chapter"
        way="patch"
        times={n}
        readOnly={readOnly}
        onSet={(v) => {
          const c = store.get().doc.chapters.find((x) => x.id === chapter.id);
          if (c) write(store, setChapterLook(store.get().source, c, v));
        }}
      />
    </div>
  );
}

const SceneBlock = memo(function SceneBlock({
  store,
  doc,
  scene,
  index,
  total,
  spot,
  readOnly,
}: {
  store: Store;
  doc: Document;
  scene: Scene;
  index: number;
  total: number;
  spot: { scene: string; step: number } | null;
  readOnly: boolean;
}) {
  const phase = useApp(store, (s) => s.updates.scenes[scene.id]?.phase ?? null);
  const allProblems = useApp(store, (s) => s.problems);
  const problems = useMemo(() => allProblems.filter((p) => p.scene === scene.id), [allProblems, scene.id]);
  const { every, rows } = rowsOf(scene);
  const notes = scene.elements.find((e) => e.kind === 'notes' && e.parent == null);
  const [showNotes, setShowNotes] = useState(false);
  const block = useRef<HTMLDivElement>(null);
  const src = () => store.get().source;
  const fresh = () => store.get().doc.scenes.find((s) => s.id === scene.id) ?? null;
  const name = scene.label ?? scene.id;
  return (
    <section className={`sc-scene${spot?.scene === scene.id ? ' cur' : ''}`} ref={block} aria-label={`Scene ${index + 1}, ${name}`}>
      <header className="sc-head">
        <Button className="sc-num" onPress={() => store.goToScene(scene.id)} aria-label={`Show scene ${index + 1} on the stage`}>
          {index + 1}
        </Button>
        <Button className="sc-name" onPress={() => store.goToScene(scene.id)}>
          {name}
        </Button>
        {phase && phase !== 'done' && (
          <Tip text={phase === 'running' ? 'Being designed; shows the details' : phase === 'failed' ? 'The last update failed; shows why, with Retry' : 'Waits for its update; shows the details'}>
            <Button className={`sc-phase ${phase}`} onPress={() => store.openDetails(scene.id)} aria-label={`Update ${phase}`}>
              <i />
            </Button>
          </Tip>
        )}
        {problems.length > 0 && (
          <Tip text={problems[0].title}>
            <Button className="sc-phase problem" onPress={() => store.openProblem(problems[0].id)} aria-label={`Problem: ${problems[0].title}`}>
              <i />
            </Button>
          </Tip>
        )}
        <LookChip
          store={store}
          look={scene.look}
          what="Scene"
          way="redesign"
          times={1}
          readOnly={readOnly}
          onSet={(v) => {
            const s = fresh();
            if (s) write(store, setLookAt(src(), s.range.start, v), s.range.start);
          }}
        />
        <div className="spacer" />
        <Tip text={notes ? 'Speaker notes are under the steps' : 'Adds speaker notes'}>
          <ToggleButton className="ib" isSelected={!!notes || showNotes} isDisabled={!!notes} onChange={setShowNotes} aria-label="Notes">
            <MessageSquareText size={15} aria-hidden />
          </ToggleButton>
        </Tip>
        <MenuTrigger>
          <Button className="ib" aria-label="Scene actions" isDisabled={readOnly}>
            <Ellipsis size={16} aria-hidden />
          </Button>
          <Popover className="dd sc-menu" placement="bottom end">
            <Menu
              className="sc-mlist"
              onAction={(k) => {
                const s = fresh();
                const d = store.get().doc;
                if (!s) return;
                const i = d.scenes.findIndex((x) => x.id === s.id);
                if (k === 'up' && i > 0) write(store, moveScene(src(), d, s.id, d.scenes[i - 1].id));
                if (k === 'down' && i < d.scenes.length - 1) write(store, moveScene(src(), d, s.id, d.scenes[i + 2]?.id ?? null));
                if (k === 'remove') write(store, removeScene(src(), s));
              }}
            >
              <MenuItem id="up" className="sc-mi" isDisabled={index === 0}>
                <ArrowUp size={14} aria-hidden /> Move up
              </MenuItem>
              <MenuItem id="down" className="sc-mi" isDisabled={index === total - 1}>
                <ArrowDown size={14} aria-hidden /> Move down
              </MenuItem>
              <MenuItem id="remove" className="sc-mi danger">
                <Trash2 size={14} aria-hidden /> Remove scene
              </MenuItem>
            </Menu>
          </Popover>
        </MenuTrigger>
      </header>
      {every.length > 0 && (
        <div className="sc-row every">
          <div className="sc-words">
            <div className="sc-every">
              <Layers size={12} aria-hidden /> every step
            </div>
            {every.map((f) => (
              <FieldEdit key={`${f.el.kind}${ordinals.get(f.el)}`} store={store} scene={scene.id} field={f} step={0} readOnly={readOnly} problem={null} />
            ))}
          </div>
        </div>
      )}
      {rows.map((r) => (
        <StepRow key={r.step} store={store} scene={scene} row={r} current={sameSpot(spot, { scene: scene.id, step: r.step })} readOnly={readOnly} problems={problems} canRemove={rows.length > 1} />
      ))}
      <div className="sc-foot">
        <Button
          className="btn ghost sm"
          isDisabled={readOnly}
          onPress={() => {
            const s = fresh();
            if (!s) return;
            const r = addStep(src(), s, Number.MAX_SAFE_INTEGER);
            write(store, r.src, r.at);
            focusSoon(block.current, '.sc-row textarea');
          }}
        >
          <Plus size={14} aria-hidden />
          Step
        </Button>
        <Button
          className="btn ghost sm"
          isDisabled={readOnly}
          onPress={() => {
            const r = addScene(src(), store.get().doc, scene.id);
            write(store, r.src, r.at);
            requestAnimationFrame(() => block.current?.parentElement?.nextElementSibling?.querySelector<HTMLTextAreaElement>('textarea')?.focus());
          }}
        >
          <Plus size={14} aria-hidden />
          Scene
        </Button>
      </div>
      {(notes || showNotes) && (
        <NotesEdit
          store={store}
          text={notes ? dedent(store.get().source, bodyOf(store.get().source, notes)) : ''}
          readOnly={readOnly}
          onSet={(v) => {
            const s = fresh();
            if (s) write(store, setNotes(src(), s, v));
          }}
        />
      )}
    </section>
  );
});

/**
 * One step: a card with its words. Above every step after the first, the click that brings it, with what changes on
 * that click (the step's look); the first step's look sits in its own card.
 */
function StepRow({ store, scene, row, current, readOnly, problems, canRemove }: { store: Store; scene: Scene; row: Row; current: boolean; readOnly: boolean; problems: { id: string; element?: string | null; title: string }[]; canRemove: boolean }) {
  const go = () => {
    if (!current) store.goTo({ scene: scene.id, step: row.step });
  };
  const st = row.state;
  const look = st && (
    <LookChip
      store={store}
      look={st.look}
      what="Step"
      way="redesign"
      times={1}
      readOnly={readOnly}
      onSet={(v) => {
        const e = latest(store, scene.id, st);
        if (e) write(store, setLookAt(store.get().source, e.range.start, v), e.range.start);
      }}
    />
  );
  return (
    <>
      {st && row.step > 0 && (
        <div className="sc-click">
          <MousePointerClick size={14} aria-hidden />
          <span className="tx">Click</span>
          {look}
        </div>
      )}
      <div className={`sc-row${current ? ' cur' : ''}`} data-row={`${scene.id}|${row.step}`} onFocusCapture={go} onPointerDown={go}>
        <div className="sc-words">
          <div className="sc-steph">
            <span className="sc-stepn">Step {row.step + 1}</span>
            {row.step === 0 && look}
            <div className="spacer" />
            {st && canRemove && !readOnly && (
              <Tip text="Removes this step">
                <Button
                  className="ib sm quiet"
                  aria-label={`Remove step ${row.step + 1}`}
                  onPress={() => {
                    const e = latest(store, scene.id, st);
                    if (e) write(store, removeElement(store.get().source, e));
                  }}
                >
                  <Trash2 size={13} aria-hidden />
                </Button>
              </Tip>
            )}
          </div>
          {row.fields.map((f) => (
            <FieldEdit key={`${f.el.kind}${ordinals.get(f.el)}`} store={store} scene={scene.id} field={f} step={row.step} readOnly={readOnly} problem={problems.find((p) => p.element === f.el.id) ?? null} />
          ))}
        </div>
      </div>
    </>
  );
}

/** One piece of words: lines for words, a box for code; every change is written into the source at once. */
function FieldEdit({ store, scene, field, step, readOnly, problem }: { store: Store; scene: string; field: Field; step: number; readOnly: boolean; problem: { id: string; title: string } | null }) {
  const source = useApp(store, (s) => s.source);
  const shown = useMemo(() => dedent(source, bodyOf(source, field.el)), [source, field.el]);
  const [text, setText] = useState(shown);
  const focused = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  // The source is the truth while the field is not being typed in.
  useEffect(() => {
    if (!focused.current) setText(shown);
  }, [shown]);
  const [sel, setSel] = useState<{ line: number; from: number; to: number } | null>(null);
  const kind = field.kind;
  const lookOf = field.el.kind === 'span' ? field.el.look : null;
  const writeText = (v: string) => {
    setText(v);
    const el = isScene(field.el) ? sceneEl(store, scene) : latest(store, scene, field.el);
    if (!el) return;
    write(store, setWords(store.get().source, el, v), el.range.start, true);
  };
  const keys = (e: React.KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && (e.key === 'z' || e.key === 'Z' || e.key === 'y')) {
      // Undo is the source's, not the field's: the field takes what the source holds after it.
      e.preventDefault();
      focused.current = false;
      if (e.key === 'y' || e.shiftKey) store.editor?.redo();
      else store.editor?.undo();
      requestAnimationFrame(() => (focused.current = !!box.current?.contains(document.activeElement)));
      return true;
    }
    if (e.key === 'Escape') {
      (document.activeElement as HTMLElement | null)?.blur();
      return true;
    }
    if (e.key === 'Backspace' && !text && (field.el.kind === 'text' || field.el.kind === 'span')) {
      e.preventDefault();
      const el = latest(store, scene, field.el);
      if (el) write(store, removeElement(store.get().source, el));
      return true;
    }
    return false;
  };
  return (
    <div
      ref={box}
      className={`sc-field ${kind}${problem ? ' prob' : ''}`}
      onFocus={() => (focused.current = true)}
      onBlur={(e) => {
        if (box.current?.contains(e.relatedTarget as Node)) return;
        focused.current = false;
        setText(shown);
        setSel(null);
      }}
    >
      {kind === 'span' && (
        <LookChip
          store={store}
          look={lookOf}
          what="Span"
          way="redesign"
          times={1}
          readOnly={readOnly}
          small
          onSet={(v) => {
            const el = latest(store, scene, field.el);
            if (el) write(store, setLookAt(store.get().source, el.range.start, v), el.range.start);
          }}
        />
      )}
      {kind === 'code' ? (
        <textarea
          className="mono"
          value={text}
          readOnly={readOnly}
          rows={1}
          placeholder="Code"
          spellCheck={false}
          aria-label="Code"
          onChange={(e) => writeText(e.target.value)}
          onKeyDown={(e) => void keys(e)}
        />
      ) : (
        <Lines
          text={text}
          readOnly={readOnly}
          label={kind === 'span' ? `Words with the look ${lookOf ?? ''}` : `Words of step ${step + 1}`}
          onChange={writeText}
          onKeys={keys}
          onSelect={setSel}
        />
      )}
      {problem && (
        <Button className="sc-prob" onPress={() => store.openProblem(problem.id)}>
          {problem.title}
        </Button>
      )}
      {sel && !readOnly && kind !== 'span' && (
        <SpanButton
          onLook={(look) => {
            const el = isScene(field.el) ? null : latest(store, scene, field.el);
            if (!el) return;
            // The selection's offsets in the whole field text: the lines before it, each with its newline and marker.
            const ls = toLines(text);
            let at = 0;
            for (let i = 0; i < sel.line; i++) at += serialize([ls[i]]).length + 1;
            at += markerOf(ls[sel.line]).length;
            write(store, markSpan(store.get().source, el, at + sel.from, at + sel.to, look), el.range.start);
            setSel(null);
          }}
        />
      )}
    </div>
  );
}

/** A line of words and what it is on screen: plain words, a heading (with its level), a list item, a numbered item. */
interface Line {
  kind: 'p' | 'h' | 'li' | 'ol';
  level: number;
  text: string;
}
function toLines(text: string): Line[] {
  return text.split('\n').map((l) => {
    let m = /^(=+)\s+(.*)$/.exec(l);
    if (m) return { kind: 'h', level: m[1].length, text: m[2] };
    m = /^-\s+(.*)$/.exec(l);
    if (m) return { kind: 'li', level: 1, text: m[1] };
    m = /^\+\s+(.*)$/.exec(l);
    if (m) return { kind: 'ol', level: 1, text: m[1] };
    return { kind: 'p', level: 1, text: l };
  });
}
const markerOf = (l: Line) => (l.kind === 'h' ? '='.repeat(l.level) + ' ' : l.kind === 'li' ? '- ' : l.kind === 'ol' ? '+ ' : '');
const serialize = (ls: Line[]) => ls.map((l) => markerOf(l) + l.text).join('\n');

const LINE_KINDS: { id: Line['kind']; label: string; Icon: typeof Pilcrow }[] = [
  { id: 'p', label: 'Text', Icon: Pilcrow },
  { id: 'h', label: 'Heading', Icon: Heading },
  { id: 'li', label: 'List item', Icon: List },
  { id: 'ol', label: 'Numbered item', Icon: ListOrdered },
];

/**
 * Words as lines, each shown as what it is on screen (a heading large, a list item with its bullet) and switched with
 * the button before it; the Typst markers live only in the source. Enter starts a line of the same kind (a heading is
 * followed by text), Backspace at the start joins a line to the one before, the arrows move between lines.
 */
function Lines({ text, readOnly, label, onChange, onKeys, onSelect }: { text: string; readOnly: boolean; label: string; onChange: (v: string) => void; onKeys: (e: React.KeyboardEvent) => boolean; onSelect: (s: { line: number; from: number; to: number } | null) => void }) {
  const lines = useMemo(() => toLines(text), [text]);
  const refs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const focusAt = (i: number, caret: number) =>
    requestAnimationFrame(() => {
      const t = refs.current[i];
      if (!t) return;
      t.focus();
      t.setSelectionRange(caret, caret);
    });
  const set = (next: Line[]) => onChange(serialize(next));
  return (
    <div className="sc-lines" role="group" aria-label={label}>
      {lines.map((l, i) => {
        const K = LINE_KINDS.find((k) => k.id === l.kind)!;
        let n = 0;
        if (l.kind === 'ol') for (let j = i; j >= 0 && lines[j].kind === 'ol'; j--) n++;
        return (
          <div key={i} className={`sc-line ${l.kind}${l.kind === 'h' ? ` h${Math.min(l.level, 3)}` : ''}`}>
            <MenuTrigger>
              <Tip text={`${K.label}: changes what this line is`}>
                <Button className="sc-kind" isDisabled={readOnly} aria-label={`Line ${i + 1}: ${K.label}`}>
                  {l.kind === 'li' ? <span className="dot" /> : l.kind === 'ol' ? <span className="num">{n}.</span> : <K.Icon size={13} aria-hidden />}
                </Button>
              </Tip>
              <Popover className="dd sc-menu" placement="bottom start">
                <Menu className="sc-mlist" onAction={(k) => set(lines.map((x, j) => (j === i ? { ...x, kind: k as Line['kind'], level: 1 } : x)))}>
                  {LINE_KINDS.map(({ id, label: name, Icon }) => (
                    <MenuItem key={id} id={id} className="sc-mi">
                      <Icon size={14} aria-hidden /> {name}
                    </MenuItem>
                  ))}
                </Menu>
              </Popover>
            </MenuTrigger>
            <textarea
              ref={(el) => void (refs.current[i] = el)}
              value={l.text}
              rows={1}
              readOnly={readOnly}
              placeholder={lines.length === 1 ? 'Words' : undefined}
              aria-label={`${label}, line ${i + 1}, ${K.label}`}
              onChange={(e) => set(lines.map((x, j) => (j === i ? { ...x, text: e.target.value.replace(/\n/g, ' ') } : x)))}
              onSelect={(e) => {
                const t = e.currentTarget;
                onSelect(t.selectionEnd > t.selectionStart ? { line: i, from: t.selectionStart, to: t.selectionEnd } : null);
              }}
              onKeyDown={(e) => {
                if (onKeys(e)) return;
                const t = e.currentTarget;
                const at = t.selectionStart;
                const collapsed = at === t.selectionEnd;
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  const next: Line = { kind: l.kind === 'h' ? 'p' : l.kind, level: 1, text: l.text.slice(t.selectionEnd) };
                  set([...lines.slice(0, i), { ...l, text: l.text.slice(0, at) }, next, ...lines.slice(i + 1)]);
                  focusAt(i + 1, 0);
                } else if (e.key === 'Backspace' && collapsed && at === 0 && i > 0) {
                  e.preventDefault();
                  const prev = lines[i - 1];
                  set([...lines.slice(0, i - 1), { ...prev, text: prev.text + l.text }, ...lines.slice(i + 1)]);
                  focusAt(i - 1, prev.text.length);
                } else if (e.key === 'Backspace' && collapsed && at === 0 && l.kind !== 'p') {
                  e.preventDefault();
                  set(lines.map((x, j) => (j === i ? { ...x, kind: 'p', level: 1 } : x)));
                } else if (e.key === 'ArrowUp' && at === 0 && i > 0) {
                  e.preventDefault();
                  focusAt(i - 1, Math.min(at, lines[i - 1].text.length));
                } else if (e.key === 'ArrowDown' && at === l.text.length && i < lines.length - 1) {
                  e.preventDefault();
                  focusAt(i + 1, 0);
                }
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

function sceneEl(store: Store, scene: string): Element | null {
  const s = store.get().doc.scenes.find((x) => x.id === scene);
  return s ? ({ id: `${s.id}/scene`, kind: 'scene', range: s.range } as unknown as Element) : null;
}

/** Selected words get a look of their own: the button opens a field for it. */
function SpanButton({ onLook }: { onLook: (look: string) => void }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState('');
  if (!open)
    return (
      <Button className="sc-spanbtn" onPress={() => setOpen(true)}>
        <WandSparkles size={13} aria-hidden />
        Look for the selection
      </Button>
    );
  return (
    <input
      className="sc-lookin"
      autoFocus
      value={v}
      aria-label="Look of the selected words"
      onChange={(e) => setV(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && v.trim()) onLook(v);
        if (e.key === 'Escape') setOpen(false);
      }}
      onBlur={() => setOpen(false)}
    />
  );
}

function NotesEdit({ text, readOnly, onSet }: { store: Store; text: string; readOnly: boolean; onSet: (v: string) => void }) {
  const [v, setV] = useState(text);
  useEffect(() => setV(text), [text]);
  return (
    <div className="sc-notes">
      <span className="sc-notesl">
        <MessageSquareText size={13} aria-hidden />
        Notes
      </span>
      <textarea value={v} rows={1} readOnly={readOnly} aria-label="Speaker notes" onChange={(e) => setV(e.target.value)} onBlur={() => v !== text && onSet(v)} />
    </div>
  );
}

/** A look: a wand chip with its text; a click edits it in place, with the price of the change beside it. */
function LookChip({ store, look, what, way, times, readOnly, onSet, small = false }: { store: Store; look: string | null; what: string; way: 'patch' | 'redesign'; times: number; readOnly: boolean; onSet: (v: string) => void; small?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(look ?? '');
  const runs = useApp(store, (s) => s.runs);
  const model = useApp(store, (s) => s.settings.models[way]);
  const pricing = usePricing(store);
  useEffect(() => {
    if (!editing) setV(look ?? '');
  }, [look, editing]);
  if (editing) {
    const e = model ? estimate(runs, way, model) : null;
    return (
      <span className={`look editing${small ? ' sm' : ''}`}>
        <WandSparkles size={13} aria-hidden />
        <input
          autoFocus
          value={v}
          aria-label={`${what} look`}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter') ev.currentTarget.blur();
            if (ev.key === 'Escape') {
              setV(look ?? '');
              setEditing(false);
            }
          }}
          onBlur={() => {
            setEditing(false);
            if (v.trim() !== (look ?? '')) onSet(v);
          }}
        />
        {v.trim() !== (look ?? '') && (
          <span className={`price ${way}`}>
            {way === 'patch' ? `Patch${times > 1 ? ` ×${times}` : ''}` : 'Redesign'}
            {model && ` · ${modelName(model)}`}
            {e && ` · ${estimateText(e, times, pricing)}`}
          </span>
        )}
      </span>
    );
  }
  return (
    <Tip text={look ? `Edits the ${what.toLowerCase()}'s look` : `Gives the ${what.toLowerCase()} a look`}>
      <Button className={`look${look ? '' : ' empty'}${small ? ' sm' : ''}`} isDisabled={readOnly} onPress={() => setEditing(true)}>
        <WandSparkles size={13} aria-hidden />
        {look ? (
          <>
            <span className="lk">Look</span>
            <span className="lt">{look}</span>
          </>
        ) : (
          <span className="lt">Add look</span>
        )}
      </Button>
    </Tip>
  );
}
