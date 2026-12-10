import type React from 'react';
import { forwardRef, useRef, useState } from 'react';
import { Button, Dialog, Keyboard, ListBox, ListBoxItem, Popover, Select, SelectValue } from 'react-aria-components';
import { ChevronDown, Coins, Play, RefreshCw, Search } from 'lucide-react';
import { useApp, type Store } from '../app/store';
import { estimate, estimateText } from '../model/estimates';
import { modelName, money } from '../model/format';
import { underLimit } from '../model/settings';
import { round } from '../model/updates';
import { CircleDashed, LoaderCircle, Logo } from '../ui/icons';
import { Tip } from '../ui/Tip';

/** The talk's name (the menu), the update round while one runs, the limit when reached, search, Present. */
export const TopBar = forwardRef<HTMLButtonElement, { store: Store; present?: boolean; searchRef?: React.Ref<HTMLButtonElement> }>(function TopBar({ store, present = true, searchRef }, menuRef) {
  const name = useApp(store, (s) => s.name);
  const dirty = useApp(store, (s) => s.dirty);
  const menuOpen = useApp(store, (s) => s.overlay === 'menu' || s.overlay === 'palette');
  const hasScenes = useApp(store, (s) => s.good.scenes.length > 0);
  return (
    <div className="top">
      <Button ref={menuRef} className={`mbtn${menuOpen ? ' on' : ''}`} onPress={() => store.open(menuOpen ? null : 'menu')} aria-label={`${name}: every action`}>
        <Logo size={20} />
        <span className="nm">{name}</span>
        {dirty && <span className="dirty" aria-label="unsaved changes" />}
        <ChevronDown size={14} className="chev" aria-hidden />
      </Button>
      <div className="spacer" />
      <Activity store={store} />
      <Limit store={store} />
      {/* While the panel is open its own search field is the one to type in; this button keeps its place so the bar
          does not shift, and the palette opens over it. */}
      <Button ref={searchRef} className="srch" style={menuOpen ? { visibility: 'hidden' } : undefined} onPress={() => store.open('palette')} aria-label="Search actions">
        <Search size={14} aria-hidden />
        <span className="l">Search actions</span>
        <Keyboard className="kbd">Ctrl K</Keyboard>
      </Button>
      {present && (
        <Tip text="Presents from this step (Ctrl Enter)">
          <Button className="btn pri" isDisabled={!hasScenes} onPress={() => store.show('present')}>
            <Play size={14} aria-hidden />
            <span className="lbl">Present</span>
          </Button>
        </Tip>
      )}
    </div>
  );
});

/** One segment per scene of the current update round. */
export function Activity({ store }: { store: Store }) {
  const updates = useApp(store, (s) => s.updates);
  const order = useApp(store, (s) => s.good.scenes);
  const r = round(updates, order.map((s) => s.id));
  if (!r.busy) return null;
  return (
    <Tip text="Shows every scene with its update">
      <Button className="act" onPress={() => store.show('overview')} data-testid="activity">
        <LoaderCircle size={14} className="spin" aria-hidden />
        <span className="cause">{updates.cause || 'Updating'}</span>
        <span className="segs" aria-hidden>
          {r.ids.map((id) => {
            const p = updates.scenes[id].phase;
            return <i key={id} className={p === 'done' ? 'done' : p === 'running' ? 'run' : p === 'failed' ? 'fail' : ''} />;
          })}
        </span>
        <small>
          {r.done} of {r.ids.length}
        </small>
      </Button>
    </Tip>
  );
}

/** Automatic updates stopped at the daily limit (or switched off): the meter, and Update with what it would cost,
 *  opening the list of what changed (frame 13). */
function Limit({ store }: { store: Store }) {
  const settings = useApp(store, (s) => s.settings);
  const spend = useApp(store, (s) => s.spend);
  const updates = useApp(store, (s) => s.updates);
  const runs = useApp(store, (s) => s.runs);
  const open = useApp(store, (s) => s.overlay === 'updates');
  const ref = useRef<HTMLButtonElement>(null);
  const waiting = Object.entries(updates.scenes).filter(([, u]) => u.phase === 'stale' && u.due == null).map(([id]) => id);
  const under = underLimit(settings, spend);
  if (under && settings.auto && !waiting.length) return null;
  if (!waiting.length && under) return null;
  const e = estimate(runs, 'patch', settings.models.patch);
  const total = e ? money(((e.usd[0] + e.usd[1]) / 2) * waiting.length, true) : null;
  const full = Math.min(1, spend.usd / Math.max(0.0001, settings.dailyLimitUsd));
  return (
    <>
      {!under && (
        <Tip text="Opens the daily limit in settings">
          <Button className="limchip" onPress={() => store.open('settings')} data-testid="limit">
            <Coins size={14} aria-hidden />
            <span className="meter" role="meter" aria-label="Spent today" aria-valuenow={Math.round(full * 100)}>
              <i style={{ width: `${full * 100}%` }} />
            </span>
            {money(settings.dailyLimitUsd)}
          </Button>
        </Tip>
      )}
      {waiting.length > 0 && (
        <>
          <Button ref={ref} className="btn acc" onPress={() => store.open(open ? null : 'updates')} data-testid="update">
            <RefreshCw size={14} aria-hidden />
            Update {waiting.length === 1 ? '1 scene' : `${waiting.length} scenes`}
            {total && <span className="est">{total}</span>}
            <ChevronDown size={13} aria-hidden />
          </Button>
          <Popover triggerRef={ref} isOpen={open} onOpenChange={(o) => !o && store.close()} placement="bottom end" className="dd updates" offset={6}>
            <Dialog aria-label="Changes waiting for an update">{open && <Waiting store={store} ids={waiting} />}</Dialog>
          </Popover>
        </>
      )}
    </>
  );
}

function Waiting({ store, ids }: { store: Store; ids: string[] }) {
  const settings = useApp(store, (s) => s.settings);
  const spend = useApp(store, (s) => s.spend);
  const updates = useApp(store, (s) => s.updates);
  const runs = useApp(store, (s) => s.runs);
  const canRun = useApp(store, (s) => !!store.generator && !!s.settings.endpoint);
  const [model, setModel] = useState(settings.models.patch);
  const e = estimate(runs, 'patch', model);
  const per = e ? estimateText(e) : null;
  const total = e ? money(((e.usd[0] + e.usd[1]) / 2) * ids.length, true) : null;
  const models = [...new Set([...settings.endpointModels, settings.models.patch].filter(Boolean))];
  const full = Math.min(1, spend.usd / Math.max(0.0001, settings.dailyLimitUsd));
  return (
    <>
      <div className="limrow">
        <Coins size={14} aria-hidden />
        <span>Automatic updates today</span>
        <span className="meter" role="meter" aria-label="Spent today" aria-valuenow={Math.round(full * 100)}>
          <i style={{ width: `${full * 100}%` }} />
        </span>
        <span className="lv">
          {money(spend.usd)} of {money(settings.dailyLimitUsd)}
        </span>
      </div>
      <div className="gh">Changed since the last update</div>
      {ids.map((id) => {
        const u = updates.scenes[id];
        return (
          <Button key={id} className="rw" onPress={() => (store.close(), store.goToScene(id))} aria-label={`${id}: show the scene`}>
            <CircleDashed size={14} aria-hidden />
            <span className="n">{id}</span>
            <span className="k">{u?.phase === 'stale' ? u.why ?? '' : ''}</span>
            <span className="pathc">Patch</span>
            <span className={`e${per ? '' : ' none'}`}>{per ?? 'no estimate yet'}</span>
          </Button>
        );
      })}
      <div className="ft">
        <Select className="mdl" selectedKey={model} onSelectionChange={(k) => setModel(String(k))} aria-label="Model for this update">
          <Button className="btn ghost">
            <SelectValue>{({ selectedText }) => modelName(String(selectedText ?? model))}</SelectValue>
            <ChevronDown size={13} aria-hidden />
          </Button>
          <Popover className="dd" placement="bottom start">
            <ListBox items={models.map((m) => ({ id: m }))} className="mlist">
              {(m) => (
                <ListBoxItem id={m.id} textValue={m.id} className="opt">
                  <span className="o" />
                  {modelName(m.id)}
                </ListBoxItem>
              )}
            </ListBox>
          </Popover>
        </Select>
        <span className="tot">
          Total <b>{total ?? 'no estimate yet'}</b>
        </span>
        <div className="spacer" />
        <Button className="btn pri" isDisabled={!canRun || !model} onPress={() => (store.close(), store.updateNow(ids, 'patch', model))}>
          <RefreshCw size={14} aria-hidden />
          Update {ids.length === 1 ? '1 scene' : `${ids.length} scenes`}
        </Button>
      </div>
    </>
  );
}
