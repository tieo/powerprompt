// The host side: puts the player's frame into a page (a VS Code webview or a web page) and talks to it. Generated
// scene code runs only inside that frame, a sandboxed iframe with an opaque origin, so it reaches neither the host
// page nor its storage, and the host reaches the frame only through messages.
import { CH, type Command, type FromFrame } from './protocol.js';
import type {
  Document,
  DrawingCheck,
  Inspection,
  Measurement,
  PlayerEvents,
  PlayerOptions,
  Position,
  SceneResult,
} from './types.js';

export * from './types.js';
export { expectedLines, toLines, type Line, type Run, type Mark } from './core/lines.js';
export { makePlan, move, entryTime, duration, type Plan, type Pos, type Move } from './core/plan.js';
export { rand, random } from './core/rand.js';
export { wordElements, ownWordsId } from './core/words.js';

declare const __PP_FRAME__: string;

/** The frame document: the player runtime and nothing else. */
export function frameHtml(): string {
  // `</script` inside the runtime would end the script element early.
  const js = __PP_FRAME__.replace(/<\/script/gi, '<\\/script');
  return `<!doctype html><html><head><meta charset="utf-8"></head><body><script>${js}</script></body></html>`;
}

type Handler<K extends keyof PlayerEvents> = (e: PlayerEvents[K]) => void;

export interface Player {
  readonly frame: HTMLIFrameElement;
  /** Resolves once the first step is on screen. */
  readonly ready: Promise<Position>;
  next(): Promise<Position>;
  prev(): Promise<Position>;
  first(): Promise<Position>;
  last(): Promise<Position>;
  /** `at`: when the input that asked for the move happened, as `performance.timeOrigin + performance.now()`; live,
   *  the move's clock starts there. */
  go(scene: string | number, step?: number, at?: number): Promise<Position>;
  play(): Promise<Position>;
  pause(): Promise<Position>;
  /** Shows the current step at t ms on the paused clock. */
  seek(t: number): Promise<Position>;
  /** Moves the paused clock on by ms. */
  tick(ms: number): Promise<Position>;
  /** Shows (scene, step) at t exactly as the live run shows it there, paused, painted when this resolves. */
  still(scene: string | number, step: number, t: number): Promise<Position>;
  /** New words keep the mounted scene and refill it; new results or a changed structure remount it. */
  update(doc: Document, results?: Record<string, SceneResult>): Promise<{ ms: number; remounted: boolean }>;
  position(): Promise<Position>;
  /** Words as shown, orphan elements and fault count, for checks. */
  inspect(): Promise<Inspection>;
  /** Each word element's box on the stage at the current step and its letters cut off by an edge. */
  measure(): Promise<Measurement>;
  /** The stage as it is now, as a JPEG data URL, at `scale` of its size (default 0.5). */
  capture(scale?: number): Promise<string>;
  /** Reads the words back from a drawing of an element's words (`data-pp-draws`), letter by letter. */
  checkDrawing(id: string): Promise<DrawingCheck>;
  on<K extends keyof PlayerEvents>(type: K, fn: Handler<K>): () => void;
  destroy(): void;
}

const KEYS = new Set([
  'ArrowRight',
  'ArrowDown',
  ' ',
  'PageDown',
  'Enter',
  'ArrowLeft',
  'ArrowUp',
  'PageUp',
  'Backspace',
  'Home',
  'End',
]);

export function createPlayer(container: HTMLElement, options: PlayerOptions): Player {
  const hostDoc = container.ownerDocument;
  const win = hostDoc.defaultView!;
  const frame = hostDoc.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('title', 'presentation');
  frame.style.cssText = 'border:0;width:100%;height:100%;display:block';
  // Served from a URL of its own (frameHtml() as a file), the sandboxed frame gets a process of its own in browsers
  // that isolate sandboxed frames; as srcdoc it shares the host page's main thread.
  if (options.frameUrl) frame.src = options.frameUrl;
  else frame.srcdoc = frameHtml();
  let nextId = 1;
  const pending = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>();
  const handlers: { [K in keyof PlayerEvents]: Handler<K>[] } = { state: [], fault: [], warning: [] };
  let booted!: () => void;
  let isBooted = false;
  const boot = new Promise<void>((r) => (booted = r));

  const onMessage = (ev: MessageEvent) => {
    if (ev.source !== frame.contentWindow) return;
    const m = ev.data as FromFrame;
    if (!m || m.ch !== CH) return;
    if ('event' in m) {
      if (m.event === 'boot') {
        isBooted = true;
        booted();
      } else for (const fn of handlers[m.event] as ((d: unknown) => void)[]) fn(m.data);
    } else if ('reply' in m) {
      const p = pending.get(m.reply);
      if (!p) return;
      pending.delete(m.reply);
      if (m.ok) p.resolve(m.value);
      else p.reject(new Error(m.error));
    }
  };
  win.addEventListener('message', onMessage);

  const post = <T>(c: Command) =>
    new Promise<T>((resolve, reject) => {
      const rid = nextId++;
      // A frame removed by destroy() has no window; the command fails as every pending one did.
      if (!frame.contentWindow) return reject(new Error('player destroyed'));
      pending.set(rid, { resolve: resolve as (v: unknown) => void, reject });
      frame.contentWindow.postMessage({ ...c, ch: CH, rid }, '*');
    });
  // Once the frame has booted a command leaves at once, in the caller's task: a microtask later it would wait behind
  // whatever the host queued meanwhile, such as a render of the page around the frame.
  const send = <T>(c: Command): Promise<T> => (isBooted ? post<T>(c) : boot.then(() => post<T>(c)));

  const { keys, frameUrl: _frameUrl, ...frameOptions } = options;
  const onKey = (ev: KeyboardEvent) => {
    if (!KEYS.has(ev.key) || ev.defaultPrevented) return;
    const t = ev.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    ev.preventDefault();
    void send({ cmd: 'key', key: ev.key });
  };
  if (keys !== false) hostDoc.addEventListener('keydown', onKey);

  container.append(frame);
  // The frame gets structured copies of the data, never references into the host.
  const ready = send<Position>({ cmd: 'load', doc: options.doc, results: options.results, options: frameOptions });

  return {
    frame,
    ready,
    next: () => send({ cmd: 'next' }),
    prev: () => send({ cmd: 'prev' }),
    first: () => send({ cmd: 'first' }),
    last: () => send({ cmd: 'last' }),
    go: (scene, step = 0, at) => send({ cmd: 'go', scene, step, at }),
    play: () => send({ cmd: 'play' }),
    pause: () => send({ cmd: 'pause' }),
    seek: (t) => send({ cmd: 'seek', t }),
    tick: (ms) => send({ cmd: 'tick', ms }),
    still: (scene, step, t) => send({ cmd: 'still', scene, step, t }),
    update: (doc, results) => send({ cmd: 'update', doc, results }),
    position: () => send({ cmd: 'position' }),
    inspect: () => send({ cmd: 'inspect' }),
    measure: () => send({ cmd: 'measure' }),
    capture: (scale) => send({ cmd: 'capture', scale }),
    checkDrawing: (id) => send({ cmd: 'checkDrawing', id }),
    on(type, fn) {
      (handlers[type] as unknown[]).push(fn);
      return () => {
        const l = handlers[type] as unknown[];
        const i = l.indexOf(fn);
        if (i >= 0) l.splice(i, 1);
      };
    },
    destroy() {
      win.removeEventListener('message', onMessage);
      hostDoc.removeEventListener('keydown', onKey);
      for (const p of pending.values()) p.reject(new Error('player destroyed'));
      pending.clear();
      frame.remove();
    },
  };
}
