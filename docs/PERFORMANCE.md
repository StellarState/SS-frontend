# Performance budgets and Lighthouse CI

Load performance is measured on every pull request and on every push to `dev`
by `.github/workflows/lighthouse.yml` (#879).

## What runs

1. The app is built (`npm run build`) and served with `npm run start`.
2. `lhci collect` runs Lighthouse **3 times per page** with the desktop preset on
   the key public pages listed in `perf/budgets.json`:
   `/`, `/marketplace`, `/fees`, `/status`, `/about`.
3. `lhci assert` compares the **median run** with the budgets. Exceeding any
   budget fails the check.
4. `scripts/lighthouse-report.mjs` writes a per-page table (with deltas against
   the baseline) to the job summary and to a single, updated PR comment.
5. Full HTML/JSON reports are uploaded as the `lighthouse-reports` artifact.

The API is not reachable in CI, so the numbers measure the application shell,
its JavaScript and its rendering, not backend latency.

## Budgets

Defined once in `perf/budgets.json` and read by both `lighthouserc.js` and the
report script.

| Metric                    | Budget       | Why                                              |
| ------------------------- | ------------ | ------------------------------------------------ |
| Performance score         | ≥ 80         | Overall health signal                            |
| First Contentful Paint    | ≤ 1800 ms    | web.dev "good" threshold                         |
| Largest Contentful Paint  | ≤ 2500 ms    | Core Web Vital, "good" threshold                 |
| Total Blocking Time       | ≤ 300 ms     | Lab proxy for INP (interactivity)                |
| Cumulative Layout Shift   | ≤ 0.1        | Core Web Vital, "good" threshold                 |
| JavaScript (transfer)     | ≤ 500 KB     | Bundle size budget per page                      |
| Total bytes (transfer)    | ≤ 1500 KB    | Page weight budget                               |

Change a budget only with a reason in the PR description (for example, a
feature that adds a necessary dependency), never just to make CI pass.

## Baseline

The run on `dev` stores the medians as the baseline
(`npm run perf:baseline`) and uploads it as the `lighthouse-baseline`
artifact. To record it in the repository, download that artifact and commit it
as `perf/lighthouse-baseline.json`, or run locally:

```bash
npm run build
npm run perf:lighthouse    # collect + assert
npm run perf:baseline      # write perf/lighthouse-baseline.json
```

PR reports show each metric's change against the committed baseline.

## Investigating a failure

1. Open the job summary or the PR comment to see which page and metric failed.
2. Download the `lighthouse-reports` artifact and open the HTML report for that
   page (`.lighthouseci/reports/*.html`). Check its **Opportunities** and
   **Diagnostics** sections.
3. By metric:
   - **JS / total bytes:** run `ANALYZE=true npm run build` or inspect
     `.next/static/chunks`. Look for new dependencies, missing `dynamic()`
     imports for heavy client-only components (charts, QR, wallets) and
     server components turned into client components.
   - **LCP:** find the LCP element in the report. Use `next/image` with
     `priority` for hero images, avoid client-only rendering of above-the-fold
     content, and check web-font loading.
   - **CLS:** reserve space for images, skeletons and banners, and avoid
     inserting content above existing content after load.
   - **TBT:** look at **Main-thread work** and **JavaScript execution time**.
     Defer non-critical work and split large client bundles.
4. Reproduce locally with `npm run build && npm run perf:lighthouse`.

## Production web vitals

`components/monitoring/WebVitalsReporter.tsx` (mounted in `app/layout.tsx`)
reports LCP, CLS, INP, FCP and TTFB from real browsers in production through
`lib/webVitals.ts`:

- every metric is added as a Sentry breadcrumb;
- metrics rated **poor** are captured as Sentry warnings tagged `web_vital`,
  `web_vital_rating` and `route`, so regressions can be filtered and alerted on;
- if `NEXT_PUBLIC_WEB_VITALS_ENDPOINT` is set, each metric is also sent there
  with `navigator.sendBeacon`.

Thresholds in `lib/webVitals.ts` match the budgets above.
