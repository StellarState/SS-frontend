"use client";

import { useReportWebVitals } from "next/web-vitals";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { reportWebVital } from "@/lib/webVitals";

/**
 * Sends Core Web Vitals from production browsers to monitoring (#879).
 * Renders nothing; mounted once in the root layout.
 */
export function WebVitalsReporter(): null {
  const pathname = usePathname();
  const route = useRef(pathname ?? "/");
  route.current = pathname ?? "/";

  useReportWebVitals((metric) => {
    if (process.env.NODE_ENV !== "production") return;
    reportWebVital(metric, route.current);
  });

  return null;
}
