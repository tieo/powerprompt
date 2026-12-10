import { memo, useState } from 'react';
import { Button, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { RefreshCw, X } from 'lucide-react';
import { useApp, type Store } from '../app/store';
import { stepCount } from '../model/locate';
import { Badge } from '../stage/Badge';
import { Still } from '../stage/PlayerFrame';

type Filter = 'all' | 'updating' | 'problems' | 'failed';

/** Every scene by chapter, on its last step, with its status. */
export const Overview = memo(function Overview({ store }: { store: Store }) {
  const doc = useApp(store, (s) => s.good);
  const results = useApp(store, (s) => s.results);
  const updates = useApp(store, (s) => s.updates);
  const problems = useApp(store, (s) => s.problems);
  const spot = useApp(store, (s) => s.spot);
  const canRun = useApp(store, (s) => !!store.generator && !!s.settings.endpoint);
  const [filter, setFilter] = useState<Filter>('all');
  const phase = (id: string) => updates.scenes[id]?.phase;
  const is: Record<Filter, (id: string) => boolean> = {
    all: () => true,
    updating: (id) => phase(id) === 'running' || phase(id) === 'stale',
    problems: (id) => problems.some((p) => p.scene === id),
    failed: (id) => phase(id) === 'failed',
  };
  const ids = doc.scenes.map((s) => s.id);
  const count = (f: Filter) => ids.filter(is[f]).length;
  const chapters = [...doc.chapters.map((c, i) => ({ id: c.id as string | null, title: `Chapter ${i + 1}`, look: c.look })), { id: null, title: 'Outside chapters', look: null }];
  const open = (id: string) => {
    store.show('workspace');
    store.goToScene(id);
  };
  return (
    <div className="ovw" data-testid="overview">
      <div className="ovh">
        <h2>Overview</h2>
        <ToggleButtonGroup selectionMode="single" disallowEmptySelection selectedKeys={[filter]} onSelectionChange={(k) => setFilter([...k][0] as Filter)} aria-label="Show">
          {(['all', 'updating', 'problems', 'failed'] as Filter[]).map((f) => (
            <ToggleButton key={f} id={f} className="fchip" isDisabled={f !== 'all' && !count(f)}>
              {f !== 'all' && <span className={`d ${f}`} />}
              {f === 'all' ? 'All' : f === 'updating' ? 'Updating' : f === 'problems' ? 'Problems' : 'Failed'}
              <b>{count(f)}</b>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <div className="spacer" />
        <Button className="ib" aria-label="Close the overview" onPress={() => store.show('workspace')}>
          <X size={16} aria-hidden />
        </Button>
      </div>
      <div className="ovs">
        {chapters.map((c) => {
          const scenes = doc.scenes.filter((s) => s.chapter === c.id && is[filter](s.id));
          if (!scenes.length) return null;
          return (
            <section className="chap" key={c.id ?? 'none'} aria-label={c.title}>
              <div className="chl">
                <div className="t">{c.title}</div>
                {c.look && <div className="l">{c.look}</div>}
              </div>
              <div className="cards">
                {scenes.map((s) => {
                  const u = updates.scenes[s.id];
                  return (
                    <div className={`card${s.id === spot?.scene ? ' cur' : ''}`} key={s.id}>
                      <Button className="card-open" aria-label={`Scene ${ids.indexOf(s.id) + 1}, ${s.id}`} onPress={() => open(s.id)}>
                        <span className={`stg${u?.phase === 'failed' ? ' dim' : ''}`}>
                          <Still doc={doc} results={results} scene={s.id} step={stepCount(s) - 1} width={192} />
                          {u?.phase === 'running' && <span className="prog" />}
                          <Badge update={u} problems={problems.filter((p) => p.scene === s.id)} long />
                        </span>
                        <span className="meta">
                          <span className="nm">{s.id}</span>
                          {s.states > 1 && (
                            <span className="dots" aria-label={`${s.states} steps`}>
                              {Array.from({ length: s.states }, (_, i) => (
                                <i key={i} />
                              ))}
                            </span>
                          )}
                        </span>
                      </Button>
                      {u?.phase === 'failed' && (
                        <Button className="btn retry" isDisabled={!canRun} onPress={() => store.updateNow([s.id])}>
                          <RefreshCw size={12} aria-hidden />
                          Retry
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
});
