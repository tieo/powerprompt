// A reported state loaded back into the client (test/replay.mjs): the talk, cursor, updates, problems, settings,
// screen and overlay as the report saw them. Results travel as hashes only; a scene's result comes back where the
// example talk holds the same one, else the scene shows its words on a plain stage.
import type { SceneResult } from '@powerprompt/player';
import { shiftTimes, Store, type Overlay, type Screen } from '../app/store';
import { EXAMPLE, EXAMPLE_TALK } from '../fixtures/example';
import { FIXTURE_NOW } from '../fixtures/states';
import { currentResults } from '../storage/files';
import { hash, type Snapshot } from './state';

export function replayStore(snap: Snapshot): { store: Store; after: (store: Store) => void } {
  const st = snap.state;
  const known: Record<string, Partial<SceneResult>> = {};
  for (const talk of [EXAMPLE, EXAMPLE_TALK])
    for (const [id, r] of Object.entries(currentResults(talk))) if (st.results[id] && hash(JSON.stringify(r ?? null)) === st.results[id].hash) known[id] = r;
  const at = Date.parse(snap.at);
  const store = new Store({
    talk: { name: st.name, source: st.source, versions: {}, runs: [] },
    fixture: { results: known, problems: st.problems, updates: shiftTimes(st.updates, FIXTURE_NOW - at), talkName: st.name, spendUsd: st.spend.usd },
    storage: null,
  });
  store.setSettings({ ...st.settings, apiKey: '' });
  return {
    store,
    after(s) {
      s.editor?.moveCursor(st.cursor);
      s.cursorAt(st.cursor);
      if (st.screen !== 'workspace') s.show(st.screen as Screen);
      if (st.overlay && st.overlay !== 'report') s.open(st.overlay as Overlay);
    },
  };
}
