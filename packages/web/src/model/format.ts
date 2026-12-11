// Names and numbers as the UI shows them.

const KNOWN: Record<string, string> = { gpt: 'GPT', claude: '' };

/** The model each alias id last ran as, as the host reported it (`claude-code-sonnet` → `claude-sonnet-5-5`). */
let resolved: Record<string, string> = {};
export const setResolvedModels = (m: Record<string, string> | undefined) => void (resolved = m ?? {});
export const resolvedId = (id: string) => resolved[id] ?? id;

/** `claude-haiku-5-5` as Haiku 5.5, `gpt-5.5` as GPT-5.5, `gemini-3-pro` as Gemini 3 Pro; other ids stay as they are. */
export function modelName(id: string): string {
  // A Claude Code alias reads as the model it last ran as (Sonnet 5.5); before its first run only its family is known.
  const cc = /^claude-code-(\w+)$/.exec(id);
  if (cc) return resolved[id] ? modelName(resolved[id]) : `${cc[1][0].toUpperCase()}${cc[1].slice(1)}`;
  const parts = id.split('-').filter((p) => KNOWN[p] !== '');
  if (!parts.length || parts.some((p) => !/^[a-z0-9.]+$/i.test(p))) return id;
  if (parts[0] === 'gpt') return 'GPT-' + parts.slice(1).join('-');
  const out: string[] = [];
  for (const p of parts) {
    const prev = out[out.length - 1];
    // Version digits split by dashes (5-5) are one version (5.5).
    if (/^\d+$/.test(p) && prev && /^\d+(\.\d+)*$/.test(prev)) out[out.length - 1] = `${prev}.${p}`;
    else out.push(/^\d/.test(p) ? p : p[0].toUpperCase() + p.slice(1));
  }
  return out.join(' ');
}

export function money(usd: number, approx = false): string {
  const v = usd === 0 ? '$0' : usd < 0.01 ? `$${usd.toFixed(3)}` : `$${usd.toFixed(2)}`;
  return approx && usd > 0 ? `~${v}` : v;
}

export function duration(ms: number): string {
  if (ms < 60_000) return `${Math.max(1, Math.round(ms / 1000))} s`;
  const m = Math.round(ms / 6_000) / 10;
  return Number.isInteger(m) ? `${m} min` : `${m.toFixed(1)} min`;
}

/** A talk's name from its file name. */
export const talkName = (file: string) => file.replace(/\.typ$/i, '');
