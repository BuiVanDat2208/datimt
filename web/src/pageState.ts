import { useLayoutEffect, useState } from "react";
import type { Person } from "./shared";

// Each browser history entry belongs to a single tab. Only restore UI choices
// after the server has identified the same user and role on this entry.
type Position = { y: number; left: number; top: number };
type Page = {
  user: string;
  role: string;
  url: string;
  screen: string;
  views: Record<string, unknown>;
  position: Position;
};

const views = new Map<string, unknown>();
const keyName = "imt.reload.1";
let saved: Page | undefined;
let enabled = false;
try {
  const nav = performance.getEntriesByType(
    "navigation",
  )[0] as PerformanceNavigationTiming;
  if (nav?.type === "reload" || !nav)
    saved = JSON.parse(sessionStorage.getItem(keyName) || "null") ?? undefined;
} catch {
  /* Storage can be disabled by the browser. */
}

let initial: Page | undefined;
let stopScroll: (() => void) | undefined;

export function forgetPage(endSession = false) {
  if (endSession) enabled = false;
  saved = initial = undefined;
  stopScroll?.();
  try {
    sessionStorage.removeItem(keyName);
  } catch {}
}

export function restorePage(user?: Person | null) {
  if (
    !user ||
    user.reset ||
    !saved ||
    saved.user !== user.id ||
    saved.role !== user.role ||
    saved.url !== location.href
  ) {
    forgetPage();
    return;
  }
  initial = saved;
  saved = undefined;
  return initial.screen;
}

// Store explicit navigation values only. Never keep API responses, files,
// form drafts, credentials or pending mutations in the navigation state.
export function usePageState<T>(key: string, fallback: T | (() => T)) {
  const state = useState<T>(() => {
    const value = initial?.views[key];
    if (value !== undefined) return value as T;
    return typeof fallback === "function" ? (fallback as () => T)() : fallback;
  });
  const value = state[0];
  useLayoutEffect(() => {
    if (initial) delete initial.views[key];
    views.set(key, value);
    return () => {
      views.delete(key);
    };
  }, [key, value]);
  return state;
}

function restorePosition(pos: Position) {
  if (!(pos.y || pos.left || pos.top)) return;
  // The list, report or grid may appear several renders after authentication.
  const events = ["pointerdown", "wheel", "touchstart", "keydown"];
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    events.forEach((e) => window.removeEventListener(e, stop, true));
    stopScroll = undefined;
  };
  function apply() {
    const grid = document.querySelector<HTMLElement>(".gridwrap");
    if (grid) {
      grid.scrollLeft = pos.left;
      grid.scrollTop = pos.top;
    }
    window.scrollTo({ top: pos.y, behavior: "instant" });
    if (
      Math.abs(window.scrollY - pos.y) < 2 &&
      ((!pos.left && !pos.top) ||
        (grid &&
          Math.abs(grid.scrollLeft - pos.left) < 2 &&
          Math.abs(grid.scrollTop - pos.top) < 2))
    )
      stop();
  }
  const observer = new ResizeObserver(apply);
  const timer = window.setTimeout(stop, 20000);
  events.forEach((e) =>
    window.addEventListener(e, stop, { capture: true, passive: true }),
  );
  observer.observe(document.body);
  stopScroll = stop;
  apply();
}

export function usePageMemory(user: Person | null | undefined, screen: string) {
  const id = user?.id,
    role = user?.role,
    reset = user?.reset;
  useLayoutEffect(() => {
    if (!id || !role || reset) return;
    enabled = true;
    if (initial?.position) {
      restorePosition(initial.position);
      initial.position = { y: 0, top: 0, left: 0 };
    }
    function save() {
      if (!enabled || !id || !role) return;
      const grid = document.querySelector<HTMLElement>(".gridwrap");
      const page: Page = {
        user: id,
        role,
        url: location.href,
        screen,
        views: Object.fromEntries(views),
        position: {
          y: window.scrollY,
          left: grid?.scrollLeft || 0,
          top: grid?.scrollTop || 0,
        },
      };
      try {
        sessionStorage.setItem(keyName, JSON.stringify(page));
      } catch {}
    }
    const hide = () => {
      if (document.hidden) save();
    };
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", hide);
      stopScroll?.();
    };
  }, [id, role, reset, screen]);
}
