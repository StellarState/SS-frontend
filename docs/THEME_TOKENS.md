# Theme colour tokens

Components never hard-code colours. Every colour comes from a token defined in
`app/globals.css`, so it adapts to light/dark mode and to the high-contrast and
colour-blind palettes. `npm run lint:design` (run in CI) fails on any hex colour
in `app/`, `components/` or `hooks/`.

## How to use a colour

| Where                              | Use                                                         |
| ---------------------------------- | ----------------------------------------------------------- |
| Tailwind class                     | `bg-primary`, `text-muted-foreground`, `text-success`, `fill-chart-1` |
| Recharts / SVG / third-party props | `themeColors.*` or `chartColors[n]` from `@/lib/themeTokens` (CSS variables) |
| A brand-new colour                 | Add a token to `:root` and `.dark`, register it in `@theme inline`, document it here |

```tsx
import { themeColors } from "@/lib/themeTokens";

<Area stroke={themeColors.primarySeries} fill={themeColors.primarySeries} />
```

## Palette

### Core (shadcn)

`background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`,
`muted-foreground`, `accent`, `destructive`, `border`, `input`, `ring`. Each
has a `-foreground` pair where relevant. Values are in `app/globals.css`.

### Chart and status tokens (#855)

| Token         | Light     | Dark      | Semantic alias (`themeColors`) | Use                      |
| ------------- | --------- | --------- | ------------------------------ | ------------------------ |
| `--chart-1`   | `#2563eb` | `#60a5fa` | `primarySeries`                | Main data series         |
| `--chart-2`   | `#d97706` | `#fbbf24` | `highlight`                    | Thresholds, kink markers |
| `--chart-3`   | `#16a34a` | `#4ade80` | `positive`                     | Bids, gains, current     |
| `--chart-4`   | `#6366f1` | `#818cf8` | `accent`                       | Simulated / secondary    |
| `--chart-5`   | `#dc2626` | `#f87171` | `negative`                     | Asks, losses             |
| `--success`   | `#15803d` | `#4ade80` | —                              | Success text             |
| `--warning`   | `#b45309` | `#fbbf24` | —                              | Warning text             |
| `--qr-foreground` / `--qr-background` | `#000000` / `#ffffff` | same | `qrForeground` / `qrBackground` | QR codes (always dark-on-light so they scan) |

The colour-blind palette (`[data-palette="color-blind"]`) overrides
`--chart-1`…`--chart-4` with Okabe-Ito hues.

## Contrast

`lib/__tests__/themeTokens.test.ts` asserts, in both light and dark themes:

- text tokens (`muted-foreground`, `success`, `warning`) reach **4.5:1** on the
  page background and on cards (WCAG 1.4.3);
- chart tokens reach **3:1** on the page background (WCAG 1.4.11, graphical
  objects);
- the reference values in `lib/themeTokens.ts` match `app/globals.css`.

Charts must still pair colour with a non-colour cue (dash pattern, marker or
label, see `useChartPalette`).
