// The endpoint check shared by the first run and settings: on blur the endpoint lists its models, and the result
// shows as a count or as the endpoint's own error.
import { useRef, useState } from 'react';
import { listModels } from '../model/generate';

export type Check = { state: 'idle' } | { state: 'checking' } | { state: 'ok'; models: string[] } | { state: 'failed'; message: string };

export function useEndpointCheck(initial: Check = { state: 'idle' }) {
  const [check, setCheck] = useState<Check>(initial);
  const ac = useRef<AbortController | null>(null);
  const run = async (endpoint: string, key: string, onModels?: (m: string[]) => void) => {
    ac.current?.abort();
    if (!endpoint.trim()) return setCheck({ state: 'idle' });
    const c = (ac.current = new AbortController());
    setCheck({ state: 'checking' });
    try {
      const models = await listModels(endpoint.trim(), key, c.signal);
      if (c.signal.aborted) return;
      setCheck({ state: 'ok', models });
      onModels?.(models);
    } catch (e) {
      if (!c.signal.aborted) setCheck({ state: 'failed', message: e instanceof Error ? e.message : String(e) });
    }
  };
  return [check, run] as const;
}
