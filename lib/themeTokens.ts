/**
 * Theme colour tokens (#855).
 *
 * Components never hard-code colours: they use Tailwind token classes
 * (`bg-primary`, `text-success`, `fill-chart-1`) or, where a colour must be
 * passed as a prop (Recharts, SVG, QR codes), the CSS variables below. The
 * variables resolve per theme and palette, so charts follow light/dark mode and
 * the colour-blind palette automatically.
 *
 * Reference values mirror app/globals.css and are used by the contrast tests
 * and docs/THEME_TOKENS.md.
 */

export const chartColors = {
  1: "var(--chart-1)",
  2: "var(--chart-2)",
  3: "var(--chart-3)",
  4: "var(--chart-4)",
  5: "var(--chart-5)",
} as const;

/** Semantic aliases used by charts and SVG. */
export const themeColors = {
  primarySeries: chartColors[1],
  highlight: chartColors[2],
  positive: chartColors[3],
  accent: chartColors[4],
  negative: chartColors[5],
  background: "var(--background)",
  foreground: "var(--foreground)",
  qrForeground: "var(--qr-foreground)",
  qrBackground: "var(--qr-background)",
} as const;

export type ThemeName = "light" | "dark";

/** Resolved values of the tokens per theme, mirroring app/globals.css. */
export const TOKEN_VALUES: Record<ThemeName, Record<string, string>> = {
  light: {
    background: "#f8fafc",
    card: "#ffffff",
    "muted-foreground": "#515e71",
    "chart-1": "#2563eb",
    "chart-2": "#d97706",
    "chart-3": "#16a34a",
    "chart-4": "#6366f1",
    "chart-5": "#dc2626",
    success: "#15803d",
    warning: "#b45309",
  },
  dark: {
    background: "#020817",
    card: "#020817",
    "muted-foreground": "#94a3b8",
    "chart-1": "#60a5fa",
    "chart-2": "#fbbf24",
    "chart-3": "#4ade80",
    "chart-4": "#818cf8",
    "chart-5": "#f87171",
    success: "#4ade80",
    warning: "#fbbf24",
  },
};

/** WCAG 2.2 minimums: 4.5:1 for text, 3:1 for graphical objects (1.4.11). */
export const TEXT_TOKENS = ["muted-foreground", "success", "warning"] as const;
export const GRAPHIC_TOKENS = ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5"] as const;
