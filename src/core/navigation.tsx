import { useMemo } from 'react';
import { batch, signal } from '@valdevra/core';
import { useSignal } from '@valdevra/react';

function splitHref(rawHref: string): { pathname: string; search: string } {
  const trimmed = rawHref.trim() || '/';
  const hashIdx = trimmed.indexOf('#');
  const withoutHash = hashIdx >= 0 ? trimmed.slice(0, hashIdx) : trimmed;
  const qIdx = withoutHash.indexOf('?');
  const rawPath = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const pathname = rawPath ? (rawPath.startsWith('/') ? rawPath : `/${rawPath}`) : '/';
  const search = qIdx >= 0 ? withoutHash.slice(qIdx) : '';
  return { pathname, search };
}

const initialLocation =
  typeof window !== 'undefined'
    ? { pathname: window.location.pathname || '/', search: window.location.search || '' }
    : { pathname: '/', search: '' };

export const valdevraPathnameSignal = signal<string>(initialLocation.pathname, {
  name: 'cms.router.pathname',
});

export const valdevraSearchSignal = signal<string>(initialLocation.search, {
  name: 'cms.router.search',
});

function syncSignalsFromWindow() {
  if (typeof window === 'undefined') return;
  const nextPath = window.location.pathname || '/';
  const nextSearch = window.location.search || '';
  batch(() => {
    valdevraPathnameSignal.set(nextPath);
    valdevraSearchSignal.set(nextSearch);
  });
}

type ValdevraNavigateDetail = string | { path: string; replace?: boolean };

let dispatchingNavigateEvent = false;

export function navigateWithValdevra(
  href: string,
  options: { replace?: boolean; fromEvent?: boolean } = {}
): void {
  if (typeof window === 'undefined') return;
  const { pathname, search } = splitHref(href);
  const prevPathname = window.location.pathname || '/';
  const currentFull = `${prevPathname}${window.location.search || ''}`;
  const targetFull = `${pathname}${search}`;

  if (currentFull !== targetFull) {
    if (options.replace) {
      window.history.replaceState(null, '', href);
    } else {
      window.history.pushState(null, '', href);
    }
  }

  batch(() => {
    valdevraPathnameSignal.set(pathname);
    valdevraSearchSignal.set(search);
  });

  if (!options.replace && prevPathname !== pathname && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  if (!options.fromEvent && !dispatchingNavigateEvent) {
    dispatchingNavigateEvent = true;
    try {
      window.dispatchEvent(new CustomEvent<string>('valdevra:navigate', { detail: targetFull }));
    } finally {
      dispatchingNavigateEvent = false;
    }
  }
}

let listenersInstalled = false;

export function installValdevraNavigationListener(): () => void {
  if (typeof window === 'undefined') return () => {};
  syncSignalsFromWindow();
  if (listenersInstalled) {
    return () => {};
  }
  listenersInstalled = true;

  const onPopState = () => {
    syncSignalsFromWindow();
  };

  const onNavigateEvent = (e: Event) => {
    if (dispatchingNavigateEvent) return;
    const detail = (e as CustomEvent<ValdevraNavigateDetail>).detail;
    if (typeof detail === 'string') {
      navigateWithValdevra(detail, { fromEvent: true });
    } else if (detail && typeof detail === 'object' && typeof detail.path === 'string') {
      navigateWithValdevra(detail.path, {
        replace: Boolean(detail.replace),
        fromEvent: true,
      });
    }
  };

  window.addEventListener('popstate', onPopState);
  window.addEventListener('valdevra:navigate', onNavigateEvent);

  return () => {
    listenersInstalled = false;
    window.removeEventListener('popstate', onPopState);
    window.removeEventListener('valdevra:navigate', onNavigateEvent);
  };
}

export function useValdevraPathname(): string {
  const [pathname] = useSignal(valdevraPathnameSignal);
  return pathname;
}

export function useValdevraSearch(): string {
  const [search] = useSignal(valdevraSearchSignal);
  return search;
}

export interface ValdevraClientRouter {
  push: (href: string) => void;
  replace: (href: string) => void;
  back: () => void;
  forward: () => void;
  refresh: () => void;
}

export function useValdevraRouter(): ValdevraClientRouter {
  return useMemo(
    () => ({
      push: (href: string) => {
        navigateWithValdevra(href);
      },
      replace: (href: string) => {
        navigateWithValdevra(href, { replace: true });
      },
      back: () => {
        if (typeof window !== 'undefined') {
          window.history.back();
        }
      },
      forward: () => {
        if (typeof window !== 'undefined') {
          window.history.forward();
        }
      },
      refresh: () => {
        syncSignalsFromWindow();
      },
    }),
    []
  );
}
