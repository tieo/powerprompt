import { useState, type RefObject } from 'react';
import { Button, Dialog, Popover, RadioGroup, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { Choice } from '../ui/Choice';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { offeredModels, usePricing, useApp, type Store } from '../app/store';
import { estimate, estimateText, basis } from '../model/estimates';
import { modelName } from '../model/format';
import type { Way } from '../model/updates';
import { Tip } from '../ui/Tip';

type Scope = 'scene' | 'chapter' | 'talk';

/** Regenerate with a choice: which scenes, patch or redesign, and a model for this run only (frame 14). */
export function Regenerate({ store, trigger }: { store: Store; trigger: RefObject<HTMLElement | null> }) {
  const open = useApp(store, (s) => s.overlay === 'regenerate');
  return (
    <Popover triggerRef={trigger} isOpen={open} onOpenChange={(o) => !o && store.close()} placement="bottom end" className="dd regen" offset={6}>
      <Dialog aria-label="Regenerate">{open && <RegenerateBody store={store} />}</Dialog>
    </Popover>
  );
}

function RegenerateBody({ store }: { store: Store }) {
  const spot = useApp(store, (s) => s.spot);
  const scenes = useApp(store, (s) => s.good.scenes);
  const settings = useApp(store, (s) => s.settings);
  const runs = useApp(store, (s) => s.runs);
  const [scope, setScope] = useState<Scope>('scene');
  const [way, setWay] = useState<Way>('redesign');
  const def = way === 'patch' ? settings.models.patch : settings.models.redesign;
  const [picked, setPicked] = useState<string | null>(null);
  const model = picked ?? def;
  const here = scenes.find((s) => s.id === spot?.scene);
  const chapter = scenes.filter((s) => here?.chapter != null && s.chapter === here.chapter);
  const ids = scope === 'scene' ? (here ? [here.id] : []) : scope === 'chapter' ? chapter.map((s) => s.id) : scenes.map((s) => s.id);
  const pricing = usePricing(store);
  const offered = useApp(store, offeredModels);
  const est = (w: Way, m: string, n = 1) => {
    const e = estimate(runs, w, m);
    return e ? `${estimateText(e, n, pricing)} · ${basis(e)}` : pricing === 'included' ? 'included' : null;
  };
  const models = [...new Set([...offered, settings.models.patch, settings.models.redesign, settings.models.final].filter(Boolean))];
  const run = () => {
    store.close();
    store.updateNow(ids, way, model);
  };
  return (
    <div onKeyDown={(e) => e.key === 'Enter' && !e.defaultPrevented && ids.length && model && run()}>
      <div className="gh">Scope</div>
      <ToggleButtonGroup className="seg" selectionMode="single" disallowEmptySelection selectedKeys={[scope]} onSelectionChange={(k) => setScope([...k][0] as Scope)} aria-label="Scope">
        <Tip text="A step is part of its scene: the scene is redesigned as a whole">
          <ToggleButton id="state" isDisabled>
            Step
          </ToggleButton>
        </Tip>
        <ToggleButton id="scene">Scene</ToggleButton>
        <ToggleButton id="chapter" isDisabled={!chapter.length}>
          Chapter <b>{chapter.length}</b>
        </ToggleButton>
        <ToggleButton id="talk">
          Talk <b>{scenes.length}</b>
        </ToggleButton>
      </ToggleButtonGroup>
      <RadioGroup value={way} onChange={(v) => setWay(v as Way)} aria-label="Way">
        <div className="gh">Way</div>
        {(['patch', 'redesign'] as Way[]).map((w) => (
          <Choice key={w} value={w} className="opt">
            <span className="o" />
            {w === 'patch' ? 'Patch' : 'Redesign'}
            <Est text={est(w, model, ids.length)} />
          </Choice>
        ))}
      </RadioGroup>
      <RadioGroup value={model} onChange={setPicked} aria-label="Model">
        <div className="gh">Model</div>
        {models.map((m) => (
          <Choice key={m} value={m} className="opt">
            <span className="o" />
            {modelName(m)}
            {m === def && <span className="def">DEFAULT</span>}
            <Est text={est(way, m, ids.length)} />
          </Choice>
        ))}
      </RadioGroup>
      <div className="ft">
        {model !== def && (
          <span className="once">
            <RotateCcw size={13} aria-hidden />
            This run only
          </span>
        )}
        <div className="spacer" />
        <Button className="btn pri" isDisabled={!ids.length || !model} onPress={run}>
          <RefreshCw size={14} aria-hidden />
          {way === 'patch' ? 'Patch' : 'Redesign'} {ids.length > 1 ? `${ids.length} scenes ` : ''}with {modelName(model)}
        </Button>
      </div>
    </div>
  );
}

export const Est = ({ text }: { text: string | null }) => <span className={`est${text ? '' : ' none'}`}>{text ?? 'no estimate yet'}</span>;
