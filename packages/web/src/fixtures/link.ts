// A talk linked to a folder in each state of spec/ui.yaml folder-link, for ?link= and the playground.
import type { FolderLink } from '../model/sync';

/** `synced`, `writing`, `conflict`, `reconnect`, or `failed:<denied|file-gone|folder-gone|error>`. */
export function fixtureLink(q: string): FolderLink {
  const [phase, failure] = q.split(':') as [FolderLink['phase'], FolderLink['failure']];
  const at = Date.now() - 4000;
  if (phase === 'conflict') return { folder: 'clocks-talk', phase, at, conflict: { file: { added: 3, removed: 1 }, editor: { added: 1, removed: 1 } } };
  if (phase === 'failed')
    return {
      folder: 'clocks-talk',
      phase,
      at,
      failure: failure ?? 'error',
      message: failure === 'error' || !failure ? 'The operation could not be completed because the disk is full.' : undefined,
    };
  return { folder: 'clocks-talk', phase, at };
}
