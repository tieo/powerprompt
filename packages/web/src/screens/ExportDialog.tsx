import { memo, useEffect, useRef, useState } from 'react';
import { Button, Checkbox, Dialog, Heading, Modal, ModalOverlay, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { Check, FileDown, X } from 'lucide-react';
import { useApp, type Store } from '../app/store';
import { KINDS, writeExport, type ExportKind } from '../export';
import { captureReel } from '../export/reel';

/** Exports: pick what it is, which scenes go in, and the file is written from a picture of every step (spec/ui.yaml, export). */
export const ExportDialog = memo(function ExportDialog({ store }: { store: Store }) {
  const open = useApp(store, (s) => s.overlay === 'export');
  return (
    <ModalOverlay isOpen={open} onOpenChange={(o) => !o && store.close()} isDismissable className="scrim">
      <Modal className="dlg small exp">
        <Dialog aria-label="Export">{open && <Body store={store} />}</Dialog>
      </Modal>
    </ModalOverlay>
  );
});

type Phase = { kind: 'idle' } | { kind: 'working'; done: number; total: number } | { kind: 'done'; name: string } | { kind: 'failed'; message: string };

function Body({ store }: { store: Store }) {
  const doc = useApp(store, (s) => s.good);
  const results = useApp(store, (s) => s.results);
  const name = useApp(store, (s) => s.name);
  const [kind, setKind] = useState<ExportKind>(store.exportKind);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(doc.scenes.map((s) => s.id)));
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const steps = doc.scenes.filter((s) => picked.has(s.id)).reduce((n, s) => n + Math.max(1, s.states), 0);
  const undesigned = doc.scenes.filter((s) => picked.has(s.id) && !results[s.id]).length;
  const run = async () => {
    const ctl = (abort.current = new AbortController());
    setPhase({ kind: 'working', done: 0, total: steps });
    try {
      const reel = await captureReel(name, doc, results, doc.scenes.filter((s) => picked.has(s.id)).map((s) => s.id), { signal: ctl.signal, onStep: (done, total) => setPhase({ kind: 'working', done, total }) });
      const f = writeExport(kind, reel);
      await store.saveFile(f.name, f.bytes, f.mime);
      setPhase({ kind: 'done', name: f.name });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return setPhase({ kind: 'idle' });
      console.error('export failed', e);
      setPhase({ kind: 'failed', message: (e as Error).message });
    }
  };
  const working = phase.kind === 'working';
  return (
    <>
      <div className="dh">
        <Heading slot="title">Export</Heading>
        <div className="spacer" />
        <Button className="ib" slot="close" aria-label="Close" onPress={() => abort.current?.abort()}>
          <X size={16} aria-hidden />
        </Button>
      </div>
      <ToggleButtonGroup className="seg2 wrap" selectionMode="single" disallowEmptySelection selectedKeys={[kind]} isDisabled={working} onSelectionChange={(k) => setKind([...k][0] as ExportKind)} aria-label="Export as">
        {(Object.keys(KINDS) as ExportKind[]).map((k) => (
          <ToggleButton key={k} id={k}>
            {KINDS[k].label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <div className="exp-scenes" role="group" aria-label="Scenes to include">
        {doc.scenes.map((s, i) => (
          <Checkbox
            key={s.id}
            className="exp-sc"
            isDisabled={working}
            isSelected={picked.has(s.id)}
            onChange={(on) => setPicked((p) => (on ? new Set([...p, s.id]) : new Set([...p].filter((x) => x !== s.id))))}
          >
            <span className="bx">
              <Check size={12} aria-hidden />
            </span>
            <span className="ix">{i + 1}</span>
            <span className="nm">{s.label ?? s.id}</span>
            <span className="ct">{Math.max(1, s.states)}</span>
          </Checkbox>
        ))}
      </div>
      {working && (
        <div className="exp-bar" role="progressbar" aria-valuemin={0} aria-valuemax={phase.total} aria-valuenow={phase.done}>
          <i style={{ width: `${(phase.done / Math.max(1, phase.total)) * 100}%` }} />
        </div>
      )}
      {phase.kind === 'failed' && <div className="errline">{phase.message}</div>}
      <div className="exp-foot">
        {undesigned > 0 && <span className="exp-warn">{undesigned} without a design: their words on plain paper</span>}
        <div className="spacer" />
        {working ? (
          <Button className="btn" onPress={() => abort.current?.abort()}>
            Cancel
          </Button>
        ) : (
          <Button className="btn pri" isDisabled={!steps} onPress={() => void run()}>
            <FileDown size={15} aria-hidden />
            {phase.kind === 'done' ? 'Export again' : 'Export'}
            <span className="est">{steps} steps</span>
          </Button>
        )}
      </div>
      {phase.kind === 'done' && (
        <div className="exp-done">
          <Check size={14} aria-hidden /> {phase.name}
        </div>
      )}
    </>
  );
}
