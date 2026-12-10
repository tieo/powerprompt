import { Button } from 'react-aria-components';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { SceneResult } from '@powerprompt/player';
import type { Document } from '@powerprompt/syntax';
import { useApp, type Store } from '../app/store';
import { Still } from './PlayerFrame';

/** The scene's steps as thumbnails, the one on stage marked; a step with a problem carries a dot. */
export function Strip({ store, doc, results, scene, width, behind = false }: { store: Store; doc: Document; results: Record<string, SceneResult>; scene: string; width: number; behind?: boolean }) {
  const spot = useApp(store, (s) => s.spot);
  const problems = useApp(store, (s) => s.problems);
  const sc = doc.scenes.find((s) => s.id === scene);
  if (!sc || sc.states < 2 || width <= 0) return null;
  const steps = Array.from({ length: sc.states }, (_, k) => k);
  return (
    <div className="strip" data-testid="steps" aria-busy={behind || undefined} inert={behind}>
      <Button className="ib" aria-label="Previous step" onPress={() => store.stepBy(-1)}>
        <ChevronLeft size={16} aria-hidden />
      </Button>
      {steps.map((k) => (
        <Button
          key={`${scene}:${k}`}
          className={`th${spot?.scene === scene && spot.step === k ? ' on' : ''}`}
          aria-label={`Step ${k + 1}`}
          aria-current={spot?.scene === scene && spot.step === k ? 'step' : undefined}
          onPress={() => store.goTo({ scene, step: k })}
        >
          <span className="stg">
            <Still doc={doc} results={results} scene={scene} step={k} width={width} />
          </span>
          <span className="n">{k + 1}</span>
          {problems.some((p) => p.scene === scene && p.step === k) && <span className="dot" aria-label="has a problem" />}
        </Button>
      ))}
      <Button className="ib" aria-label="Next step" onPress={() => store.stepBy(1)}>
        <ChevronRight size={16} aria-hidden />
      </Button>
    </div>
  );
}
