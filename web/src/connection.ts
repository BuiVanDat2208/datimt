import { useEffect, useRef } from "react";

// Only repeat safe reads. An interrupted write may already have committed.
export async function readRequest(url: string, init: RequestInit) {
  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 55000);
    try {
      const result = await fetch(url, { ...init, signal: ctrl.signal });
      if (attempt || ![502, 503, 504].includes(result.status)) return result;
      await result.body?.cancel();
    } catch (e) {
      if (attempt || !navigator.onLine) {
        if (ctrl.signal.aborted)
          throw Error("Kết nối quá lâu. Vui lòng thử lại.");
        throw e;
      }
    } finally {
      window.clearTimeout(timer);
    }
    await new Promise((resolve) =>
      window.setTimeout(resolve, 650 + Math.random() * 450),
    );
  }
}

// Avoid overlapping polls when a slow network takes longer than the interval.
export function useRefresh(refresh: () => Promise<void>, delay: number) {
  const fn = useRef(refresh);
  fn.current = refresh;
  useEffect(() => {
    let stopped = false,
      running = false,
      timer = 0;
    function schedule() {
      window.clearTimeout(timer);
      if (!stopped && !document.hidden && navigator.onLine)
        timer = window.setTimeout(tick, delay + Math.random() * 500);
    }
    async function tick() {
      window.clearTimeout(timer);
      if (stopped || running || document.hidden || !navigator.onLine) return;
      running = true;
      try {
        await fn.current();
      } finally {
        running = false;
        schedule();
      }
    }
    schedule();
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [delay]);
}
