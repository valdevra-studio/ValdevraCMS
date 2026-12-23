/**
 * Valdevra DOM — Native DOM rendering, root management, focus trap, and portal facade.
 * Extends src/valdevra/view.ts without duplicating reconciliation logic.
 * Native replacement for `react-dom`.
 */
import {
  mountView,
  hydrateView,
  hydrateIslands,
  Portal,
  type DomDocumentAdapter,
  type DomElementLike,
  type MountedViewHandle,
  type ValdevraElement,
  type MountViewOptions,
  type HydrateViewOptions,
  type HydrateIslandsOptions,
} from './view.ts';

export interface ValdevraRoot {
  render(element: ValdevraElement, options?: MountViewOptions): MountedViewHandle;
  unmount(): void;
  readonly isMounted: boolean;
}

export function getDefaultDomAdapter(): DomDocumentAdapter | null {
  if (typeof document === 'undefined') return null;
  return document as unknown as DomDocumentAdapter;
}

/** Create a managed Valdevra DOM root wrapping a container element. */
export function createRoot(container: DomElementLike): ValdevraRoot {
  let handle: MountedViewHandle | null = null;
  return {
    render(element: ValdevraElement, options?: MountViewOptions): MountedViewHandle {
      if (handle) {
        handle.unmount();
        handle = null;
      }
      handle = mountView(container, element, options);
      return handle;
    },
    unmount(): void {
      if (handle) {
        handle.unmount();
        handle = null;
      }
    },
    get isMounted() {
      return handle !== null;
    },
  };
}

/** Safely apply attributes while stripping dangerous inline event/javascript URLs. */
export function safeSetAttributes(
  element: Element,
  attrs: Record<string, string | number | boolean | null | undefined>
): void {
  for (const [key, value] of Object.entries(attrs)) {
    const lower = key.toLowerCase();
    if (lower.startsWith('on')) continue;
    if (
      (lower === 'href' || lower === 'src' || lower === 'action') &&
      typeof value === 'string' &&
      /^\s*javascript:/i.test(value)
    ) {
      continue;
    }
    if (value === null || value === undefined || value === false) {
      element.removeAttribute(key);
    } else if (value === true) {
      element.setAttribute(key, '');
    } else {
      element.setAttribute(key, String(value));
    }
  }
}

export function focusElement(target: HTMLElement | null | undefined): boolean {
  if (!target || typeof target.focus !== 'function') return false;
  target.focus({ preventScroll: true });
  return true;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/** Trap Tab focus within a modal or drawer container and return a cleanup function. */
export function trapFocus(container: HTMLElement | null | undefined): () => void {
  if (!container || typeof document === 'undefined') return () => {};
  const previousFocus = document.activeElement as HTMLElement | null;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Tab') return;
    const focusables = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  container.addEventListener('keydown', onKeyDown);
  return () => {
    container.removeEventListener('keydown', onKeyDown);
    if (previousFocus && typeof previousFocus.focus === 'function') {
      previousFocus.focus();
    }
  };
}

export {
  Portal,
  mountView,
  hydrateView,
  hydrateIslands,
  type DomDocumentAdapter,
  type DomElementLike,
  type MountedViewHandle,
  type MountViewOptions,
  type HydrateViewOptions,
  type HydrateIslandsOptions,
};
