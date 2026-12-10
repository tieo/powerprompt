import { memo } from 'react';
import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { X } from 'lucide-react';
import { pricingOf, useApp, type Store } from '../app/store';
import { modelName, money } from '../model/format';
import { KINDS, split, type Kind } from '../model/spend';

const NAME: Record<Kind, string> = { swap: 'Swap', patch: 'Patch', redesign: 'Redesign' };

/** What this talk cost, by scene, by kind of update and by model, each model split by kind (frame 15). */
export const Spend = memo(function Spend({ store }: { store: Store }) {
  const open = useApp(store, (s) => s.overlay === 'spend');
  return (
    <ModalOverlay isOpen={open} onOpenChange={(o) => !o && store.close()} isDismissable className="scrim">
      <Modal className="dlg spend">
        <Dialog aria-label="Spend">{open && <SpendBody store={store} />}</Dialog>
      </Modal>
    </ModalOverlay>
  );
});

function SpendBody({ store }: { store: Store }) {
  const runs = useApp(store, (s) => s.runs);
  const scenes = useApp(store, (s) => s.good.scenes);
  const today = useApp(store, (s) => s.spend);
  const pricing = useApp(store, pricingOf);
  const S = split(runs, scenes.map((s) => s.id));
  const max = Math.max(0.000001, ...Object.values(S.byScene));
  const paid = scenes.filter((s) => S.byScene[s.id] > 0).length;
  return (
    <>
      <div className="dh">
        <Heading slot="title">Spend</Heading>
        <span className="sub2">This talk</span>
        <div className="spacer" />
        <Button className="ib" slot="close" aria-label="Close spend">
          <X size={16} aria-hidden />
        </Button>
      </div>
      <div className="tot">
        <b>{money(S.total)}</b>
        <span>
          {S.runs} runs on {paid} scenes{S.unknown ? `, ${S.unknown} of unknown cost` : ''}
          {S.included ? `, ${S.included} included in the seat` : ''}
          {pricing === 'metered' && ` · ${money(today.usd)} today in this browser`}
        </span>
      </div>
      <div className="cols2">
        <div>
          <h4>By scene</h4>
          {scenes.map((s, i) => (
            <div className="br" key={s.id}>
              <span className="ix">{i + 1}</span>
              <span className="nm">{s.id}</span>
              <span className="hbar">
                <i style={{ width: `${(100 * S.byScene[s.id]) / max}%` }} />
              </span>
              <span className={`v${S.byScene[s.id] ? '' : ' z'}`}>{money(S.byScene[s.id])}</span>
            </div>
          ))}
        </div>
        <div>
          <h4>By kind of update</h4>
          <div className="stack" role="img" aria-label="Spend by kind of update">
            {KINDS.map((k) => (
              <i key={k} className={`k-${k}`} style={{ flex: Math.max(S.byKind[k].usd, S.total * 0.004) || 1 }} />
            ))}
          </div>
          <div className="lg3">
            {KINDS.map((k) => (
              <span className="lgrow" key={k}>
                <span className={`sw k-${k}`} />
                <span>{NAME[k]}</span>
                <span className="c">{S.byKind[k].runs} runs</span>
                <span className="v">{money(S.byKind[k].usd)}</span>
              </span>
            ))}
          </div>
          <h4>By model</h4>
          {Object.entries(S.byModel).map(([m, by]) => {
            const t = KINDS.reduce((a, k) => a + by[k], 0);
            return (
              <div className="br model" key={m}>
                <span className="nm">{modelName(m)}</span>
                <span className="hbar mbar">
                  {KINDS.map((k) => (
                    <i key={k} className={`k-${k}`} style={{ width: `${(100 * by[k]) / Math.max(S.total, 0.000001)}%` }} />
                  ))}
                </span>
                <span className="v">{money(t)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
