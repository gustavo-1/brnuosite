import { useSyncExternalStore, type MouseEvent } from 'react';

export const BASE = import.meta.env.BASE_URL; // "/racha/"

export type Route = { name: 'home' } | { name: 'trip'; tripId: string };

const TRIP_PATH = /^v\/([A-Za-z0-9]{10,40})\/?$/;

export function parseRoute(pathname: string): Route {
  const rest = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : '';
  const match = TRIP_PATH.exec(rest);
  return match ? { name: 'trip', tripId: match[1]! } : { name: 'home' };
}

export const tripPath = (tripId: string) => `${BASE}v/${tripId}`;
export const tripUrl = (tripId: string) => new URL(tripPath(tripId), location.origin).href;

/** Extrai o id da viagem de um link colado (ou do próprio id). */
export function tripIdFromInput(input: string): string | null {
  const text = input.trim();
  if (/^[A-Za-z0-9]{10,40}$/.test(text)) return text;
  const match = /\/v\/([A-Za-z0-9]{10,40})/.exec(text);
  return match ? match[1]! : null;
}

const listeners = new Set<() => void>();

export function navigate(path: string, { replace = false } = {}) {
  if (path === location.pathname) return;
  if (replace) history.replaceState(null, '', path);
  else history.pushState(null, '', path);
  listeners.forEach((notify) => notify());
  window.scrollTo(0, 0);
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  window.addEventListener('popstate', notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener('popstate', notify);
  };
}

export function useRoute(): Route {
  const pathname = useSyncExternalStore(subscribe, () => location.pathname);
  return parseRoute(pathname);
}

/** onClick para links internos: navega sem recarregar, mas respeita Ctrl/Cmd+clique. */
export function linkHandler(path: string) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    navigate(path);
  };
}
