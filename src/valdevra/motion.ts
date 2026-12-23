/**
 * Valdevra Motion — Native zero-dependency animation & spring physics engine.
 * Supports tweens, springs, keyframes, sequences, stagger, presence, and reduced motion.
 * Native replacement for `motion/react`.
 */

export type EasingName =
  | 'linear'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'easeInCubic'
  | 'easeOutCubic'
  | 'easeInOutCubic'
  | 'easeOutBack'
  | 'easeOutExpo';

export type EasingFn = (t: number) => number;

export const EASING_PRESETS: Record<EasingName, EasingFn> = {
  linear: (t) => t,
  easeIn: (t) => t * t,
  easeOut: (t) => 1 - (1 - t) * (1 - t),
  easeInOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  easeInCubic: (t) => t * t * t,
  easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
  easeInOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  easeOutBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  easeOutExpo: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
};

export interface SpringConfig {
  stiffness?: number;
  damping?: number;
  mass?: number;
  velocity?: number;
  restDelta?: number;
  restSpeed?: number;
}

export const SPRING_PRESETS: Record<string, Required<SpringConfig>> = {
  snappy: { stiffness: 420, damping: 28, mass: 1, velocity: 0, restDelta: 0.001, restSpeed: 0.01 },
  gentle: { stiffness: 180, damping: 22, mass: 1, velocity: 0, restDelta: 0.001, restSpeed: 0.01 },
  bouncy: { stiffness: 320, damping: 14, mass: 1, velocity: 0, restDelta: 0.001, restSpeed: 0.01 },
  stiff: { stiffness: 520, damping: 36, mass: 0.9, velocity: 0, restDelta: 0.001, restSpeed: 0.01 },
  slow: { stiffness: 120, damping: 20, mass: 1.4, velocity: 0, restDelta: 0.001, restSpeed: 0.01 },
};

export interface TweenOptions {
  from: number;
  to: number;
  durationMs?: number;
  delayMs?: number;
  easing?: EasingName | EasingFn;
  repeat?: number;
  reverse?: boolean;
  respectReducedMotion?: boolean;
  onUpdate?: (value: number, progress: number) => void;
  onComplete?: () => void;
}

export interface MotionHandle {
  readonly id: string;
  readonly active: boolean;
  cancel(): void;
  finish(): void;
}

export interface KeyframeStep {
  opacity?: number;
  transform?: string;
  offset?: number;
  backgroundColor?: string;
  filter?: string;
  [prop: string]: string | number | undefined;
}

export interface AnimateElementOptions {
  durationMs?: number;
  delayMs?: number;
  easing?: EasingName | string;
  iterations?: number;
  direction?: 'normal' | 'reverse' | 'alternate' | 'alternate-reverse';
  fill?: 'none' | 'forwards' | 'backwards' | 'both';
  respectReducedMotion?: boolean;
  onComplete?: () => void;
}

export interface PresenceState {
  visible: boolean;
  phase: 'unmounted' | 'entering' | 'entered' | 'exiting';
}

const activeHandles = new Set<MotionHandle>();
let motionIdCounter = 0;

function nextMotionId(prefix = 'vmot'): string {
  motionIdCounter += 1;
  return `${prefix}-${motionIdCounter}`;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function subscribeReducedMotion(listener: (reduced: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const onChange = (event: MediaQueryListEvent) => listener(event.matches);
  mq.addEventListener?.('change', onChange);
  return () => mq.removeEventListener?.('change', onChange);
}

export function evaluateEasing(easing: EasingName | EasingFn | undefined, t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (typeof easing === 'function') return easing(clamped);
  const fn = easing ? EASING_PRESETS[easing] : EASING_PRESETS.easeOutCubic;
  return fn(clamped);
}

/**
 * Deterministic spring physics solver using semi-implicit Euler integration.
 * Returns final value and sampled curve for previews and headless tests.
 */
export function solveSpring(
  from: number,
  to: number,
  config: SpringConfig = {},
  maxDurationMs = 4000,
  stepMs = 16
): { durationMs: number; samples: number[]; settled: boolean } {
  const stiffness = Math.max(1, config.stiffness ?? 300);
  const damping = Math.max(0.1, config.damping ?? 24);
  const mass = Math.max(0.1, config.mass ?? 1);
  const restDelta = config.restDelta ?? 0.001;
  const restSpeed = config.restSpeed ?? 0.01;
  const dt = Math.min(0.032, Math.max(0.004, stepMs / 1000));

  let position = from;
  let velocity = config.velocity ?? 0;
  let elapsedMs = 0;
  const samples: number[] = [from];
  let settled = false;

  while (elapsedMs < maxDurationMs) {
    const displacement = position - to;
    const springForce = -stiffness * displacement;
    const dampingForce = -damping * velocity;
    const acceleration = (springForce + dampingForce) / mass;
    velocity += acceleration * dt;
    position += velocity * dt;
    elapsedMs += stepMs;
    samples.push(position);

    if (Math.abs(position - to) <= restDelta && Math.abs(velocity) <= restSpeed) {
      samples[samples.length - 1] = to;
      settled = true;
      break;
    }
  }

  return { durationMs: elapsedMs, samples, settled };
}

export function sampleSpringCurve(config: SpringConfig = {}, points = 40): number[] {
  const { samples } = solveSpring(0, 1, config, 2400, 16);
  if (samples.length <= 1) return Array(Math.max(1, points)).fill(1);
  const out: number[] = [];
  for (let i = 0; i < points; i += 1) {
    const idx = Math.round((i / Math.max(1, points - 1)) * (samples.length - 1));
    out.push(samples[idx] ?? 1);
  }
  return out;
}

function getRaf(): ((cb: (time: number) => void) => number) | null {
  if (typeof globalThis !== 'undefined' && typeof globalThis.requestAnimationFrame === 'function') {
    return (cb) => globalThis.requestAnimationFrame(cb);
  }
  return null;
}

function getCancelRaf(): ((id: number) => void) | null {
  if (typeof globalThis !== 'undefined' && typeof globalThis.cancelAnimationFrame === 'function') {
    return (id) => globalThis.cancelAnimationFrame(id);
  }
  return null;
}

/** Run a numeric tween animation with automatic cleanup and reduced-motion support. */
export function createTween(options: TweenOptions): MotionHandle {
  const id = nextMotionId('tween');
  const durationMs = Math.max(0, options.durationMs ?? 300);
  const delayMs = Math.max(0, options.delayMs ?? 0);
  const repeat = Math.max(0, options.repeat ?? 0);
  const respectReduced = options.respectReducedMotion !== false;

  let active = true;
  let rafId: number | null = null;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const handle: MotionHandle = {
    id,
    get active() {
      return active;
    },
    cancel() {
      if (!active) return;
      active = false;
      if (rafId !== null) {
        getCancelRaf()?.(rafId);
        rafId = null;
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      activeHandles.delete(handle);
    },
    finish() {
      if (!active) return;
      options.onUpdate?.(options.to, 1);
      handle.cancel();
      options.onComplete?.();
    },
  };

  if ((respectReduced && prefersReducedMotion()) || durationMs === 0) {
    options.onUpdate?.(options.to, 1);
    active = false;
    options.onComplete?.();
    return handle;
  }

  const raf = getRaf();
  if (!raf) {
    options.onUpdate?.(options.to, 1);
    active = false;
    options.onComplete?.();
    return handle;
  }

  activeHandles.add(handle);
  let iteration = 0;
  let startTime = 0;

  const step = (now: number) => {
    if (!active) return;
    if (startTime === 0) startTime = now;
    const elapsed = now - startTime;
    const rawT = Math.min(1, elapsed / durationMs);
    const dirT = options.reverse && iteration % 2 === 1 ? 1 - rawT : rawT;
    const eased = evaluateEasing(options.easing, dirT);
    const value = options.from + (options.to - options.from) * eased;
    options.onUpdate?.(value, rawT);

    if (rawT >= 1) {
      if (iteration < repeat) {
        iteration += 1;
        startTime = now;
        rafId = raf(step);
        return;
      }
      active = false;
      activeHandles.delete(handle);
      options.onComplete?.();
      return;
    }

    rafId = raf(step);
  };

  if (delayMs > 0) {
    timeoutId = setTimeout(() => {
      timeoutId = null;
      if (active) rafId = raf(step);
    }, delayMs);
  } else {
    rafId = raf(step);
  }

  return handle;
}

/** Run a spring-driven animation from `from` to `to`. */
export function createSpring(options: {
  from: number;
  to: number;
  config?: SpringConfig;
  respectReducedMotion?: boolean;
  onUpdate?: (value: number, progress: number) => void;
  onComplete?: () => void;
}): MotionHandle {
  const solved = solveSpring(options.from, options.to, options.config);
  const delta = options.to - options.from;
  return createTween({
    from: options.from,
    to: options.to,
    durationMs: solved.durationMs,
    respectReducedMotion: options.respectReducedMotion,
    easing: (t) => {
      const idx = Math.min(solved.samples.length - 1, Math.round(t * (solved.samples.length - 1)));
      const sample = solved.samples[idx] ?? options.to;
      if (Math.abs(delta) < 1e-6) return 1;
      return (sample - options.from) / delta;
    },
    onUpdate: options.onUpdate,
    onComplete: options.onComplete,
  });
}

function easingToCss(easing: EasingName | string | undefined): string {
  switch (easing) {
    case 'linear':
      return 'linear';
    case 'easeIn':
      return 'cubic-bezier(0.42, 0, 1, 1)';
    case 'easeOut':
      return 'cubic-bezier(0, 0, 0.58, 1)';
    case 'easeInOut':
      return 'cubic-bezier(0.42, 0, 0.58, 1)';
    case 'easeInCubic':
      return 'cubic-bezier(0.32, 0, 0.67, 0)';
    case 'easeOutCubic':
      return 'cubic-bezier(0.33, 1, 0.68, 1)';
    case 'easeInOutCubic':
      return 'cubic-bezier(0.65, 0, 0.35, 1)';
    case 'easeOutBack':
      return 'cubic-bezier(0.34, 1.56, 0.64, 1)';
    case 'easeOutExpo':
      return 'cubic-bezier(0.16, 1, 0.3, 1)';
    default:
      return easing ?? 'cubic-bezier(0.33, 1, 0.68, 1)';
  }
}

/** Animate a DOM element using the Web Animations API with safe reduced-motion handling. */
export function animateElement(
  element: Element | null | undefined,
  keyframes: KeyframeStep[],
  options: AnimateElementOptions = {}
): MotionHandle {
  const id = nextMotionId('el');
  const respectReduced = options.respectReducedMotion !== false;
  let active = true;
  let anim: Animation | null = null;

  const handle: MotionHandle = {
    id,
    get active() {
      return active;
    },
    cancel() {
      if (!active) return;
      active = false;
      anim?.cancel();
      anim = null;
      activeHandles.delete(handle);
    },
    finish() {
      if (!active) return;
      anim?.finish();
      active = false;
      activeHandles.delete(handle);
      options.onComplete?.();
    },
  };

  if (!element || typeof (element as HTMLElement).animate !== 'function' || keyframes.length === 0) {
    active = false;
    options.onComplete?.();
    return handle;
  }

  if (respectReduced && prefersReducedMotion()) {
    active = false;
    options.onComplete?.();
    return handle;
  }

  activeHandles.add(handle);
  anim = (element as HTMLElement).animate(keyframes as Keyframe[], {
    duration: Math.max(0, options.durationMs ?? 280),
    delay: Math.max(0, options.delayMs ?? 0),
    easing: easingToCss(options.easing),
    iterations: options.iterations ?? 1,
    direction: options.direction ?? 'normal',
    fill: options.fill ?? 'both',
  });

  anim.onfinish = () => {
    active = false;
    activeHandles.delete(handle);
    options.onComplete?.();
  };
  anim.oncancel = () => {
    active = false;
    activeHandles.delete(handle);
  };

  return handle;
}

/** Execute a sequential list of motion step factories. */
export function createSequence(steps: ReadonlyArray<() => MotionHandle>): MotionHandle {
  const id = nextMotionId('seq');
  let active = true;
  let current: MotionHandle | null = null;
  let idx = 0;

  const handle: MotionHandle = {
    id,
    get active() {
      return active;
    },
    cancel() {
      active = false;
      current?.cancel();
      current = null;
      activeHandles.delete(handle);
    },
    finish() {
      active = false;
      current?.finish();
      current = null;
      activeHandles.delete(handle);
    },
  };

  activeHandles.add(handle);

  const runNext = () => {
    if (!active || idx >= steps.length) {
      active = false;
      activeHandles.delete(handle);
      return;
    }
    const factory = steps[idx]!;
    idx += 1;
    current = factory();
    if (!current.active) {
      runNext();
      return;
    }
    // Poll completion minimally via microtask/timeout if handle finishes externally
    const check = () => {
      if (!active) return;
      if (!current || !current.active) {
        runNext();
      } else {
        setTimeout(check, 24);
      }
    };
    setTimeout(check, 24);
  };

  runNext();
  return handle;
}

/** Compute per-item stagger delays for lists and grid entrances. */
export function createStagger(
  count: number,
  options: { stepMs?: number; startDelayMs?: number; from?: 'start' | 'end' | 'center' } = {}
): number[] {
  const stepMs = Math.max(0, options.stepMs ?? 45);
  const startDelayMs = Math.max(0, options.startDelayMs ?? 0);
  const from = options.from ?? 'start';
  const out: number[] = [];
  const center = (count - 1) / 2;

  for (let i = 0; i < count; i += 1) {
    const distance =
      from === 'end' ? count - 1 - i : from === 'center' ? Math.abs(i - center) : i;
    out.push(Math.round(startDelayMs + distance * stepMs));
  }
  return out;
}

/** Track mount/enter/exit presence phases for exit animations before unmount. */
export function createPresenceController(initialVisible: boolean, exitDurationMs = 220) {
  let state: PresenceState = {
    visible: initialVisible,
    phase: initialVisible ? 'entered' : 'unmounted',
  };
  let timer: ReturnType<typeof setTimeout> | null = null;
  const listeners = new Set<(next: PresenceState) => void>();

  const emit = (next: PresenceState) => {
    state = next;
    listeners.forEach((fn) => fn(state));
  };

  return {
    getState: () => state,
    subscribe: (listener: (next: PresenceState) => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setVisible(visible: boolean) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (visible) {
        emit({ visible: true, phase: 'entering' });
        timer = setTimeout(() => {
          emit({ visible: true, phase: 'entered' });
          timer = null;
        }, 16);
      } else if (state.visible) {
        emit({ visible: true, phase: 'exiting' });
        timer = setTimeout(() => {
          emit({ visible: false, phase: 'unmounted' });
          timer = null;
        }, Math.max(0, exitDurationMs));
      }
    },
    dispose() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      listeners.clear();
    },
  };
}

/** Export a motion preset as standard CSS @keyframes syntax. */
export function toCssKeyframes(name: string, steps: KeyframeStep[]): string {
  const safeName = name.replace(/[^a-zA-Z0-9_-]/g, '-');
  const lines = steps.map((step, index) => {
    const pct =
      typeof step.offset === 'number'
        ? Math.round(step.offset * 100)
        : Math.round((index / Math.max(1, steps.length - 1)) * 100);
    const decls = Object.entries(step)
      .filter(([k, val]) => k !== 'offset' && val !== undefined)
      .map(([k, val]) => `    ${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}: ${val};`)
      .join('\n');
    return `  ${pct}% {\n${decls}\n  }`;
  });
  return `@keyframes ${safeName} {\n${lines.join('\n')}\n}`;
}

export function getActiveMotionCount(): number {
  return activeHandles.size;
}

export function cancelAllMotions(): number {
  const count = activeHandles.size;
  for (const h of Array.from(activeHandles)) {
    h.cancel();
  }
  return count;
}

/**
 * Normalizes a scroll offset against total scrollable range into [0, 1].
 * Safe in headless/SSR environments.
 */
export function computeScrollProgress(scrollTop: number, scrollHeight: number, clientHeight: number): number {
  const range = Math.max(0, scrollHeight - clientHeight);
  if (range === 0) return 0;
  return Math.max(0, Math.min(1, scrollTop / range));
}

/**
 * Subscribes to scroll progress on an element or window with automatic cleanup.
 */
export function observeScrollProgress(
  target: HTMLElement | Window | null | undefined,
  onProgress: (progress: number) => void
): () => void {
  if (!target || typeof (target as Window).addEventListener !== 'function') {
    onProgress(0);
    return () => {};
  }

  const emit = () => {
    if (typeof window !== 'undefined' && target === window) {
      const doc = document.documentElement;
      onProgress(computeScrollProgress(window.scrollY || doc.scrollTop, doc.scrollHeight, window.innerHeight));
      return;
    }
    const el = target as HTMLElement;
    onProgress(computeScrollProgress(el.scrollTop, el.scrollHeight, el.clientHeight));
  };

  emit();
  target.addEventListener('scroll', emit, { passive: true });
  return () => {
    target.removeEventListener('scroll', emit);
  };
}

export interface InteractionPreset {
  readonly rest: KeyframeStep;
  readonly hover: KeyframeStep;
  readonly tap: KeyframeStep;
  readonly durationMs: number;
  readonly easing: EasingName;
}

/** Built-in declarative hover/tap motion presets respecting reduced motion. */
export const INTERACTION_PRESETS: Record<'subtle' | 'lift' | 'press', InteractionPreset> = {
  subtle: {
    rest: { transform: 'scale(1)', opacity: 1 },
    hover: { transform: 'scale(1.015)', opacity: 1 },
    tap: { transform: 'scale(0.985)', opacity: 0.96 },
    durationMs: 160,
    easing: 'easeOutCubic',
  },
  lift: {
    rest: { transform: 'translateY(0px)', opacity: 1 },
    hover: { transform: 'translateY(-2px)', opacity: 1 },
    tap: { transform: 'translateY(0px) scale(0.99)', opacity: 0.98 },
    durationMs: 180,
    easing: 'easeOutCubic',
  },
  press: {
    rest: { transform: 'scale(1)' },
    hover: { transform: 'scale(1.03)' },
    tap: { transform: 'scale(0.95)' },
    durationMs: 140,
    easing: 'easeOutBack',
  },
};

