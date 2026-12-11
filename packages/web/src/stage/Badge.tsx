import { Check } from 'lucide-react';
import type { Problem } from '../fixtures/states';
import type { SceneUpdate } from '../model/updates';
import { CircleDashed, CircleX, LoaderCircle, TriangleAlert } from '../ui/icons';

/** A scene's status on its tile or card as an icon, shown only when there is something to know; the words are its label for assistive tech. */
export function Badge({ update, problems, long }: { update?: SceneUpdate; problems: Problem[]; long?: boolean }) {
  if (update?.phase === 'running')
    return (
      <span className="cst work" role="img" aria-label={update.way === 'patch' ? 'Patching' : 'Redesigning'}>
        <LoaderCircle size={12} className="spin" aria-hidden />
      </span>
    );
  if (update?.phase === 'failed') {
    return (
      <span className="cst err" role="img" aria-label={update.message}>
        <CircleX size={12} aria-hidden />
        {long && <span className="t">{short(update.message)}</span>}
      </span>
    );
  }
  if (update?.phase === 'stale')
    return (
      <span className="cst stale" role="img" aria-label="Out of date">
        <CircleDashed size={12} aria-hidden />
      </span>
    );
  if (problems.length)
    return (
      <span className="cst prob" role="img" aria-label={problems.length === 1 ? '1 problem' : `${problems.length} problems`}>
        <TriangleAlert size={12} aria-hidden />
        <span className="t">{problems.length}</span>
      </span>
    );
  if (update?.phase === 'done')
    return (
      <span className="cst done" role="img" aria-label="Updated">
        <Check size={12} aria-hidden />
      </span>
    );
  return null;
}

/** "429 rate limit" from "429 Too Many Requests: rate limit reached for requests". */
function short(m: string) {
  const code = m.match(/^\d{3}/)?.[0];
  const rest = m.split(':').slice(1).join(':').trim().split(/\s+/).slice(0, 2).join(' ');
  return code ? `${code}${rest ? ' ' + rest : ''}` : m.split(/\s+/).slice(0, 3).join(' ');
}
