import { memo, useEffect, useState } from 'react';
import { Button } from 'react-aria-components';
import { ChevronLeft, ChevronRight, Maximize, StickyNote, X } from 'lucide-react';
import { useApp, type Store } from '../app/store';
import { stepCount, stepFrom } from '../model/locate';
import { Still, THUMBS_AFTER_MS } from '../stage/PlayerFrame';
import { useLive, useNow } from '../stage/Stage';
import { useBox, useSettled } from './Workspace';

/** Presenter view: the step on stage, the next step, the notes, the time, and the whole talk as one bar. */
export const Present = memo(function Present({ store }: { store: Store }) {
  const doc = useApp(store, (s) => s.good);
  const results = useApp(store, (s) => s.results);
  const spot = useApp(store, (s) => s.spot);
  const { host } = useLive(store);
  const [started] = useState(Date.now());
  const now = useNow(true);
  const [mainRef, main] = useBox<HTMLDivElement>();
  const [sideRef, side] = useBox<HTMLDivElement>();
  // The next step's picture follows a move once the stage's move has played (THUMBS_AFTER_MS); until then it shows
  // the one before, dimmed.
  const settled = useSettled(spot, THUMBS_AFTER_MS);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (['ArrowRight', ' ', 'PageDown', 'ArrowDown', 'Enter'].includes(e.key)) store.stepBy(1);
      else if (['ArrowLeft', 'PageUp', 'ArrowUp', 'Backspace'].includes(e.key)) store.stepBy(-1);
      else if (e.key === 'Escape') store.show('workspace');
      else if (e.key === 'f' || e.key === 'F') toggleFullscreen();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store]);

  const scene = doc.scenes.find((s) => s.id === spot?.scene);
  if (!scene || !spot) return null;
  const k = doc.scenes.indexOf(scene);
  const next = stepFrom(doc, spot, 1);
  const settledNext = settled && doc.scenes.some((s) => s.id === settled.scene) ? stepFrom(doc, settled, 1) : next;
  const pictured = settledNext ?? next;
  const behind = !!pictured && (pictured.scene !== next?.scene || pictured.step !== next?.step);
  const notes = scene.elements.filter((e) => e.kind === 'notes').map((e) => e.words?.plain ?? '').join('\n\n');
  // The column's box less its padding (24 px left and top).
  const w = Math.max(0, Math.min(main.width - 24, ((main.height - 24) * 16) / 9));
  const elapsed = Math.floor((now - started) / 1000);
  return (
    <div className="pres" data-testid="present" tabIndex={-1}>
      <div className="ph">
        <span className="clock" aria-label="elapsed">
          {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
        </span>
        <div className="spacer" />
        <span className="muted">
          {k + 1} / {doc.scenes.length}
        </span>
        <span className="sn">{scene.id}</span>
        <span className="muted">
          step {spot.step + 1} of {stepCount(scene)}
        </span>
        <div className="spacer" />
        <Button className="ib" aria-label="Full screen (F)" onPress={toggleFullscreen}>
          <Maximize size={17} aria-hidden />
        </Button>
        <Button className="ib" aria-label="End the presentation (Esc)" onPress={() => store.show('workspace')}>
          <X size={18} aria-hidden />
        </Button>
      </div>
      <div className="cur" ref={mainRef}>
        <div className="stg big" style={{ width: w, height: Math.round((w * 9) / 16) }}>
          <div className="sc" ref={host} style={{ width: w, height: Math.round((w * 9) / 16) }} />
        </div>
      </div>
      <div className="side" ref={sideRef}>
        <div className="lab">
          Next
          {next ? (
            <>
              <span className="nx">{next.scene}</span>
              step {next.step + 1}
            </>
          ) : (
            <span className="nx">End</span>
          )}
        </div>
        {next && pictured && side.width > 0 && (
          <Button className="nextstill" aria-label="Next step" aria-busy={behind || undefined} onPress={() => store.stepBy(1)}>
            <span className="stg">
              <Still key={pictured.scene} doc={doc} results={results} scene={pictured.scene} step={pictured.step} width={side.width - 28} />
            </span>
          </Button>
        )}
        <div className="lab">
          <StickyNote size={13} aria-hidden />
          Notes
        </div>
        <div className="notes">{notes}</div>
      </div>
      <div className="pf">
        <Button className="ib" aria-label="Previous step" onPress={() => store.stepBy(-1)}>
          <ChevronLeft size={18} aria-hidden />
        </Button>
        <div className="talkbar" role="group" aria-label="Every step of the talk">
          {doc.scenes.map((s, i) => (
            <span key={s.id} className={`sg${i === k ? ' now' : ''}`} style={{ flex: stepCount(s) }}>
              {Array.from({ length: stepCount(s) }, (_, j) => (
                <Button
                  key={j}
                  className={i < k || (i === k && j <= spot.step) ? 'on' : ''}
                  aria-label={`${s.id}, step ${j + 1}`}
                  onPress={() => store.goTo({ scene: s.id, step: j })}
                />
              ))}
            </span>
          ))}
        </div>
        <Button className="ib" aria-label="Next step" onPress={() => store.stepBy(1)}>
          <ChevronRight size={18} aria-hidden />
        </Button>
      </div>
    </div>
  );
});

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen().catch((e) => console.warn('no full screen', e));
}
