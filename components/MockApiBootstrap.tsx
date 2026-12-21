"use client";

import { useEffect, useState, type ReactNode } from "react";

const isMockApiEnabled =
  process.env.NODE_ENV !== "production" &&
  process.env.NEXT_PUBLIC_ENABLE_MOCK_API === "true";

/**
 * Starts the Mock Service Worker in local development when
 * `NEXT_PUBLIC_ENABLE_MOCK_API=true`. In production builds (`NODE_ENV === "production"`)
 * this guard is statically false so mocking can never be activated.
 */
export function MockApiBootstrap({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(!isMockApiEnabled);

  useEffect(() => {
    if (!isMockApiEnabled) return;

    let cancelled = false;
    import("@/tests/mocks/browser")
      .then(({ worker }) =>
        worker.start({
          onUnhandledRequest: "bypass",
        }),
      )
      .then(() => {
        if (!cancelled) setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) {
    return null;
  }

  return <>{children}</>;
}
