import { forwardRef, useRef, useState } from 'react';
import { Button, Dialog, ListBox, ListBoxItem, Popover, Select, SelectValue } from 'react-aria-components';
import { ChevronDown, Coins, Play, RefreshCw, Sparkles } from 'lucide-react';
import { offeredModels, useApp, useCanRun, usePricing, type Store } from '../app/store';
import { costText, estimate, estimateText } from '../model/estimates';
import { modelName, money } from '../model/format';
import { underLimit } from '../model/settings';
import { round } from '../model/updates';
import { CircleDashed, LoaderCircle, Logo } from '../ui/icons';
import { Tip } from '../ui/Tip';
import type { Talks } from '../app/talk';
import { FolderLink } from './FolderLink';

/** The talk's name (the menu of every action, also Ctrl+K), the update round while one runs, the limit when reached,
 *  the folder the talk is synced with, Present. */
export const TopBar = forwardRef<HTMLButtonElement, { store: Store; talks?: Talks | null; present?: boolean }>(function TopBar({ store, talks = null, present = true }, menuRef) {
  const name = useApp(store, (s) => s.name);
  // With a folder, the folder's own state shows what is not written yet.
  const dirty = useApp(store, (s) => s.dirty && !s.link);
  const menuOpen = useApp(store, (s) => s.overlay === 'menu' || s.overlay === 'palette');
  const hasScenes = useApp(store, (s) => s.good.scenes.length > 0);
  return (
    <div className="top">
      <Tip text="Opens every action, searchable (Ctrl K)">
        <Button ref={menuRef} className={`mbtn${menuOpen ? ' on' : ''}`} onPress={() => store.open(menuOpen ? null : 'menu')} aria-label={`${name}: every action`}>
          <Logo size={20} />
          <span className="nm">{name}</span>
          {dirty && <span className="dirty" aria-label="unsaved changes" />}
          <ChevronDown size={14} className="chev" aria-hidden />
        </Button>
      </Tip>
      <div className="spacer" />
      <Activity store={store} />
      <FirstDesigns store={store} />
      <Limit store={store} />
      <FolderLink store={store} talks={talks} />
      {present && (
        <Tip text="Presents from this step (Ctrl Enter)">
          <Button className="btn pri" aria-label="Present" isDisabled={!hasScenes} onPress={() => store.show('present')}>
            <Play size={14} aria-hidden />
            <span className="lbl">Present</span>
          </Button>
        </Tip>
      )}
    </div>
  );
});

/**
 * The scenes that have no design and no run coming: one press designs them all on the redesign model. Their count and
 * time show before anything runs, since each is a model run of its own.
 */
export function FirstDesigns({ store }: { store: Store }) {
  const scenes = useApp(store, (s) => s.good.scenes);
  const results = useApp(store, (s) => s.results);
  const updates = useApp(store, (s) => s.updates.scenes);
  const model = useApp(store, (s) => s.settings.models.redesign);
  const runs = useApp(store, (s) => s.runs);
  const pricing = usePricing(store);
  const canRun = useCanRun(store);
  const ids = scenes.filter((s) => !results[s.id]?.html && !updates[s.id]).map((s) => s.id);
  if (!ids.length || !model) return null;
  const e = estimate(runs, 'redesign', model);
  return (
    <Tip text={`Generates the slides of ${ids.length === 1 ? 'the 1 scene' : `the ${ids.length} scenes`} that only show their text so far · ${modelName(model)}${e ? ` · all at once, ${estimateText(e, ids.length, pricing)}` : ''}`}>
      <Button className="btn" isDisabled={!canRun} onPress={() => store.updateNow(ids, 'redesign', model)} data-testid="first-designs">
        <Sparkles size={14} aria-hidden />
        <span className="lbl">Generate</span>
        <b className="n">{ids.length}</b>
      </Button>
    </Tip>
  );
}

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
  const pricing = usePricing(store);
  const waiting = Object.entries(updates.scenes).filter(([, u]) => u.phase === 'stale' && u.due == null).map(([id]) => id);
  // A seat has no per-call price, so no daily limit applies to it.
  const under = pricing === 'included' || underLimit(settings, spend);
  if (under && settings.auto && !waiting.length) return null;
  if (!waiting.length && under) return null;
  const e = estimate(runs, 'patch', settings.models.patch);
  const total = pricing === 'included' ? 'included' : e ? money(((e.usd[0] + e.usd[1]) / 2) * waiting.length, true) : null;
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
          <Button
            ref={ref}
            className="btn acc"
            onPress={() => store.open(open ? null : 'updates')}
            data-testid="update"
            aria-label={`Update ${waiting.length === 1 ? '1 scene' : `${waiting.length} scenes`}${total ? `, ${total}` : ''}`}
          >
            <RefreshCw size={14} aria-hidden />
            <span className="lbl">Update {waiting.length === 1 ? '1 scene' : `${waiting.length} scenes`}</span>
            <span className="n" aria-hidden>{waiting.length}</span>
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
  const canRun = useCanRun(store);
  const pricing = usePricing(store);
  const offered = useApp(store, offeredModels);
  const [model, setModel] = useState(settings.models.patch);
  const e = estimate(runs, 'patch', model);
  const per = e ? estimateText(e, 1, pricing) : null;
  const total = pricing === 'included' ? 'included' : e ? costText(((e.usd[0] + e.usd[1]) / 2) * ids.length, pricing, true) : null;
  const models = [...new Set([...offered, settings.models.patch].filter(Boolean))];
  const full = Math.min(1, spend.usd / Math.max(0.0001, settings.dailyLimitUsd));
  return (
    <>
      <div className="limrow" hidden={pricing === 'included'}>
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
