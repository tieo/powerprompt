// The UI way to edit a talk (spec/ui.yaml, script): one row per step, its words as fields beside its picture.
// Every change is a change of the source text, applied through the text editor (or VS Code's document), so undo,
// the folder and the preview see an ordinary edit.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, Menu, MenuItem, MenuTrigger, Popover, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { ArrowDown, ArrowUp, Code, Ellipsis, Image, Layers, MessageSquareText, Plus, Spline, Trash2, WandSparkles } from 'lucide-react';
import { parse, type Document, type Element, type Scene } from '@powerprompt/syntax';
import { useApp, usePricing, type Store } from '../app/store';
import { estimate, estimateText } from '../model/estimates';
import { modelName } from '../model/format';
import { sameSpot } from '../model/locate';
import { addScene, addStep, bodyOf, dedent, markSpan, moveScene, removeElement, removeScene, setChapterLook, setLookAt, setNotes, setTalkLook, setWords } from '../model/write';
import { Still } from '../stage/PlayerFrame';
import { Tip } from '../ui/Tip';
import { Editor } from './Editor';

const PICTURE = 168;

/** The left part: Text (the source editor) or UI (the script). The editor stays mounted in UI: it holds the undo history. */
export function EditPane({ store, solo = false }: { store: Store; solo?: boolean }) {
  // Where the host keeps the text (VS Code), this pane is always the script.
  const mode = useApp(store, (s) => (store.editAsText ? 'ui' : s.settings.editMode));
  const pictures = useApp(store, (s) => s.settings.pictures);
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
        <div className="spacer" />
        {mode === 'ui' && (
          <Tip text={pictures ? 'Hides the pictures beside the words' : 'Shows each step’s picture beside its words'}>
            <ToggleButton className="btn ghost" isSelected={pictures} onChange={(v) => store.setSettings({ pictures: v })} aria-label="Pictures">
              <Image size={15} aria-hidden />
              Pictures
            </ToggleButton>
          </Tip>
        )}
      </div>
      {!store.editAsText && (
        <div className="ep-text" hidden={mode !== 'text'}>
          <Editor store={store} />
        </div>
      )}
      {mode === 'ui' && <Script store={store} solo={solo} />}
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

export const Script = memo(function Script({ store, solo = false }: { store: Store; solo?: boolean }) {
  const doc = useApp(store, (s) => (s.errors.length ? s.good : s.doc));
  const readOnly = useApp(store, (s) => s.errors.length > 0);
  const source = useApp(store, (s) => s.source);
  const spot = useApp(store, (s) => s.spot);
  const pictures = useApp(store, (s) => s.settings.pictures);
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
          {pictures && <div className="sc-pic paper" style={{ width: PICTURE, height: Math.round((PICTURE * 9) / 16) }} />}
        </div>
      </div>
    );

  return (
    <div className={`sc-script${pictures ? '' : ' nopic'}${readOnly ? ' ro' : ''}`} ref={scroller}>
      <TalkLook store={store} look={doc.look} readOnly={readOnly} />
      {doc.scenes.map((s, i) => {
        const ch = s.chapter && s.chapter !== lastChapter ? chapters.get(s.chapter) : null;
        lastChapter = s.chapter;
        const next = doc.scenes[i + 1];
        const shared = next ? carried.filter((c) => c.scenes.includes(s.id) && c.scenes.includes(next.id)).map((c) => c.id) : [];
        return (
          <div key={s.id} className="sc-block">
            {ch && <ChapterHead store={store} chapter={ch} doc={doc} readOnly={readOnly} />}
            <SceneBlock store={store} doc={doc} scene={s} index={i} total={doc.scenes.length} spot={spot} pictures={pictures} readOnly={readOnly} solo={solo} />
            {next && shared.length > 0 && (
              <Tip text={`Plays the move from ${s.label ?? s.id} into ${next.label ?? next.id}`}>
                <Button
                  className="sc-seam"
                  onPress={() => {
                    const last = Math.max(1, s.states) - 1;
                    store.goTo({ scene: s.id, step: last });
                    setTimeout(() => store.goTo({ scene: next.id, step: 0 }), 50);
                  }}
                >
                  <Spline size={13} aria-hidden />
                  Morph · {shared.join(', ')}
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
  pictures,
  readOnly,
  solo,
}: {
  store: Store;
  doc: Document;
  scene: Scene;
  index: number;
  total: number;
  spot: { scene: string; step: number } | null;
  pictures: boolean;
  readOnly: boolean;
  solo: boolean;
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
          {pictures && <div className="sc-pic none" style={{ width: PICTURE }} />}
        </div>
      )}
      {rows.map((r) => (
        <StepRow key={r.step} store={store} doc={doc} scene={scene} row={r} current={sameSpot(spot, { scene: scene.id, step: r.step })} pictures={pictures} readOnly={readOnly} problems={problems} canRemove={rows.length > 1} solo={solo} />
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

function StepRow({ store, doc, scene, row, current, pictures, readOnly, problems, canRemove, solo }: { store: Store; doc: Document; scene: Scene; row: Row; current: boolean; pictures: boolean; readOnly: boolean; problems: { id: string; element?: string | null; title: string }[]; canRemove: boolean; solo: boolean }) {
  const [rowRef, rowWidth] = useWidth<HTMLDivElement>(solo && current);
  const go = () => {
    if (!current) store.goTo({ scene: scene.id, step: row.step });
  };
  const st = row.state;
  return (
    <div className={`sc-row${current ? ' cur' : ''}`} ref={rowRef} data-row={`${scene.id}|${row.step}`} onFocusCapture={go}>
      <div className="sc-words">
        {st && (
          <div className="sc-steph">
            <span className="sc-stepn">Step {row.step + 1}</span>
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
            <div className="spacer" />
            {canRemove && !readOnly && (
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
        )}
        {row.fields.map((f) => (
          <FieldEdit key={`${f.el.kind}${ordinals.get(f.el)}`} store={store} scene={scene.id} field={f} step={row.step} readOnly={readOnly} problem={problems.find((p) => p.element === f.el.id) ?? null} />
        ))}
      </div>
      {pictures && <Picture store={store} doc={doc} scene={scene.id} step={row.step} onPress={go} current={current} width={solo && current && rowWidth ? rowWidth - 16 : PICTURE} />}
    </div>
  );
}

/** The element's own width while `on`, read once per frame at most; nothing inside it feeds back into it. */
function useWidth<T extends HTMLElement>(on: boolean) {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!on || !ref.current) return;
    const el = ref.current;
    let raf = 0;
    const read = () => {
      raf = 0;
      setW(Math.round(el.getBoundingClientRect().width));
    };
    read();
    const ro = new ResizeObserver(() => (raf ||= requestAnimationFrame(read)));
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [on]);
  return [ref, w] as const;
}

/** A step's picture, drawn once its row comes near the viewport. */
function Picture({ store, doc, scene, step, onPress, current, width }: { store: Store; doc: Document; scene: string; step: number; onPress: () => void; current: boolean; width: number }) {
  const results = useApp(store, (s) => s.results);
  const ref = useRef<HTMLButtonElement>(null);
  const [near, setNear] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current!;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '400px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tip text={current ? 'On the stage' : 'Shows this step on the stage'}>
      <Button ref={ref} className={`sc-pic${current ? ' cur' : ''}`} style={{ width, height: Math.round((width * 9) / 16) }} onPress={onPress} aria-label={`Step ${step + 1} of ${scene}`}>
        {near && <Still doc={doc} results={results} scene={scene} step={step} width={width} />}
      </Button>
    </Tip>
  );
}

/** One piece of words: a field that writes its text into the source on every change. */
function FieldEdit({ store, scene, field, step, readOnly, problem }: { store: Store; scene: string; field: Field; step: number; readOnly: boolean; problem: { id: string; title: string } | null }) {
  const source = useApp(store, (s) => s.source);
  const shown = useMemo(() => (dedent(source, bodyOf(source, field.el))), [source, field.el]);
  const [text, setText] = useState(shown);
  const focused = useRef(false);
  // The source is the truth while the field is not being typed in.
  useEffect(() => {
    if (!focused.current) setText(shown);
  }, [shown]);
  const ta = useRef<HTMLTextAreaElement>(null);
  const [sel, setSel] = useState<[number, number] | null>(null);
  const kind = field.kind;
  const lookOf = field.el.kind === 'span' ? field.el.look : null;
  const writeText = (v: string) => {
    const el = isScene(field.el) ? sceneEl(store, scene) : latest(store, scene, field.el);
    if (!el) return;
    write(store, setWords(store.get().source, el, v), el.range.start, true);
  };
  return (
    <div className={`sc-field ${kind}${problem ? ' prob' : ''}`}>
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
      <div className={`sc-ta${kind === 'code' ? '' : ' marked'}`}>
        {kind !== 'code' && (
          <div className="sc-mark" aria-hidden="true">
            {marked(text)}
          </div>
        )}
        <textarea
          ref={ta}
          className={kind === 'code' ? 'mono' : undefined}
          value={text}
          readOnly={readOnly}
          rows={1}
          placeholder={kind === 'code' ? 'Code' : 'Words'}
          spellCheck={kind !== 'code'}
          aria-label={kind === 'span' ? `Words with the look ${lookOf ?? ''}` : kind === 'code' ? 'Code' : `Words of step ${step + 1}`}
          onFocus={() => (focused.current = true)}
          onBlur={() => {
            focused.current = false;
            setText(shown);
            setSel(null);
          }}
          onChange={(e) => {
            setText(e.target.value);
            writeText(e.target.value);
          }}
          onSelect={(e) => {
            const t = e.currentTarget;
            setSel(t.selectionEnd > t.selectionStart && (kind === 'words' || kind === 'text') ? [t.selectionStart, t.selectionEnd] : null);
          }}
          onKeyDown={(e) => {
            const mod = e.ctrlKey || e.metaKey;
            if (mod && (e.key === 'z' || e.key === 'Z' || e.key === 'y')) {
              // Undo is the source's, not the field's: the field takes what the source holds after it.
              e.preventDefault();
              focused.current = false;
              if (e.key === 'y' || e.shiftKey) store.editor?.redo();
              else store.editor?.undo();
              requestAnimationFrame(() => (focused.current = document.activeElement === ta.current));
              return;
            }
            if (e.key === 'Escape') e.currentTarget.blur();
            if (e.key === 'Backspace' && !text && (field.el.kind === 'text' || field.el.kind === 'span')) {
              e.preventDefault();
              const el = latest(store, scene, field.el);
              if (el) write(store, removeElement(store.get().source, el));
            }
          }}
        />
      </div>
      {problem && (
        <Button className="sc-prob" onPress={() => store.openProblem(problem.id)}>
          {problem.title}
        </Button>
      )}
      {sel && !readOnly && (
        <SpanButton
          onLook={(look) => {
            const el = isScene(field.el) ? null : latest(store, scene, field.el);
            if (el) write(store, markSpan(store.get().source, el, sel[0], sel[1], look), el.range.start);
            setSel(null);
          }}
        />
      )}
    </div>
  );
}

/**
 * The field's text drawn behind its transparent textarea, letter for letter, so Typst markup reads as what it is: a
 * heading line bright, list and heading markers faint. Only colour changes, never the width of a letter.
 */
function marked(text: string) {
  return text.split('\n').map((line, i) => {
    const h = /^(=+\s)(.*)$/.exec(line);
    const li = /^(\s*[-+]\s|\s*\d+\.\s)(.*)$/.exec(line);
    const body = h ? (
      <>
        <span className="mk">{h[1]}</span>
        <span className="hd">{h[2]}</span>
      </>
    ) : li ? (
      <>
        <span className="mk li">{li[1]}</span>
        {li[2]}
      </>
    ) : (
      line
    );
    return (
      <span key={i}>
        {i > 0 && '\n'}
        {body}
      </span>
    );
  });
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
