import { memo, useState } from 'react';
import { Button, Dialog, Heading, Modal, ModalOverlay, RadioGroup, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { FileDown, Play, Sparkles, X } from 'lucide-react';
import { offeredModels, useApp, useCanRun, usePricing, type Store } from '../app/store';
import { Est } from '../chrome/Regenerate';
import { estimate, talkEstimate } from '../model/estimates';
import { duration, modelName } from '../model/format';
import { stepCount } from '../model/locate';
import { Still } from '../stage/PlayerFrame';
import { Choice } from '../ui/Choice';

/** Every scene redesigned from a clean start before presenting or exporting, with a model for this run (frame 17). */
export const FinalGeneration = memo(function FinalGeneration({ store }: { store: Store }) {
  const open = useApp(store, (s) => s.overlay === 'final');
  return (
    <ModalOverlay isOpen={open} onOpenChange={(o) => !o && store.close()} isDismissable className="scrim">
      <Modal className="dlg final">
        <Dialog aria-label="Final generation">{open && <Body store={store} />}</Dialog>
      </Modal>
    </ModalOverlay>
  );
});

function Body({ store }: { store: Store }) {
  const doc = useApp(store, (s) => s.good);
  const results = useApp(store, (s) => s.results);
  const settings = useApp(store, (s) => s.settings);
  const runs = useApp(store, (s) => s.runs);
  const canRun = useCanRun(store);
  const def = settings.models.final || settings.models.redesign;
  const [model, setModel] = useState(def);
  const [then, setThen] = useState<'present' | 'stay'>('present');
  const pricing = usePricing(store);
  const offered = useApp(store, offeredModels);
  const models = [...new Set([...offered, settings.models.final, settings.models.redesign].filter(Boolean))];
  const n = doc.scenes.length;
  const time = (m: string) => {
    const e = estimate(runs, 'redesign', m);
    return e ? ` · ${duration(e.ms[0])} to ${duration(e.ms[1])} a scene` : '';
  };
  return (
    <>
      <div className="dh">
        <Heading slot="title">Final generation</Heading>
        <span className="sub2">{n} scenes, each redesigned from a clean start</span>
        <div className="spacer" />
        <Button className="ib" slot="close" aria-label="Close without generating">
          <X size={16} aria-hidden />
        </Button>
      </div>
      <div className="thumbs">
        {doc.scenes.map((s) => (
          <span className="stg" key={s.id}>
            <Still doc={doc} results={results} scene={s.id} step={stepCount(s) - 1} width={112} />
          </span>
        ))}
      </div>
      <RadioGroup value={model} onChange={setModel} aria-label="Model">
        <h4>Model</h4>
        <div className="mlist">
          {models.map((m) => {
            const t = talkEstimate(runs, m, n, pricing);
            return (
              <Choice key={m} value={m} className="opt">
                <span className="o" />
                {modelName(m)}
                {m === def && <span className="def">DEFAULT</span>}
                <Est text={t ? t + time(m) : null} />
              </Choice>
            );
          })}
        </div>
      </RadioGroup>
      <div className="dft">
        <ToggleButtonGroup className="seg2" selectionMode="single" disallowEmptySelection selectedKeys={[then]} onSelectionChange={(k) => setThen([...k][0] as 'present' | 'stay')} aria-label="Afterwards">
          <span>Afterwards</span>
          <ToggleButton id="present">
            <Play size={13} aria-hidden />
            Present
          </ToggleButton>
          <ToggleButton id="export" isDisabled>
            <FileDown size={13} aria-hidden />
            Export
          </ToggleButton>
          <ToggleButton id="stay">Stay</ToggleButton>
        </ToggleButtonGroup>
        <div className="spacer" />
        <Button className="btn pri" isDisabled={!canRun || !model} onPress={() => store.finalGeneration(model, then)}>
          <Sparkles size={14} aria-hidden />
          Generate {n} scenes with {modelName(model)}
        </Button>
      </div>
    </>
  );
}
