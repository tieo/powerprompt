import { forwardRef } from 'react';
import { Button, Keyboard } from 'react-aria-components';
import { ChevronDown, Coins, Play, RefreshCw, Search } from 'lucide-react';
import { useApp, type Store } from '../app/store';
import { estimate } from '../model/estimates';
import { money } from '../model/format';
import { underLimit } from '../model/settings';
import { round } from '../model/updates';
import { LoaderCircle, Logo } from '../ui/icons';
import { Tip } from '../ui/Tip';

/** The talk's name (the menu), the update round while one runs, the limit when reached, search, Present. */
export const TopBar = forwardRef<HTMLButtonElement, { store: Store; present?: boolean }>(function TopBar({ store, present = true }, menuRef) {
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
      <Button className="srch" onPress={() => store.open('palette')} aria-label="Search actions">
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

/** Automatic updates stopped at the daily limit: the meter, and Update with what it would cost. */
function Limit({ store }: { store: Store }) {
  const settings = useApp(store, (s) => s.settings);
  const spend = useApp(store, (s) => s.spend);
  const updates = useApp(store, (s) => s.updates);
  const runs = useApp(store, (s) => s.runs);
  const canRun = useApp(store, (s) => !!store.generator && !!s.settings.endpoint);
  const waiting = Object.entries(updates.scenes).filter(([, u]) => u.phase === 'stale' && u.due == null).map(([id]) => id);
  if (underLimit(settings, spend) && settings.auto) return null;
  if (!waiting.length && underLimit(settings, spend)) return null;
  const e = estimate(runs, 'patch', settings.models.patch);
  const total = e ? money(((e.usd[0] + e.usd[1]) / 2) * waiting.length, true) : null;
  const full = Math.min(1, spend.usd / Math.max(0.0001, settings.dailyLimitUsd));
  return (
    <>
      {!underLimit(settings, spend) && (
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
        <Button className="btn acc" isDisabled={!canRun} onPress={() => store.updateNow(waiting)}>
          <RefreshCw size={14} aria-hidden />
          Update {waiting.length === 1 ? '1 scene' : `${waiting.length} scenes`}
          {total && <span className="est">{total}</span>}
        </Button>
      )}
    </>
  );
}
