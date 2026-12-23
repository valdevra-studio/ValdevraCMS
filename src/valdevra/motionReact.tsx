/**
 * Valdevra Motion React Bridge — Zero-dependency React components and hooks
 * backed by Valdevra.Motion (src/valdevra/motion.ts).
 * Native replacement for `motion/react`.
 */
import React, { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion, subscribeReducedMotion } from './motion';

export type MotionStyleValues = {
  opacity?: number;
  x?: number;
  y?: number;
  scale?: number;
  scaleX?: number;
  scaleY?: number;
  rotate?: number;
  strokeDashoffset?: number;
};

export interface MotionTransition {
  duration?: number;
  delay?: number;
  ease?: string | readonly number[];
}

export interface MotionViewportOptions {
  once?: boolean;
  amount?: 'some' | 'all' | number;
}

export interface MotionCommonProps {
  initial?: MotionStyleValues | boolean;
  animate?: MotionStyleValues;
  whileInView?: MotionStyleValues;
  viewport?: MotionViewportOptions;
  transition?: MotionTransition;
}

/** Reactively subscribes to OS `prefers-reduced-motion`. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => prefersReducedMotion());
  useEffect(() => subscribeReducedMotion(setReduced), []);
  return reduced;
}

/** Observes whether an element has entered the viewport via IntersectionObserver. */
export function useInView(
  ref: React.RefObject<Element | null>,
  options: MotionViewportOptions = {}
): boolean {
  const once = options.once ?? false;
  const amount = options.amount ?? 'some';
  const [inView, setInView] = useState<boolean>(
    () => typeof window === 'undefined' || typeof IntersectionObserver !== 'function'
  );

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver !== 'function') return;

    const threshold =
      amount === 'all' ? 1 : amount === 'some' ? 0.01 : Math.max(0, Math.min(1, amount));

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setInView(true);
          if (once) observer.disconnect();
        } else if (!once) {
          setInView(false);
        }
      },
      { threshold }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, once, amount]);

  return inView;
}

function easeToCss(ease: MotionTransition['ease']): string {
  if (!ease) return 'cubic-bezier(0.33, 1, 0.68, 1)';
  if (typeof ease === 'string') {
    if (ease === 'easeOut') return 'ease-out';
    if (ease === 'easeIn') return 'ease-in';
    if (ease === 'easeInOut') return 'ease-in-out';
    if (ease === 'linear') return 'linear';
    return ease;
  }
  if (Array.isArray(ease) && ease.length === 4) {
    return `cubic-bezier(${ease[0]}, ${ease[1]}, ${ease[2]}, ${ease[3]})`;
  }
  return 'cubic-bezier(0.33, 1, 0.68, 1)';
}

function toTransform(values: MotionStyleValues | undefined): string | undefined {
  if (!values) return undefined;
  const parts: string[] = [];
  if (values.x !== undefined || values.y !== undefined) {
    parts.push(`translate3d(${values.x ?? 0}px, ${values.y ?? 0}px, 0)`);
  }
  if (values.scale !== undefined) parts.push(`scale(${values.scale})`);
  if (values.scaleX !== undefined) parts.push(`scaleX(${values.scaleX})`);
  if (values.scaleY !== undefined) parts.push(`scaleY(${values.scaleY})`);
  if (values.rotate !== undefined) parts.push(`rotate(${values.rotate}deg)`);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

function useMotionElementState(
  ref: React.RefObject<HTMLElement | null>,
  props: MotionCommonProps
): {
  style: React.CSSProperties;
  strokeDashoffset?: number;
} {
  const reduced = useReducedMotion();
  const hasInView = Boolean(props.whileInView);
  const inView = useInView(ref, props.viewport);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (reduced || props.initial === false) {
      return;
    }
    const raf =
      typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function'
        ? window.requestAnimationFrame(() => setMounted(true))
        : null;
    return () => {
      if (raf !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(raf);
      }
    };
  }, [reduced, props.initial]);

  const targetValues = props.whileInView ?? props.animate;
  const initialValues = typeof props.initial === 'object' && props.initial !== null ? props.initial : undefined;

  const isSettled =
    reduced ||
    props.initial === false ||
    props.initial === true ||
    (hasInView ? inView : mounted);

  const active = isSettled ? targetValues : initialValues ?? targetValues;

  const durationSec = reduced ? 0 : Math.max(0, props.transition?.duration ?? 0.35);
  const delaySec = reduced ? 0 : Math.max(0, props.transition?.delay ?? 0);
  const easing = easeToCss(props.transition?.ease);

  const style: React.CSSProperties = {};
  if (active?.opacity !== undefined) style.opacity = active.opacity;
  const transform = toTransform(active);
  if (transform) style.transform = transform;

  if (durationSec > 0 && !reduced) {
    style.transitionProperty = 'opacity, transform, stroke-dashoffset';
    style.transitionDuration = `${durationSec}s`;
    style.transitionDelay = `${delaySec}s`;
    style.transitionTimingFunction = easing;
  }

  return {
    style,
    strokeDashoffset: active?.strokeDashoffset,
  };
}

function createMotionTag<TTag extends keyof React.JSX.IntrinsicElements>(tag: TTag) {
  type BaseProps = React.ComponentPropsWithoutRef<TTag>;
  const MotionComponent = React.forwardRef<HTMLElement, BaseProps & MotionCommonProps>(
    function MotionComponent(allProps, forwardedRef) {
      const {
        initial,
        animate,
        whileInView,
        viewport,
        transition,
        style: userStyle,
        ...rest
      } = allProps;

      const elementRef = useRef<HTMLElement | null>(null);
      const state = useMotionElementState(elementRef, {
        initial,
        animate,
        whileInView,
        viewport,
        transition,
      });

      const mergedRef = (node: HTMLElement | null) => {
        elementRef.current = node;
        if (typeof forwardedRef === 'function') forwardedRef(node);
        else if (forwardedRef) (forwardedRef as React.MutableRefObject<HTMLElement | null>).current = node;
      };

      const mergedStyle: React.CSSProperties = {
        ...state.style,
        ...(userStyle as React.CSSProperties | undefined),
      };

      const extraProps: Record<string, unknown> = {
        ...rest,
        ref: mergedRef,
        style: mergedStyle,
      };

      if (tag === 'circle' && state.strokeDashoffset !== undefined) {
        extraProps.strokeDashoffset = state.strokeDashoffset;
      }

      return React.createElement(tag, extraProps);
    }
  );
  MotionComponent.displayName = `ValdevraMotion.${String(tag)}`;
  return MotionComponent;
}

export const motion = {
  div: createMotionTag('div'),
  article: createMotionTag('article'),
  section: createMotionTag('section'),
  header: createMotionTag('header'),
  li: createMotionTag('li'),
  span: createMotionTag('span'),
  circle: createMotionTag('circle'),
};
