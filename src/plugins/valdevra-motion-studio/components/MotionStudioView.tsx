import React, { useMemo, useRef, useState } from 'react';
import { ValdevraIcon } from '@/src/valdevra/iconElement';
import {
  EASING_PRESETS,
  SPRING_PRESETS,
  animateElement,
  createStagger,
  evaluateEasing,
  prefersReducedMotion,
  sampleSpringCurve,
  solveSpring,
  toCssKeyframes,
  type EasingName,
  type KeyframeStep,
} from '@/src/valdevra/motion';
import { cx } from '@/src/valdevra/classes';
import type { MotionStudioSettings } from '../settings';

export function MotionStudioView({ getSettings }: { getSettings: () => MotionStudioSettings }) {
  const settings = getSettings();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<'tween' | 'spring'>('spring');
  const [durationMs, setDurationMs] = useState(480);
  const [easing, setEasing] = useState<EasingName>('easeOutBack');
  const [stiffness, setStiffness] = useState(SPRING_PRESETS.bouncy!.stiffness);
  const [damping, setDamping] = useState(SPRING_PRESETS.bouncy!.damping);
  const [mass, setMass] = useState(SPRING_PRESETS.bouncy!.mass);
  const [staggerStep, setStaggerStep] = useState(60);
  const [simulateReduced, setSimulateReduced] = useState(false);

  const springInfo = useMemo(
    () => solveSpring(0, 1, { stiffness, damping, mass }),
    [stiffness, damping, mass]
  );

  const curvePoints = useMemo(() => {
    const samples =
      mode === 'spring'
        ? sampleSpringCurve({ stiffness, damping, mass }, 40)
        : Array.from({ length: 40 }, (_, i) => evaluateEasing(easing, i / 39));
    return samples
      .map((val, idx) => {
        const x = (idx / 39) * 280 + 10;
        const y = 90 - Math.max(-0.25, Math.min(1.4, val)) * 68;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [mode, easing, stiffness, damping, mass]);

  const staggerDelays = useMemo(
    () => createStagger(5, { stepMs: staggerStep, from: 'start' }),
    [staggerStep]
  );

  const previewKeyframes: KeyframeStep[] = useMemo(
    () => [
      { opacity: 0.2, transform: 'translateY(18px) scale(0.92)' },
      { opacity: 1, transform: 'translateY(0px) scale(1)' },
    ],
    []
  );

  const exportedCss = useMemo(
    () => toCssKeyframes('valdevra-entrance', previewKeyframes),
    [previewKeyframes]
  );

  const handlePlay = () => {
    const container = stageRef.current;
    if (!container) return;
    if (simulateReduced) return;
    const boxes = container.querySelectorAll('[data-motion-item]');
    boxes.forEach((box, idx) => {
      animateElement(box, previewKeyframes, {
        durationMs: mode === 'spring' ? Math.min(1200, springInfo.durationMs) : durationMs,
        delayMs: staggerDelays[idx] ?? 0,
        easing: mode === 'spring' ? 'easeOutBack' : easing,
        respectReducedMotion: settings.respectReducedMotion,
      });
    });
  };

  return (
    <div className="space-y-5 min-w-0">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ValdevraIcon name="zap" size={20} className="text-slate-700 shrink-0" />
            <h1 className="text-xl font-bold text-slate-900">Valdevra Motion Studio</h1>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Configure easing curves, spring physics, and stagger sequences executed directly by native Valdevra Motion.
          </p>
        </div>
        <button
          type="button"
          onClick={handlePlay}
          className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 self-start sm:self-auto"
        >
          <ValdevraIcon name="play" size={14} />
          Play Preview
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-w-0">
        <aside className="lg:col-span-4 rounded-lg border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex gap-1 rounded-md border border-slate-200 p-1">
            {(['spring', 'tween'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={cx(
                  'flex-1 rounded px-2 py-1.5 text-xs font-medium capitalize',
                  mode === m ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                )}
              >
                {m}
              </button>
            ))}
          </div>

          {mode === 'tween' ? (
            <>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Duration: {durationMs}ms</span>
                <input type="range" min={120} max={1500} step={20} value={durationMs} onChange={(e) => setDurationMs(Number(e.target.value))} className="w-full" />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Easing Preset</span>
                <select
                  value={easing}
                  onChange={(e) => setEasing(e.target.value as EasingName)}
                  className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm"
                >
                  {Object.keys(EASING_PRESETS).map((key) => (
                    <option key={key} value={key}>{key}</option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Stiffness: {stiffness}</span>
                <input type="range" min={60} max={600} step={10} value={stiffness} onChange={(e) => setStiffness(Number(e.target.value))} className="w-full" />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Damping: {damping}</span>
                <input type="range" min={6} max={50} step={1} value={damping} onChange={(e) => setDamping(Number(e.target.value))} className="w-full" />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-700">Mass: {mass}</span>
                <input type="range" min={0.5} max={3} step={0.1} value={mass} onChange={(e) => setMass(Number(e.target.value))} className="w-full" />
              </label>
              <p className="text-xs font-mono text-slate-500">
                Computed settle time: {springInfo.durationMs}ms ({springInfo.settled ? 'settled' : 'active'})
              </p>
            </>
          )}

          <label className="block space-y-1 border-t border-slate-200 pt-3">
            <span className="text-xs font-medium text-slate-700">Stagger Step: {staggerStep}ms</span>
            <input type="range" min={0} max={180} step={10} value={staggerStep} onChange={(e) => setStaggerStep(Number(e.target.value))} className="w-full" />
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={simulateReduced}
              onChange={(e) => setSimulateReduced(e.target.checked)}
            />
            Simulate prefers-reduced-motion (OS: {prefersReducedMotion() ? 'reduced' : 'full'})
          </label>
        </aside>

        <section className="lg:col-span-8 space-y-4 min-w-0">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Staggered Animation Stage</h2>
            <div
              ref={stageRef}
              className="grid grid-cols-5 gap-3 rounded-md border border-dashed border-slate-300 bg-slate-50 p-6 min-h-[140px] items-center"
            >
              {staggerDelays.map((delay, idx) => (
                <div
                  key={idx}
                  data-motion-item
                  className="flex flex-col items-center justify-center rounded-md bg-slate-900 text-white py-5 px-2 text-xs font-mono"
                >
                  <span>#{idx + 1}</span>
                  <span className="text-[10px] text-slate-300 mt-1">{delay}ms</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900">Response Curve</h2>
              <svg viewBox="0 0 300 110" className="w-full h-32 rounded border border-slate-100 bg-slate-50">
                <line x1="10" y1="22" x2="290" y2="22" stroke="#cbd5e1" strokeDasharray="3 3" />
                <line x1="10" y1="90" x2="290" y2="90" stroke="#cbd5e1" />
                <polyline fill="none" stroke="#0f172a" strokeWidth="2.5" points={curvePoints} />
              </svg>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
              <h2 className="text-sm font-semibold text-slate-900">Exported CSS @keyframes</h2>
              <pre className="overflow-x-auto rounded-md bg-slate-950 p-3 text-[11px] font-mono text-slate-100 leading-relaxed">
                <code>{exportedCss}</code>
              </pre>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
