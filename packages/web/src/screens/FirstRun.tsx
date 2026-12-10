import { useEffect, useState } from 'react';
import { Button, Form, Input, Label, RadioGroup, TextField } from 'react-aria-components';
import { Choice } from '../ui/Choice';
import { KeyRound, Plug } from 'lucide-react';
import type { Store } from '../app/store';
import { modelName } from '../model/format';
import { listModels } from '../model/generate';
import type { Action } from '../model/settings';
import { CircleCheck, CircleX, LoaderCircle, Logo } from '../ui/icons';
import { useEndpointCheck, type Check } from './endpoint';

/** The model each action starts with where the endpoint lists it: patches are small and cheap, the final generation
 *  is the best the user can get (spec/requirements.md S100). */
const PREFERRED: Record<Action, string> = { patch: 'claude-haiku-5-5', redesign: 'claude-sonnet-5-5', final: 'claude-opus-5-5' };

export function defaultModels(models: string[], fallback: string): Record<Action, string> {
  const pick = (a: Action) => (models.includes(PREFERRED[a]) ? PREFERRED[a] : fallback);
  return { patch: pick('patch'), redesign: pick('redesign'), final: pick('final') };
}

/** The page's own relative v1/, which a deployment that forwards a model endpoint there provides. */
const HOSTED = 'v1';

/** No endpoint saved yet: where models come from, and which one is the default. Where the page's host answers at
 *  v1/, that endpoint is taken without asking, since whoever deployed the page set it up for its users. */
export function Setup({ store, compact }: { store: Store; compact?: boolean }) {
  const [probing, setProbing] = useState(true);
  useEffect(() => {
    const ac = new AbortController();
    listModels(HOSTED, '', ac.signal)
      .then((models) => {
        if (models.length) store.setSettings({ endpoint: HOSTED, apiKey: '', endpointModels: models, models: defaultModels(models, models[0]) });
        else setProbing(false);
      })
      // A host without v1/ is the plain static deployment: the form asks for an endpoint, which is the expected path.
      .catch(() => !ac.signal.aborted && setProbing(false));
    return () => ac.abort();
  }, [store]);
  const [endpoint, setEndpoint] = useState('');
  const [key, setKey] = useState('');
  const [model, setModel] = useState<string | null>(null);
  const [check, runCheck] = useEndpointCheck();
  const models = check.state === 'ok' ? check.models : [];
  const pick = model && models.includes(model) ? model : (models[0] ?? null);
  if (probing)
    return (
      <div className={`setup${compact ? ' compact' : ''}`} data-testid="setup" aria-busy>
        <LoaderCircle size={18} className="spin mute" aria-label="Connecting to the model endpoint" />
      </div>
    );
  return (
    <Form
      className={`setup${compact ? ' compact' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!pick) return;
        store.setSettings({ endpoint: endpoint.trim(), apiKey: key, endpointModels: models, models: { ...defaultModels(models, pick), ...(model ? { patch: pick, redesign: pick, final: pick } : {}) } });
      }}
      data-testid="setup"
    >
      {!compact && <Logo size={30} />}
      <h3>Connect a model</h3>
      <TextField className="fld" value={endpoint} onChange={setEndpoint} onBlur={() => runCheck(endpoint, key)} autoFocus={!compact}>
        <Label>Endpoint</Label>
        <div className="inp">
          <Plug size={14} aria-hidden />
          <Input placeholder="v1" />
          <CheckMark check={check} />
        </div>
      </TextField>
      <TextField className="fld" type="password" value={key} onChange={setKey} onBlur={() => endpoint && runCheck(endpoint, key)}>
        <Label>API key</Label>
        <div className="inp">
          <KeyRound size={14} aria-hidden />
          <Input />
        </div>
      </TextField>
      {check.state === 'failed' && <div className="errline">{check.message}</div>}
      {models.length > 0 && (
        <RadioGroup className="fld" value={pick} onChange={setModel}>
          <Label>Default model</Label>
          <div className="radios">
            {models.map((m) => (
              <Choice key={m} value={m} className="rad">
                <span className="o" />
                {modelName(m)}
                <span className="id">{m}</span>
              </Choice>
            ))}
          </div>
        </RadioGroup>
      )}
      <div className="actions">
        <Button type="submit" className="btn pri" isDisabled={!pick}>
          Start writing
        </Button>
      </div>
    </Form>
  );
}

export function CheckMark({ check }: { check: Check }) {
  if (check.state === 'checking') return <LoaderCircle size={14} className="spin mute" aria-label="checking" />;
  if (check.state === 'ok')
    return (
      <span className="ok">
        <CircleCheck size={14} aria-hidden />
        {check.models.length === 1 ? '1 model' : `${check.models.length} models`}
      </span>
    );
  if (check.state === 'failed')
    return (
      <span className="bad">
        <CircleX size={14} aria-hidden />
        No answer
      </span>
    );
  return null;
}
