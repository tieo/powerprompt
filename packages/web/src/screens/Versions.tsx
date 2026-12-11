import { memo, useRef, useState } from 'react';
import { Button, ListBox, ListBoxItem } from 'react-aria-components';
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, RotateCcw, Sparkles } from 'lucide-react';
import { useApp, type Store } from '../app/store';
import { Regenerate } from '../chrome/Regenerate';
import { duration, modelName, money } from '../model/format';
import { stepCount } from '../model/locate';
import { Still } from '../stage/PlayerFrame';
import type { Version } from '../storage/files';
import clocks from '../fixtures/clocks.json';

/** The measurement runs' marks on the score scale: the best model's average and the reference talks'. */
const REFS = { best: clocks.references.opusAvg, talks: clocks.references.beautyReferencesAvg };

/** Every result of the scene on stage, the current one beside the one picked, with score, cost and time (frame 5). */
export const Versions = memo(function Versions({ store }: { store: Store }) {
  const spot = useApp(store, (s) => s.spot);
  const doc = useApp(store, (s) => s.good);
  const all = useApp(store, (s) => s.versions);
  const trigger = useRef<HTMLButtonElement>(null);
  const scene = doc.scenes.find((s) => s.id === spot?.scene);
  const vs = (spot && all[spot.scene]) || [];
  const cur = vs.length - 1;
  const [picked, setPicked] = useState<number | null>(null);
  const [step, setStep] = useState(spot?.step ?? 0);
  if (!scene || !spot) return null;
  const sel = picked != null && picked < cur ? picked : cur > 0 ? cur - 1 : null;
  const steps = stepCount(scene);
  const back = () => store.show('workspace');
  const results = (v: Version) => ({ [scene.id]: v.result });
  return (
    <div className="vw" data-testid="versions">
      <div className="vmain">
        <div className="vhead">
          <Button className="btn ghost" onPress={back} aria-label={`Back to ${scene.id}`}>
            <ArrowLeft size={15} aria-hidden />
            {scene.id}
          </Button>
          <div className="spacer" />
          {steps > 1 && (
            <div className="vstep">
              <Button className="ib" aria-label="Previous step" isDisabled={step === 0} onPress={() => setStep(step - 1)}>
                <ChevronLeft size={15} aria-hidden />
              </Button>
              <span className="pip" aria-hidden>
                {Array.from({ length: steps }, (_, k) => (
                  <i key={k} className={k === step ? 'on' : ''} />
                ))}
              </span>
              <span>
                Step {step + 1} of {steps}
              </span>
              <Button className="ib" aria-label="Next step" isDisabled={step >= steps - 1} onPress={() => setStep(step + 1)}>
                <ChevronRight size={15} aria-hidden />
              </Button>
            </div>
          )}
        </div>
        <div className="cmp">
          {vs[cur] && <Column title="Current" v={vs[cur]} doc={doc} scene={scene.id} step={step} results={results(vs[cur])} />}
          {sel != null && vs[sel] ? (
            <Column
              title={titleOf(vs[sel], sel)}
              v={vs[sel]}
              doc={doc}
              scene={scene.id}
              step={step}
              results={results(vs[sel])}
              action={
                <Button className="btn pri" onPress={() => (store.restoreVersion(scene.id, sel), setPicked(null))}>
                  <RotateCcw size={14} aria-hidden />
                  Use this version
                </Button>
              }
            />
          ) : (
            <div className="cmpc empty-col" />
          )}
        </div>
        <Chart vs={vs} sel={sel} cur={cur} onPick={setPicked} />
      </div>
      <div className="vside">
        <div className="sh2">THIS SCENE</div>
        <ListBox
          aria-label="Versions of this scene"
          className="vlist"
          selectionMode="single"
          selectedKeys={sel != null ? [String(sel)] : []}
          disabledKeys={[String(cur)]}
          onSelectionChange={(k) => {
            const i = Number([...k][0]);
            if (Number.isFinite(i)) setPicked(i);
          }}
          items={vs.map((v, i) => ({ id: String(i), v, i })).reverse()}
        >
          {({ v, i }) => (
            <ListBoxItem id={String(i)} textValue={titleOf(v, i)} className={`vit${i === cur ? ' cur' : ''}`}>
              <span className="stg">
                <Still doc={doc} results={results(v)} scene={scene.id} step={step} width={112} />
              </span>
              <span>
                <span className="t">
                  {titleOf(v, i)}
                  {i === cur && <span className="curtag">CURRENT</span>}
                </span>
                <span className="m">
                  {v.score != null && (
                    <>
                      <span className="mini">
                        <i style={{ width: `${v.score * 10}%` }} />
                      </span>
                      <span className="sv">{v.score.toFixed(1)}</span>
                    </>
                  )}
                  <span>{v.included ? 'included' : v.costUsd == null ? 'cost unknown' : money(v.costUsd)}</span>
                  <span className="pathc">{v.restores != null ? 'restore' : v.way}</span>
                </span>
              </span>
            </ListBoxItem>
          )}
        </ListBox>
        <Button ref={trigger} className="btn run" onPress={() => store.open('regenerate')}>
          <Sparkles size={14} aria-hidden />
          Run on another model
          <ChevronDown size={13} aria-hidden />
        </Button>
        <Regenerate store={store} trigger={trigger} />
      </div>
    </div>
  );
});

function titleOf(v: Version, i: number) {
  if (v.restores != null) return `Version ${v.restores + 1} again`;
  return `${v.why ?? (i === 0 ? 'First design' : 'Update')}, ${modelName(v.model)}`;
}

function Column({ title, v, doc, scene, step, results, action }: { title: string; v: Version; doc: import('@powerprompt/syntax').Document; scene: string; step: number; results: Record<string, Version['result']>; action?: React.ReactNode }) {
  return (
    <div className="cmpc">
      <div className="hd">
        <span className="t">{title}</span>
        <span className="s">{new Date(v.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
        <div className="spacer" />
        {action}
      </div>
      <span className="stg cmpframe">
        <Still doc={doc} results={results} scene={scene} step={step} width={496} />
      </span>
      <dl className="facts">
        <dt>Score</dt>
        <dd>
          {v.score != null ? (
            <>
              <span className="gauge" role="meter" aria-valuenow={v.score} aria-valuemin={0} aria-valuemax={10} aria-label="Score">
                <span className="tr" />
                <span className="fl" style={{ width: `${v.score * 10}%` }} />
                <span className="tk" style={{ left: `${REFS.best * 10}%` }} />
                <span className="tk ref" style={{ left: `${REFS.talks * 10}%` }} />
              </span>
              <span className="sv">{v.score.toFixed(1)}</span>
            </>
          ) : (
            <span className="none">no score</span>
          )}
        </dd>
        <dt>Cost</dt>
        <dd>
          {v.included ? 'included' : v.costUsd == null ? 'unknown' : money(v.costUsd)}
          {v.ms > 0 && (
            <>
              <span className="dot">·</span>
              {duration(v.ms)}
            </>
          )}
        </dd>
        {v.fed && (
          <>
            <dt>Rules</dt>
            <dd className="fed">
              {(['general', 'talk', 'chapter', 'scene'] as const).map((t) => (
                <span key={t} className={`fedc${v.fed![t] ? ' on' : ''}`} title={v.fed![t] ? `The ${t} rules were told to the model` : `No ${t} rules`}>
                  {t}
                </span>
              ))}
            </dd>
          </>
        )}
        <dt>Made by</dt>
        <dd>
          {modelName(v.model)}
          <span className="pathc">{v.restores != null ? 'restore' : v.way}</span>
        </dd>
      </dl>
    </div>
  );
}

/** Every version of the scene: score against cost, the reference lines of the measurement runs. */
function Chart({ vs, sel, cur, onPick }: { vs: Version[]; sel: number | null; cur: number; onPick: (i: number) => void }) {
  const pts = vs.map((v, i) => ({ v, i })).filter((p) => p.v.score != null && p.v.costUsd != null && !p.v.included && p.v.restores == null);
  if (!pts.length) return null;
  const W = 1012;
  const H = 230;
  const l = 44;
  const r = 16;
  const tp = 26;
  const b = 34;
  const lx = (c: number) => l + ((Math.log10(Math.max(c, 0.001)) + 3) / (Math.log10(3) + 3)) * (W - l - r);
  const sy = (s: number) => tp + ((9 - Math.max(4, Math.min(9, s))) / 5) * (H - tp - b);
  return (
    <figure className="chart" aria-label="Score and cost of every version">
      <div className="hd">
        <span className="t">Score and cost</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" aria-hidden>
        {[4, 5, 6, 7, 8, 9].map((s) => (
          <g key={s}>
            <line x1={l} x2={W - r} y1={sy(s)} y2={sy(s)} className="cg" />
            <text x={l - 10} y={sy(s) + 4} className="ct" textAnchor="end">
              {s}
            </text>
          </g>
        ))}
        {(
          [
            [0.001, '$0.001'],
            [0.01, '$0.01'],
            [0.1, '$0.10'],
            [1, '$1'],
          ] as const
        ).map(([c, t]) => (
          <text key={t} x={lx(c)} y={H - 10} className="ct" textAnchor="middle">
            {t}
          </text>
        ))}
        <line x1={l} x2={W - r} y1={sy(REFS.talks)} y2={sy(REFS.talks)} className="cref" />
        <text x={l + 6} y={sy(REFS.talks) - 6} className="ct acc">
          reference talks {REFS.talks}
        </text>
        <line x1={l} x2={W - r} y1={sy(REFS.best)} y2={sy(REFS.best)} className="cbest" />
        <text x={l + 6} y={sy(REFS.best) - 6} className="ct">
          best model average {REFS.best}
        </text>
        {pts.map((p) => (
          <g key={p.i} onClick={() => p.i !== cur && onPick(p.i)} className={p.i === cur ? '' : 'pick'}>
            <circle cx={lx(p.v.costUsd!)} cy={sy(p.v.score!)} r={p.i === sel ? 7 : 5} className={`cown${p.i === sel ? ' con' : ''}`} />
            <text x={lx(p.v.costUsd!) + 10} y={sy(p.v.score!) + 4} className={`cl${p.i === sel ? ' on' : ''}`}>
              {p.i === cur ? 'Current' : modelName(p.v.model)}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
