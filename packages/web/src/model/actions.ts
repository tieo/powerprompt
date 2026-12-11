// Every action of the client, grouped as the menu shows them, with its shortcut; the menu and the Ctrl+K palette
// list and search this one list, so an action is found in one place by its name.

export type ActionId =
  | 'new' | 'example' | 'open' | 'save' | 'rename' | 'import' | 'export-zip'
  | 'undo' | 'redo' | 'find' | 'format' | 'go-to-scene'
  | 'overview' | 'theme'
  | 'next-step' | 'prev-step' | 'regenerate' | 'regenerate-with' | 'versions' | 'next-problem' | 'update-now' | 'cancel-update'
  | 'present' | 'open-on-phone' | 'final-generation'
  | 'export-pdf' | 'export-pptx' | 'export-confluence' | 'export-docs'
  | 'endpoint' | 'models' | 'auto-updates' | 'spend'
  | 'shortcuts' | 'help' | 'report';

export type Icon =
  | 'file-plus' | 'folder-open' | 'save' | 'pencil' | 'upload' | 'download'
  | 'undo' | 'redo' | 'search' | 'list'
  | 'grid' | 'sun'
  | 'right' | 'left' | 'refresh' | 'sparkles' | 'history' | 'warn' | 'stop'
  | 'play' | 'qr' | 'file-down' | 'slides' | 'book' | 'file-text'
  | 'plug' | 'layers' | 'timer' | 'coins' | 'keyboard' | 'help' | 'flag';

export interface ActionDef {
  id: ActionId;
  icon: Icon;
  label: string;
  /** As shown, keys separated by spaces ("Ctrl Shift Z"); matched by `keyOf`. */
  keys?: string;
}

export const GROUPS: { name: string; actions: ActionDef[] }[] = [
  {
    name: 'Talk',
    actions: [
      { id: 'new', icon: 'file-plus', label: 'New talk', keys: 'Alt N' },
      { id: 'example', icon: 'book', label: 'Open example talk' },
      { id: 'open', icon: 'folder-open', label: 'Open talk', keys: 'Ctrl O' },
      { id: 'save', icon: 'save', label: 'Save', keys: 'Ctrl S' },
      { id: 'rename', icon: 'pencil', label: 'Rename talk', keys: 'F2' },
      { id: 'import', icon: 'upload', label: 'Import talk from zip' },
      { id: 'export-zip', icon: 'download', label: 'Download talk as zip' },
    ],
  },
  {
    name: 'Edit',
    actions: [
      { id: 'undo', icon: 'undo', label: 'Undo', keys: 'Ctrl Z' },
      { id: 'redo', icon: 'redo', label: 'Redo', keys: 'Ctrl Shift Z' },
      { id: 'find', icon: 'search', label: 'Find in source', keys: 'Ctrl F' },
      { id: 'format', icon: 'list', label: 'Format talk' },
      { id: 'go-to-scene', icon: 'list', label: 'Go to scene', keys: 'Ctrl P' },
    ],
  },
  {
    name: 'View',
    actions: [
      { id: 'overview', icon: 'grid', label: 'Overview', keys: 'Alt O' },
      { id: 'theme', icon: 'sun', label: 'Theme', keys: 'Ctrl Alt T' },
    ],
  },
  {
    name: 'Scene',
    actions: [
      { id: 'next-step', icon: 'right', label: 'Next step', keys: 'Alt →' },
      { id: 'prev-step', icon: 'left', label: 'Previous step', keys: 'Alt ←' },
      { id: 'regenerate', icon: 'refresh', label: 'Regenerate scene', keys: 'Ctrl Alt R' },
      { id: 'regenerate-with', icon: 'sparkles', label: 'Regenerate with model' },
      { id: 'versions', icon: 'history', label: 'Versions', keys: 'Alt V' },
      { id: 'next-problem', icon: 'warn', label: 'Next problem', keys: 'F8' },
      { id: 'update-now', icon: 'refresh', label: 'Update now' },
      { id: 'cancel-update', icon: 'stop', label: 'Cancel update' },
    ],
  },
  {
    name: 'Present',
    actions: [
      { id: 'present', icon: 'play', label: 'Present', keys: 'Ctrl Enter' },
      { id: 'open-on-phone', icon: 'qr', label: 'Open on phone' },
      { id: 'final-generation', icon: 'sparkles', label: 'Final generation' },
    ],
  },
  {
    name: 'Export',
    actions: [
      { id: 'export-pdf', icon: 'file-down', label: 'Export to PDF' },
      { id: 'export-pptx', icon: 'slides', label: 'Export to PowerPoint' },
      { id: 'export-confluence', icon: 'book', label: 'Export to Confluence' },
      { id: 'export-docs', icon: 'file-text', label: 'Export documentation version' },
    ],
  },
  {
    name: 'Settings',
    actions: [
      { id: 'endpoint', icon: 'plug', label: 'Model endpoint' },
      { id: 'models', icon: 'layers', label: 'Models per action' },
      { id: 'auto-updates', icon: 'timer', label: 'Automatic updates' },
      { id: 'spend', icon: 'coins', label: 'Spend' },
    ],
  },
  {
    name: 'Help',
    actions: [
      { id: 'shortcuts', icon: 'keyboard', label: 'Keyboard shortcuts', keys: 'Ctrl /' },
      { id: 'help', icon: 'help', label: 'Help', keys: 'F1' },
      { id: 'report', icon: 'flag', label: 'Report a problem', keys: 'Ctrl Alt P' },
    ],
  },
];

export const ALL: ActionDef[] = GROUPS.flatMap((g) => g.actions);

export interface Hit {
  group: string;
  action: ActionDef;
  /** Where the query matched in the label, for the highlight. */
  at: number;
}

/** Whether a label holds every word of the query, anywhere. */
export const matches = (label: string, query: string) => {
  const l = label.toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every((w) => l.includes(w));
};

/** Every action whose label holds the query, in menu order. */
export function search(query: string): Hit[] {
  const q = query.trim().toLowerCase();
  const out: Hit[] = [];
  for (const g of GROUPS) for (const a of g.actions) if (matches(a.label, q)) out.push({ group: g.name, action: a, at: q ? a.label.toLowerCase().indexOf(q) : -1 });
  return out;
}

/** The shortcut text of a key event ("Ctrl Shift Z"), in the form `keys` uses. */
export function keyOf(e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>): string {
  const names: Record<string, string> = { ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc', ' ': 'Space' };
  // Letters by their key, since Alt changes the character some layouts type (Alt O is "ø" on a Mac).
  const letter = /^Key[A-Z]$/.test(e.code) && (e.altKey || e.ctrlKey || e.metaKey) ? e.code.slice(3) : null;
  const k = letter ?? names[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  // Shift counts with letters and named keys; with a symbol it is part of how the layout types it ("/" on Shift 7).
  const shift = e.shiftKey && (e.key.length > 1 || /^[a-z]$/i.test(e.key) || letter != null);
  return [e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', shift ? 'Shift' : '', k].filter(Boolean).join(' ');
}

export const byKeys = (keys: string): ActionDef | undefined => ALL.find((a) => a.keys === keys);
