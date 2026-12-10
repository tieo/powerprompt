import { Check } from 'lucide-react';
import type { Problem } from '../fixtures/states';
import type { SceneUpdate } from '../model/updates';
import { CircleDashed, CircleX, LoaderCircle, TriangleAlert } from '../ui/icons';

/** A scene's status on its tile or card, shown only when there is something to know. */
export function Badge({ update, problems, long }: { update?: SceneUpdate; problems: Problem[]; long?: boolean }) {
  if (update?.phase === 'running')
    return (
      <span className="cst work">
        <LoaderCircle size={12} className="spin" aria-hidden />
        {update.way === 'patch' ? 'Patch' : 'Redesign'}
      </span>
    );
  if (update?.phase === 'failed') {
    const code = update.message.match(/^\d{3}/)?.[0];
    return (
      <span className="cst err">
        <CircleX size={12} aria-hidden />
        {long ? short(update.message) : code ?? 'Failed'}
      </span>
    );
  }
  if (update?.phase === 'stale')
    return (
      <span className="cst stale">
        <CircleDashed size={12} aria-hidden />
        Out of date
      </span>
    );
  if (problems.length)
    return (
      <span className="cst prob">
        <TriangleAlert size={12} aria-hidden />
        {problems.length === 1 ? '1 problem' : `${problems.length} problems`}
      </span>
    );
  if (update?.phase === 'done')
    return (
      <span className="cst done">
        <Check size={12} aria-hidden />
        Updated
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
