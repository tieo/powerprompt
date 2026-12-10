// Settings live in this browser, not in the talk: the endpoint and its key, the model for each action, automatic
// updates with their daily limit, the theme and the editor's width.

export type Action = 'patch' | 'redesign' | 'final';
/** `system` follows the operating system's scheme until one is chosen. */
export type Theme = 'system' | 'dark' | 'light';

export interface Settings {
  /** Base URL of an OpenAI compatible API; relative ("v1") resolves against the page. Empty: none saved yet. */
  endpoint: string;
  apiKey: string;
  /** The models the endpoint listed when it was last checked. */
  endpointModels: string[];
  models: Record<Action, string>;
  auto: boolean;
  dailyLimitUsd: number;
  theme: Theme;
  /** Editor width in px; null: the default share of the window. */
  editorWidth: number | null;
  /** How the left part edits the talk: the source text, or the script of steps and their words. */
  editMode: 'text' | 'ui';
  /** Whether the script shows each step's picture beside its words. */
  pictures: boolean;
}

/** What was spent today in this browser, against the daily limit. */
export interface Spend {
  day: string;
  usd: number;
}

export const DEFAULTS: Settings = {
  endpoint: '',
  apiKey: '',
  endpointModels: [],
  models: { patch: '', redesign: '', final: '' },
  auto: true,
  dailyLimitUsd: 0.5,
  theme: 'system',
  editorWidth: null,
  editMode: 'ui',
  pictures: true,
};

const KEY = 'powerprompt.settings';
const SPEND = 'powerprompt.spend';

export function loadSettings(store: Pick<Storage, 'getItem'> | null): Settings {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return DEFAULTS;
    const v = JSON.parse(raw) as Partial<Settings>;
    return { ...DEFAULTS, ...v, models: { ...DEFAULTS.models, ...v.models } };
  } catch (e) {
    // Settings that do not read back are reported and replaced by the defaults, which the next change saves over.
    console.error('settings unreadable', e);
    return DEFAULTS;
  }
}

export function saveSettings(store: Pick<Storage, 'setItem'> | null, s: Settings) {
  try {
    store?.setItem(KEY, JSON.stringify(s));
  } catch (e) {
    console.error('settings not saved', e);
  }
}

export const today = (now = new Date()) => now.toISOString().slice(0, 10);

export function loadSpend(store: Pick<Storage, 'getItem'> | null, day = today()): Spend {
  try {
    const v = JSON.parse(store?.getItem(SPEND) ?? 'null') as Spend | null;
    return v && v.day === day ? v : { day, usd: 0 };
  } catch {
    return { day, usd: 0 };
  }
}

export function saveSpend(store: Pick<Storage, 'setItem'> | null, s: Spend) {
  try {
    store?.setItem(SPEND, JSON.stringify(s));
  } catch (e) {
    console.error('spend not saved', e);
  }
}

export const underLimit = (s: Settings, spend: Spend) => spend.usd < s.dailyLimitUsd;

/** Editor share of the window: 35 %, at least 440 and at most 720 px, and never more than the window leaves. */
export function editorWidth(windowWidth: number, chosen: number | null, pictures = false): number {
  // Words with a picture beside them need the wider default.
  const w = chosen ?? (pictures ? Math.round(Math.min(860, Math.max(560, windowWidth * 0.45))) : Math.round(Math.min(720, Math.max(440, windowWidth * 0.35))));
  return Math.round(Math.max(280, Math.min(w, windowWidth - (pictures && chosen == null ? 480 : 360))));
}

/** The scheme on screen: the chosen one, else the system's. */
export const shownTheme = (t: Theme, systemDark: boolean): 'dark' | 'light' => (t === 'system' ? (systemDark ? 'dark' : 'light') : t);
