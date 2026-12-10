import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { mergeProps, useMove } from 'react-aria';
import { EditPane } from '../editor/Script';
import { useApp, type Store } from '../app/store';
import { GAP, previewLayout } from '../model/layout';
import { editorWidth } from '../model/settings';
import { THUMBS_AFTER_MS } from '../stage/PlayerFrame';
import { Rail } from '../stage/Rail';
import { Stage } from '../stage/Stage';
import { Strip } from '../stage/Strip';
import { Toolbar } from '../stage/Toolbar';
import { Setup } from './FirstRun';
import { HostModelsState } from './HostModels';

/** Size of an element's own box, read once per frame at most; nothing inside it feeds back into it. */
export function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    let raf = 0;
    const read = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      setBox((b) => (b.width === Math.round(r.width) && b.height === Math.round(r.height) ? b : { width: Math.round(r.width), height: Math.round(r.height) }));
    };
    read();
    const ro = new ResizeObserver(() => {
      if (!raf) raf = requestAnimationFrame(read);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);
  return [ref, box] as const;
}

/** Below this width the script with its pictures takes the whole width, without the preview beside it. */
export const SOLO_BELOW = 1000;

/** The value after it has held still for `ms`: thumbnails follow typing without refilling on every key. */
export function useSettled<T>(v: T, ms: number): T {
  const [s, setS] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setS(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return s;
}

/** The preview's layout from the pane's own box, less its padding (16 px each side, 16 px below). */
export const paneLayout = (box: { width: number; height: number }, steps: number, others: number) => previewLayout(box.width - 32, box.height - 16, steps, others);

/**
 * The edit pane (Text or the script) beside the preview. VS Code's preview beside its text editor passes `side={null}`,
 * so the preview fills the webview; its script editor keeps the edit pane.
 */
export const Workspace = memo(function Workspace({ store, side }: { store: Store; side?: ReactNode }) {
  const [bodyRef, body] = useBox<HTMLDivElement>();
  const chosen = useApp(store, (s) => s.settings.editorWidth);
  const pictures = useApp(store, (s) => s.settings.editMode === 'ui' && s.settings.pictures);
  const E = body.width ? editorWidth(body.width, chosen, pictures) : 0;
  if (side === null)
    return (
      <div className="body" ref={bodyRef} style={{ gridTemplateColumns: '1fr' }}>
        <Preview store={store} />
      </div>
    );
  // Narrow (VS Code beside other panes) with pictures on: the pictures beside the words are the result. The edit
  // pane stays the first child either way, so the text editor in it, and its undo history, stay mounted.
  const solo = side === undefined && pictures && body.width > 0 && body.width < SOLO_BELOW;
  return (
    <div className={`body${solo ? ' solo' : ''}`} ref={bodyRef} style={{ gridTemplateColumns: solo ? '1fr' : `${E}px 0 1fr` }}>
      {side ?? <EditPane store={store} solo={solo} />}
      {!solo && <Splitter store={store} width={E} total={body.width} />}
      {!solo && <Preview store={store} />}
    </div>
  );
});

function Splitter({ store, width, total }: { store: Store; width: number; total: number }) {
  const start = useRef(width);
  const cur = useRef(width);
  cur.current = width;
  const set = (w: number) => store.setSettings({ editorWidth: Math.round(editorWidth(total, w)) });
  const { moveProps } = useMove({
    onMoveStart: () => (start.current = cur.current),
    onMove: (e) => {
      if (e.pointerType === 'keyboard') set(cur.current + e.deltaX * 16);
      else {
        start.current += e.deltaX;
        set(start.current);
      }
    },
  });
  return (
    <div
      className="split-h"
      role="separator"
      aria-orientation="vertical"
      aria-label="Editor width"
      aria-valuenow={width}
      aria-valuemin={280}
      aria-valuemax={Math.max(280, total - 360)}
      tabIndex={0}
      // Captured, so the drag keeps coming here while the pointer crosses the stage's frame.
      {...mergeProps(moveProps, { onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => e.currentTarget.setPointerCapture(e.pointerId) })}
      onDoubleClick={() => store.setSettings({ editorWidth: null })}
    />
  );
}

function Preview({ store }: { store: Store }) {
  const [ref, box] = useBox<HTMLDivElement>();
  const good = useApp(store, (s) => s.good);
  const results = useApp(store, (s) => s.results);
  const spot = useApp(store, (s) => s.spot);
  const endpoint = useApp(store, (s) => s.settings.endpoint);
  const access = useApp(store, (s) => s.access);
  const thumbsDoc = useSettled(good, 300);
  const thumbsResults = useSettled(results, 300);
  const scene = good.scenes.find((s) => s.id === spot?.scene);
  // The steps and the scenes around follow a move to another scene once the stage's move has played; until then
  // they show the scene before it, dimmed and out of reach.
  const settledScene = useSettled(scene?.id, THUMBS_AFTER_MS);
  const thumbScene = settledScene && thumbsDoc.scenes.some((s) => s.id === settledScene) ? settledScene : scene?.id;
  const behind = thumbScene !== scene?.id;
  const L = paneLayout(box, scene?.states ?? 0, good.scenes.length - 1);
  // The host's models (VS Code) stand where the endpoint form goes: words preview while they are listed or missing.
  const models = access ? access.state === 'ready' : !!endpoint;
  if (!models && !good.scenes.length)
    return (
      <div className="pv center" ref={ref}>
        {access ? <HostModelsState store={store} /> : <Setup store={store} />}
      </div>
    );
  return (
    <div className="pv" ref={ref} style={{ gap: GAP }}>
      {box.width > 0 && spot && scene && (
        <>
          <Toolbar store={store} />
          <Stage store={store} width={L.stage} />
          <Strip store={store} doc={thumbsDoc} results={thumbsResults} scene={thumbScene!} width={L.thumb} behind={behind} />
          {models ? (
            <Rail store={store} doc={thumbsDoc} results={thumbsResults} scene={thumbScene!} count={L.tiles} width={L.tile} behind={behind} />
          ) : access ? (
            <HostModelsState store={store} />
          ) : (
            <Setup store={store} compact />
          )}
        </>
      )}
    </div>
  );
}
