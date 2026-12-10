import { useRef } from 'react';
import { Autocomplete, Button, Dialog, Input, ListBox, ListBoxItem, Popover, SearchField, useFilter } from 'react-aria-components';
import { ChevronDown, History, LayoutGrid, RefreshCw, Search } from 'lucide-react';
import { useApp, useCanRun, type Store } from '../app/store';
import { modelName } from '../model/format';
import { Tip } from '../ui/Tip';
import { Regenerate } from '../chrome/Regenerate';

/** Above the stage: the overview, the scene list, and what is done to the scene on stage. */
export function Toolbar({ store }: { store: Store }) {
  const spot = useApp(store, (s) => s.spot);
  const order = useApp(store, (s) => s.good.scenes);
  const model = useApp(store, (s) => s.settings.models.redesign);
  const canRun = useCanRun(store);
  const versions = useApp(store, (s) => (s.spot ? (s.versions[s.spot.scene]?.length ?? 0) : 0));
  const regen = useApp(store, (s) => s.overlay === 'regenerate');
  const chevron = useRef<HTMLButtonElement>(null);
  const k = order.findIndex((s) => s.id === spot?.scene);
  return (
    <div className="sh">
      <Tip text="Shows every scene (Alt O)">
        <Button className="ib" aria-label="Overview" onPress={() => store.show('overview')}>
          <LayoutGrid size={16} aria-hidden />
        </Button>
      </Tip>
      {spot && <SceneList store={store} label={spot.scene} index={k + 1} total={order.length} />}
      <div className="spacer" />
      <Tip text="Shows every result of this scene (Alt V)">
        <Button className="btn ghost" aria-label="Versions" isDisabled={!versions} onPress={() => store.show('versions')}>
          <History size={15} aria-hidden />
          <span className="lbl">Versions</span>
        </Button>
      </Tip>
      <span className="split">
        <Button className="btn" aria-label="Regenerate" isDisabled={!canRun || !spot} onPress={() => spot && store.updateNow([spot.scene], 'redesign')}>
          <RefreshCw size={14} aria-hidden />
          <span className="lbl">Regenerate</span>
        </Button>
        <Button ref={chevron} className={`btn${regen ? ' on' : ''}`} isDisabled={!canRun || !spot} aria-label="Regenerate with a choice of scope, way and model" onPress={() => store.open(regen ? null : 'regenerate')}>
          {model ? modelName(model) : 'Model'}
          <ChevronDown size={13} aria-hidden />
        </Button>
      </span>
      <Regenerate store={store} trigger={chevron} />
    </div>
  );
}

/** The scene name: opens every scene, filterable; Enter or a click jumps to it. */
export function SceneList({ store, label, index, total }: { store: Store; label: string; index: number; total: number }) {
  const ref = useRef<HTMLButtonElement>(null);
  const open = useApp(store, (s) => s.overlay === 'scenes');
  const scenes = useApp(store, (s) => s.good.scenes);
  const { contains } = useFilter({ sensitivity: 'base' });
  return (
    <>
      <Button ref={ref} className="ssel" onPress={() => store.open(open ? null : 'scenes')} aria-label={`Scene ${index} of ${total}, ${label}: all scenes`}>
        <span className="ix">
          {index}/{total}
        </span>
        <span className="nm">{label}</span>
        <ChevronDown size={14} className="chev" aria-hidden />
      </Button>
      <Popover triggerRef={ref} isOpen={open} onOpenChange={(o) => !o && store.close()} placement="bottom start" className="sdd">
        <Dialog aria-label="Scenes">
          <Autocomplete filter={contains}>
            <SearchField className="sq-field" aria-label="Filter scenes" autoFocus>
              <Search size={14} aria-hidden />
              <Input placeholder="Scenes" />
            </SearchField>
            <ListBox
              className="slist"
              aria-label="Scenes"
              items={scenes.map((s, i) => ({ id: s.id, i }))}
              onAction={(id) => {
                store.close();
                store.goToScene(String(id));
              }}
              renderEmptyState={() => <div className="empty">No scene</div>}
            >
              {(it) => (
                <ListBoxItem id={it.id} textValue={it.id} className="opt">
                  <span className="ix">{it.i + 1}</span>
                  <span className="nm">{it.id}</span>
                </ListBoxItem>
              )}
            </ListBox>
          </Autocomplete>
        </Dialog>
      </Popover>
    </>
  );
}
