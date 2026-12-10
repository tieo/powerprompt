// The models a host provides (VS Code's), in place of the endpoint form: listing, listed, none, or failed with the
// host's own words and Retry. In Settings it is one row; in the preview it stands where the first run's form goes.
import { Button } from 'react-aria-components';
import { RefreshCw } from 'lucide-react';
import { useApp, type Store } from '../app/store';
import { CircleCheck, CircleX, LoaderCircle, Logo } from '../ui/icons';

export function HostModelsState({ store, compact }: { store: Store; compact?: boolean }) {
  const a = useApp(store, (s) => s.access);
  if (!a) return null;
  const retry = store.refreshModels && (
    <Button className="btn" onPress={() => store.refreshModels?.()}>
      <RefreshCw size={14} aria-hidden />
      Retry
    </Button>
  );
  if (compact)
    return (
      <span className="hostmodels" data-testid="host-models" data-state={a.state}>
        {a.state === 'listing' && <LoaderCircle size={14} className="spin mute" aria-label={`Asking ${a.name} for its models`} />}
        {a.state === 'ready' && (
          <span className="ok">
            <CircleCheck size={14} aria-hidden />
            {a.name} · {a.models.length === 1 ? '1 model' : `${a.models.length} models`}
          </span>
        )}
        {(a.state === 'none' || a.state === 'failed') && (
          <>
            <span className="bad">
              <CircleX size={14} aria-hidden />
              {a.state === 'none' ? `No language model in ${a.name}` : `${a.name} did not list its models`}
            </span>
            {retry}
          </>
        )}
      </span>
    );
  if (a.state === 'ready') return null;
  return (
    <div className="setup" data-testid="host-models" data-state={a.state} aria-busy={a.state === 'listing' || undefined}>
      <Logo size={30} />
      {a.state === 'listing' ? (
        <LoaderCircle size={18} className="spin mute" aria-label={`Asking ${a.name} for its models`} />
      ) : (
        <>
          <h3>{a.state === 'none' ? `No language model in ${a.name}` : `${a.name} did not list its models`}</h3>
          {a.message && <div className="errline">{a.message}</div>}
          <div className="actions">{retry}</div>
        </>
      )}
    </div>
  );
}
