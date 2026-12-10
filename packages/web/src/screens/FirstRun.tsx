import { useState } from 'react';
import { Button, Form, Input, Label, RadioGroup, TextField } from 'react-aria-components';
import { Choice } from '../ui/Choice';
import { KeyRound, Plug } from 'lucide-react';
import type { Store } from '../app/store';
import { modelName } from '../model/format';
import { CircleCheck, CircleX, LoaderCircle, Logo } from '../ui/icons';
import { useEndpointCheck, type Check } from './endpoint';

/** No endpoint saved yet: where models come from, and which one is the default. */
export function Setup({ store, compact }: { store: Store; compact?: boolean }) {
  const [endpoint, setEndpoint] = useState('');
  const [key, setKey] = useState('');
  const [model, setModel] = useState<string | null>(null);
  const [check, runCheck] = useEndpointCheck();
  const models = check.state === 'ok' ? check.models : [];
  const pick = model && models.includes(model) ? model : (models[0] ?? null);
  return (
    <Form
      className={`setup${compact ? ' compact' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        if (!pick) return;
        store.setSettings({ endpoint: endpoint.trim(), apiKey: key, endpointModels: models, models: { patch: pick, redesign: pick, final: pick } });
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
