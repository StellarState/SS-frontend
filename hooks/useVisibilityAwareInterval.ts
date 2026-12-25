"use client";

import { useEffect, useRef } from "react";

export interface VisibilityAwareIntervalOptions {
  enabled?: boolean;
  immediate?: boolean;
}

/**
 * Runs `callback` on an interval that pauses while the tab is hidden and
 * resumes (firing immediately) when it becomes visible again.
 */
export function useVisibilityAwareInterval(
  callback: () => void,
  delay: number | null,
  options: VisibilityAwareIntervalOptions = {}
) {
  const { enabled = true, immediate = false } = options;
  const savedCallback = useRef(callback);
  savedCallback.current = callback;

  useEffect(() => {
    if (!enabled || delay === null) return;
    if (typeof document === "undefined") return;

    let id: number | null = null;

    const start = () => {
      if (id !== null) return;
      if (immediate) savedCallback.current();
      id = window.setInterval(() => {
        if (document.hidden) return;
        savedCallback.current();
      }, delay);
    };

    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        // catch up after resume
        savedCallback.current();
        start();
      }
    };

    if (!document.hidden) start();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [delay, enabled, immediate]);
}

export default useVisibilityAwareInterval;
