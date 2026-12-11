import { memo, useState } from 'react';
import { Button, Dialog, Heading, Input, Label, ListBox, ListBoxItem, Modal, ModalOverlay, NumberField, Popover, Select, SelectValue, Switch, TextField, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { ChevronDown, X } from 'lucide-react';
import { offeredModels, sourceOf, useApp, usePricing, type Store } from '../app/store';
import { estimate, estimateText, talkEstimate, basis } from '../model/estimates';
import { money, modelName } from '../model/format';
import type { Action, Source } from '../model/settings';
import { CheckMark } from './FirstRun';
import { useEndpointCheck } from './endpoint';
import { HostModelsState } from './HostModels';

const ACTIONS: [Action, string][] = [
  ['patch', 'Patch'],
  ['redesign', 'Scene redesign'],
  ['final', 'Final generation'],
];

/** Settings of this browser: a model per action with its estimate, automatic updates and their limit, the endpoint. */
export const Settings = memo(function Settings({ store }: { store: Store }) {
  const open = useApp(store, (s) => s.overlay === 'settings');
  return (
    <ModalOverlay isOpen={open} onOpenChange={(o) => !o && store.close()} isDismissable className="scrim">
      <Modal className="dlg settings">
        <Dialog aria-label="Settings">
          <SettingsBody store={store} />
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
});

function SettingsBody({ store }: { store: Store }) {
  const s = useApp(store, (x) => x.settings);
  const spend = useApp(store, (x) => x.spend);
  const runs = useApp(store, (x) => x.runs);
  const [endpoint, setEndpoint] = useState(s.endpoint);
  const [check, runCheck] = useEndpointCheck(s.endpointModels.length ? { state: 'ok', models: s.endpointModels } : { state: 'idle' });
  const access = useApp(store, (x) => x.access);
  const offered = useApp(store, offeredModels);
  const source = useApp(store, sourceOf);
  const pricing = usePricing(store);
  const models = access ? offered : check.state === 'ok' ? check.models : s.endpointModels;
  const choices = [...new Set([...models, ...Object.values(s.models).filter(Boolean)])];
  const scenes = useApp(store, (x) => x.good.scenes.length);
  const est = (a: Action, m: string) => {
    if (a === 'final') return talkEstimate(runs, m, scenes, pricing);
    const e = estimate(runs, a, m);
    return e ? `${estimateText(e, 1, pricing)} · ${basis(e)}` : 'no estimate yet';
  };
  const full = Math.min(1, spend.usd / Math.max(0.0001, s.dailyLimitUsd));
  return (
    <>
      <div className="dh">
        <Heading slot="title">Settings</Heading>
        <div className="spacer" />
        <Button className="ib" slot="close" aria-label="Close settings">
          <X size={16} aria-hidden />
        </Button>
      </div>
      <div className="sgrid">
        {source && (
          <>
            <h4>Models from</h4>
            <div className="arow">
              <ToggleButtonGroup
                className="seg src"
                selectionMode="single"
                disallowEmptySelection
                selectedKeys={[source]}
                onSelectionChange={(k) => store.setSource([...k][0] as Source)}
                aria-label="Models from"
              >
                <ToggleButton id="claude-code">Claude Code</ToggleButton>
                <ToggleButton id="vscode">GitHub Copilot</ToggleButton>
              </ToggleButtonGroup>
            </div>
          </>
        )}
        <h4>Models per action</h4>
        <div className="mtable">
          {ACTIONS.map(([a, name]) => {
            const e = s.models[a] ? est(a, s.models[a]) : null;
            return (
              <div className="mrow" key={a}>
                <Select
                  className="mselect"
                  selectedKey={s.models[a] || null}
                  onSelectionChange={(k) => store.setSettings({ models: { ...s.models, [a]: String(k) } })}
                  isDisabled={!choices.length}
                  placeholder="No model"
                >
                  <Label className="an">{name}</Label>
                  <Button className="sel">
                    <SelectValue>{({ selectedText }) => (selectedText ? modelName(String(selectedText)) : 'No model')}</SelectValue>
                    <ChevronDown size={13} aria-hidden />
                  </Button>
                  <Popover className="dd" placement="bottom start">
                    <ListBox items={choices.map((m) => ({ id: m }))} className="mlist">
                      {(m) => (
                        <ListBoxItem id={m.id} textValue={m.id} className="opt">
                          <span className="o" />
                          {modelName(m.id)}
                          <span className={`est${est(a, m.id) ? '' : ' none'}`}>{est(a, m.id) ?? 'no estimate yet'}</span>
                        </ListBoxItem>
                      )}
                    </ListBox>
                  </Popover>
                </Select>
                <span className={`est${e ? '' : ' none'}`}>{e ?? 'no estimate yet'}</span>
              </div>
            );
          })}
        </div>
        <h4>General rules</h4>
        <div className="rules">
          <textarea
            className="rulesin"
            aria-label="General rules for every talk"
            placeholder="Rules for every talk, in your words"
            rows={3}
            defaultValue={s.rules}
            onBlur={(e) => e.currentTarget.value !== s.rules && store.setSettings({ rules: e.currentTarget.value })}
          />
        </div>
        <h4>Automatic updates</h4>
        <div className="arow">
          <Switch className="tgl" isSelected={s.auto} onChange={(auto) => store.setSettings({ auto })} aria-label="Automatic updates">
            <span className="track">
              <i />
            </span>
          </Switch>
          {pricing === 'metered' && (
            <>
              <NumberField
                className="money"
                value={s.dailyLimitUsd}
                onChange={(v) => Number.isFinite(v) && store.setSettings({ dailyLimitUsd: Math.max(0, v) })}
                minValue={0}
                step={0.05}
                formatOptions={{ style: 'currency', currency: 'USD', minimumFractionDigits: 2 }}
              >
                <Label>Daily limit</Label>
                <Input />
              </NumberField>
              <span className={`meter wide${full >= 1 ? ' full' : ''}`} role="meter" aria-label="Spent today" aria-valuenow={Math.round(full * 100)}>
                <i style={{ width: `${full * 100}%` }} />
              </span>
              <span className="lv">{money(spend.usd)} today</span>
            </>
          )}
        </div>
        {access ? (
          <>
            <h4>Models</h4>
            <div className="arow">
              <HostModelsState store={store} compact />
            </div>
            {access.message && (access.state === 'none' || access.state === 'failed') && (
              <>
                <span />
                <div className="errline">{access.message}</div>
              </>
            )}
          </>
        ) : (
          <>
            <h4>Endpoint</h4>
            <div className="arow">
              <TextField
                className="endpoint"
                value={endpoint}
                onChange={setEndpoint}
                onBlur={() => {
                  store.setSettings({ endpoint: endpoint.trim() });
                  void runCheck(endpoint, s.apiKey, (endpointModels) => store.setSettings({ endpointModels }));
                }}
                aria-label="Endpoint"
              >
                <Input className="mono" placeholder="v1" />
              </TextField>
              <CheckMark check={check} />
            </div>
            {check.state === 'failed' && (
              <>
                <span />
                <div className="errline">{check.message}</div>
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}
