import { Button } from 'react-aria-components';
import type { SceneResult } from '@powerprompt/player';
import type { Document } from '@powerprompt/syntax';
import { useApp, type Store } from '../app/store';
import { neighbours } from '../model/layout';
import { stepCount } from '../model/locate';
import { Badge } from './Badge';
import { Still } from './PlayerFrame';

/** The scenes around the one on stage, each on its last step; the one on stage is among them, marked, in its place. */
export function Rail({ store, doc, results, scene, count, width, behind = false }: { store: Store; doc: Document; results: Record<string, SceneResult>; scene: string; count: number; width: number; behind?: boolean }) {
  const updates = useApp(store, (s) => s.updates);
  const problems = useApp(store, (s) => s.problems);
  const order = doc.scenes.map((s) => s.id);
  const ids = neighbours(order, scene, count);
  const k = order.indexOf(scene);
  if (!ids.length) return null;
  return (
    <div className="rail" data-testid="neighbours" aria-busy={behind || undefined} inert={behind}>
      <div className="rh">
        <span>Scenes</span>
        <span className="ln2" />
        <span>
          {k + 1} / {order.length}
        </span>
      </div>
      <div className="row">
        {ids.map((id) => {
          const sc = doc.scenes.find((s) => s.id === id)!;
          const u = updates.scenes[id];
          return (
            <Button key={id} className={`tile${id === scene ? ' on' : ''}`} aria-current={id === scene || undefined} aria-label={`Scene ${order.indexOf(id) + 1}, ${id}`} onPress={() => store.goToScene(id)} style={{ width }}>
              <span className={`stg${u?.phase === 'failed' ? ' dim' : ''}${u?.phase === 'stale' ? ' stale' : ''}`}>
                <Still doc={doc} results={results} scene={id} step={stepCount(sc) - 1} width={width} />
                {u?.phase === 'running' && <span className="prog" />}
                <Badge update={u} problems={problems.filter((p) => p.scene === id)} />
              </span>
              <span className="tn">
                <span className="ix">{order.indexOf(id) + 1}</span>
                <span className="nm">{id}</span>
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
