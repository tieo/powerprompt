// The Sentry browser SDK, set up for GlitchTip: its own handlers of uncaught errors stay off (report.ts catches them
// from the first moment), sessions stay off (GlitchTip drops them), and every event gets the state and the merged
// steps in beforeSend, after the SDK's normalising, which would cut the state at three levels deep.
import {
  breadcrumbsIntegration,
  captureException,
  captureFeedback,
  dedupeIntegration,
  getDefaultIntegrations,
  init,
  makeFetchTransport,
  type BrowserOptions,
  type ErrorEvent,
} from '@sentry/browser';
import { BUILD, reporter, type Outgoing, type Sink } from './report';
import { mergeCrumbs } from './trail';

/** The browser's name and major version from its user agent, for a tag GlitchTip can filter by. */
export function browserOf(ua: string): string {
  const known: [RegExp, string][] = [
    [/Edg\/(\d+)/, 'Edge'],
    [/OPR\/(\d+)/, 'Opera'],
    [/SamsungBrowser\/(\d+)/, 'Samsung Internet'],
    [/(?:Firefox|FxiOS)\/(\d+)/, 'Firefox'],
    [/(?:Chrome|CriOS|Chromium)\/(\d+)/, 'Chrome'],
    [/Version\/(\d+).*Safari\//, 'Safari'],
  ];
  for (const [re, name] of known) {
    const m = re.exec(ua);
    if (m) return `${name} ${m[1]}`;
  }
  return 'unknown';
}

/** Where the page stands now: size, zoom and screen, as tags. */
export function tagsNow(): Record<string, string> {
  const vv = window.visualViewport;
  const w = reporter.where();
  return {
    build: BUILD,
    screen: w.screen,
    overlay: w.overlay,
    viewport: `${innerWidth}x${innerHeight}`,
    dpr: String(Math.round(devicePixelRatio * 100) / 100),
    zoom: String(Math.round((vv?.scale ?? 1) * 1000) / 1000),
    browser: browserOf(navigator.userAgent),
  };
}

/** What GlitchTip titles an issue by ("<type>: <value>"), for reports that come without an Error of their own; set
 *  here, since the minifier renames classes and functions (a bare message was titled "Di"). */
export function typeOf(e: Outgoing): string {
  if (e.kind === 'layout') return `LayoutCheck ${e.tags?.check ?? ''}`.trim();
  if (e.kind === 'player') return 'SceneFault';
  if (e.kind === 'manual') return 'ProblemReport';
  if (e.kind === 'console') return 'ConsoleError';
  return e.tags?.mechanism === 'unhandledrejection' ? 'UnhandledRejection' : 'UncaughtError';
}

const named = (e: Outgoing) => Object.assign(new Error(e.message), { name: typeOf(e) });

type Waiter = { resolve: () => void; reject: (e: Error) => void };

export function connect(dsn: string): Sink {
  const waiting = new Map<string, Waiter>();
  const answers = new Map<string, Error | null>();
  const answer = (id: string, e: Error | null) => {
    const w = waiting.get(id);
    if (w) {
      waiting.delete(id);
      if (e) w.reject(e);
      else w.resolve();
    } else answers.set(id, e);
  };
  const transport: BrowserOptions['transport'] = (options) => {
    const t = makeFetchTransport(options);
    return {
      ...t,
      send: (env) => {
        const id = (env[0] as { event_id?: string }).event_id;
        reporter.note(`posting ${id?.slice(0, 8)}`);
        return Promise.resolve(t.send(env)).then(
          (r) => {
            if (id) {
              const code = r?.statusCode;
              reporter.note(`answered ${id.slice(0, 8)} ${code ?? 'none'}`);
              answer(id, code && code >= 200 && code < 300 ? null : new Error(code ? `the server answered ${code}` : 'held back by the rate limit'));
            }
            return r;
          },
          (e: unknown) => {
            reporter.note(`not sent ${id?.slice(0, 8)}: ${String(e)}`);
            if (id) answer(id, e instanceof Error ? e : new Error(String(e)));
            throw e;
          },
        );
      },
    };
  };

  init({
    dsn,
    release: BUILD,
    environment: location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? 'local' : 'production',
    transport,
    defaultIntegrations: false,
    integrations: [
      ...getDefaultIntegrations({}).filter((i) => !['GlobalHandlers', 'BrowserApiErrors', 'BrowserSession', 'Breadcrumbs', 'Dedupe'].includes(i.name)),
      // Clicks, console and fetch as steps; history is the app's own (one page).
      breadcrumbsIntegration({ dom: true, fetch: true, xhr: false, history: false, sentry: false }),
      dedupeIntegration(),
    ],
    maxBreadcrumbs: 100,
    // The measured numbers nest a few levels (a line's computed style in the editor's box).
    normalizeDepth: 6,
    beforeSend(event: ErrorEvent) {
      reporter.note(`processed ${event.event_id?.slice(0, 8)}`);
      event.tags = { ...tagsNow(), ...event.tags };
      // Report a problem shows the id's first 8 characters; the tag finds the event by them.
      if (event.tags.kind === 'manual' && event.event_id) event.tags.report = event.event_id.slice(0, 8);
      event.breadcrumbs = mergeCrumbs(reporter.trail.all(), event.breadcrumbs ?? [], 100) as ErrorEvent['breadcrumbs'];
      try {
        // Sentry's "state" context, the one GlitchTip keeps whole (contexts of other names lose unknown fields).
        event.contexts = { ...event.contexts, state: { state: { type: 'powerprompt', value: reporter.snapshot() } } };
      } catch (e) {
        event.contexts = { ...event.contexts, state: { state: { type: 'powerprompt', value: { failed: String(e) } } } };
      }
      return event;
    },
  });

  return {
    send(e: Outgoing) {
      const ctx = {
        level: e.level ?? (e.kind === 'manual' ? 'info' : e.kind === 'layout' ? 'warning' : 'error'),
        tags: { kind: e.kind, ...e.tags },
        fingerprint: e.fingerprint,
        contexts: e.data ? { measured: { ...e.data } } : undefined,
      } as const;
      return captureException(e.error instanceof Error ? e.error : named(e), ctx);
    },
    delivered(id: string) {
      if (answers.has(id)) {
        const e = answers.get(id)!;
        answers.delete(id);
        return e ? Promise.reject(e) : Promise.resolve();
      }
      return new Promise<void>((resolve, reject) => {
        waiting.set(id, { resolve, reject });
        setTimeout(() => waiting.get(id) && answer(id, new Error('no answer within 20 s')), 20_000);
      });
    },
    feedback(id: string, note: string) {
      const fid = captureFeedback({ message: note, associatedEventId: id, source: 'report-problem' });
      return this.delivered(fid);
    },
  };
}
