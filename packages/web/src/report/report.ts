// What goes wrong in the client reaches the deployment's GlitchTip by itself: uncaught errors, rejections, every
// console.error, the player's faults, the layout checks and Report a problem. The DSN comes from report.json beside
// index.html at run time, so any deployment can run without one; the Sentry SDK is only fetched where there is one.
// Every event carries the app's state and its last steps, enough to replay the screen (test/replay.mjs).
import type { Store } from '../app/store';
import { Trail, type Crumb } from './trail';

declare const __BUILD__: string;
/** The git commit the client was built from (vite.config.ts). */
export const BUILD: string = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';

export type Kind = 'error' | 'console' | 'player' | 'layout' | 'manual';

export interface Outgoing {
  kind: Kind;
  /** An Error where there is one; else the message. */
  error?: unknown;
  message: string;
  /** Groups events of one cause in GlitchTip. */
  fingerprint?: string[];
  tags?: Record<string, string>;
  /** Measured numbers and ids, beside the state every event carries. */
  data?: Record<string, unknown>;
  level?: 'error' | 'warning' | 'info';
}

/** The SDK side (sentry.ts), loaded once a DSN is known. */
export interface Sink {
  send(e: Outgoing): string;
  /** Resolves once the event's request was answered with a 2xx; rejects with the reason otherwise. */
  delivered(id: string): Promise<void>;
  feedback(id: string, note: string): Promise<void>;
}

export type Status = 'loading' | 'off' | 'on';

/** A snapshot of the app for an event; filled in by state.ts once the store exists. */
export type Snapshot = () => Record<string, unknown>;

class Reporter {
  status: Status = 'loading';
  private sink: Sink | null = null;
  private queue: Outgoing[] = [];
  private listeners = new Set<() => void>();
  readonly trail = new Trail(100);
  snapshot: Snapshot = () => ({});
  /** The screen and overlay, for the tags; set by watch(). */
  where: () => { screen: string; overlay: string } = () => ({ screen: 'loading', overlay: 'none' });
  /** Kinds already sent this page load, for the checks that report once. */
  private sent = new Set<string>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private setStatus(s: Status) {
    this.status = s;
    for (const l of this.listeners) l();
  }

  /** Sends now, or once the SDK is there; dropped where reporting is off. Answers the event id where it was sent. */
  /** What happened to the last 50 reports on their way out, for the tests and a look in the console (ppReport.log). */
  readonly log: string[] = [];
  note(line: string) {
    this.log.push(`${Math.round(performance.now())} ${line}`);
    if (this.log.length > 50) this.log.shift();
  }

  capture(e: Outgoing): string | null {
    const what = `${e.kind} ${e.message.slice(0, 60)}`;
    if (this.status === 'off') return null;
    if (!this.sink) {
      // Before the SDK came: kept until it does (bounded, an error storm at load must not grow the page).
      if (this.queue.length < 20) this.queue.push(e);
      this.note(`queued ${what}`);
      return null;
    }
    try {
      const id = this.sink.send(e);
      this.note(`captured ${id.slice(0, 8)} ${what}`);
      return id;
    } catch (x) {
      // The SDK itself failed; reporting that through console.error would come back here.
      this.note(`capture failed ${what}: ${String(x)}`);
      return null;
    }
  }

  /** Sends one event of this key per page load. */
  once(key: string, e: Outgoing) {
    if (this.sent.has(key)) return;
    this.sent.add(key);
    this.capture(e);
  }

  crumb(c: Omit<Crumb, 'timestamp'>) {
    this.trail.add(c);
  }

  delivered(id: string) {
    return this.sink ? this.sink.delivered(id) : Promise.reject(new Error('reporting is off'));
  }
  feedback(id: string, note: string) {
    return this.sink ? this.sink.feedback(id, note) : Promise.reject(new Error('reporting is off'));
  }

  attach(sink: Sink) {
    this.sink = sink;
    this.setStatus('on');
    const q = this.queue.splice(0);
    for (const e of q) this.capture(e);
  }
  off(why: string) {
    this.queue = [];
    this.setStatus('off');
    console.info(`powerprompt: error reporting is off (${why})`);
  }
}

export const reporter = new Reporter();

const text = (args: unknown[]) =>
  args
    .map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : typeof a === 'string' ? a : (() => { try { return JSON.stringify(a); } catch { return String(a); } })()))
    .join(' ')
    .slice(0, 500);

/** Errors and console.error from the first moment, before the store or the SDK exist. */
function catchEarly() {
  addEventListener('error', (ev) => {
    // A resource that failed to load comes as an error event without an error.
    if (!ev.error && !ev.message) return;
    reporter.capture({ kind: 'error', error: ev.error ?? ev.message, message: String(ev.message || ev.error), tags: { mechanism: 'onerror' } });
  });
  addEventListener('unhandledrejection', (ev) => {
    const r = ev.reason;
    reporter.capture({ kind: 'error', error: r, message: r instanceof Error ? r.message : text([r]), tags: { mechanism: 'unhandledrejection' } });
  });
  const original = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    original(...args);
    const err = args.find((a): a is Error => a instanceof Error);
    const head = typeof args[0] === 'string' ? args[0] : err ? err.name : 'console.error';
    reporter.capture({ kind: 'console', error: err, message: text(args), fingerprint: ['console', head.slice(0, 80)] });
  };
}

/** Reads report.json and loads the SDK where it names a DSN. Answers once that is decided. */
export async function startReporting(url = new URL('report.json', location.href).href): Promise<Status> {
  catchEarly();
  let dsn: string | null = null;
  try {
    const r = await fetch(url, { cache: 'no-store' });
    if (r.ok) {
      const j = (await r.json()) as { dsn?: unknown };
      if (typeof j?.dsn === 'string' && j.dsn) dsn = j.dsn;
    }
  } catch {
    // No file, a page opened from disk, or a body that is no JSON: all mean no reporting.
  }
  if (!dsn) {
    reporter.off('no dsn in report.json');
    return 'off';
  }
  try {
    const { connect } = await import('./sentry');
    reporter.attach(connect(dsn));
  } catch (e) {
    reporter.off(`the reporting SDK did not load: ${String(e)}`);
  }
  return reporter.status;
}

export type { Store };
