import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { evaluateCovenant, type CovenantMetric, type CovenantState } from "@/lib/covenants";

const SAMPLE_COVENANTS: CovenantMetric[] = [
  {
    id: "dscr",
    name: "Debt service coverage ratio",
    unit: "x",
    threshold: 1.25,
    currentValue: 1.31,
    direction: "minimum",
    warningBuffer: 0.1,
    testedAt: "2026-12-16T12:00:00.000Z",
  },
  {
    id: "leverage",
    name: "Net leverage",
    unit: "x",
    threshold: 3.5,
    currentValue: 3.72,
    direction: "maximum",
    warningBuffer: 0.1,
    testedAt: "2026-12-16T12:00:00.000Z",
    cureDeadline: "2026-12-28T00:00:00.000Z",
  },
  {
    id: "liquidity",
    name: "Minimum liquidity",
    unit: " XLM",
    threshold: 100_000,
    currentValue: 132_500,
    direction: "minimum",
    warningBuffer: 0.1,
    testedAt: "2026-12-16T12:00:00.000Z",
  },
];

const EVIDENCE_HISTORY = [
  { id: "ev-204", covenant: "Debt service coverage ratio", type: "Signed financial statement", date: "2026-12-16", reference: "ATT-DSCR-204" },
  { id: "ev-203", covenant: "Net leverage", type: "Borrowing base certificate", date: "2026-12-16", reference: "ATT-LEV-203" },
  { id: "ev-198", covenant: "Minimum liquidity", type: "Bank balance attestation", date: "2026-11-30", reference: "ATT-LIQ-198" },
];

const STATE_LABELS: Record<CovenantState, string> = {
  healthy: "Healthy",
  warning: "Warning",
  cure_period: "Cure period",
  breach: "Breach",
};

const STATE_VARIANTS: Record<CovenantState, "default" | "secondary" | "destructive" | "outline"> = {
  healthy: "default",
  warning: "outline",
  cure_period: "secondary",
  breach: "destructive",
};

function formatMetric(value: number, unit: string): string {
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 2 })}${unit}`;
}

export function CovenantMonitoringDashboard() {
  const evaluations = SAMPLE_COVENANTS.map((covenant) => ({
    covenant,
    evaluation: evaluateCovenant(covenant),
  }));
  const alerts = evaluations.filter(({ evaluation }) =>
    evaluation.state === "warning" || evaluation.state === "cure_period" || evaluation.state === "breach",
  );

  return (
    <div className="space-y-6" data-testid="covenant-dashboard">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Covenant monitoring</h1>
          <p className="mt-1 text-sm text-muted-foreground">Issuer covenant tests, thresholds, cure windows, and evidence.</p>
        </div>
        <Badge variant="outline" data-testid="covenant-data-source">Sample monitoring data</Badge>
      </div>

      <section aria-label="Covenant alerts" className="space-y-2" data-testid="covenant-alerts">
        {alerts.map(({ covenant, evaluation }) => (
          <div
            key={covenant.id}
            role={evaluation.state === "breach" || evaluation.state === "cure_period" ? "alert" : "status"}
            className="rounded-md border px-4 py-3 text-sm"
            data-testid={`covenant-alert-${covenant.id}`}
          >
            <span className="font-medium">{STATE_LABELS[evaluation.state]}: {covenant.name}.</span>{" "}
            {evaluation.state === "warning"
              ? "Headroom is within the warning buffer."
              : evaluation.state === "cure_period"
                ? `Threshold is breached; cure deadline ${new Date(covenant.cureDeadline!).toLocaleDateString()}.`
                : "Cure deadline has passed."}
          </div>
        ))}
      </section>

      <section aria-label="Covenant status" className="divide-y border-y" data-testid="covenant-status-list">
        {evaluations.map(({ covenant, evaluation }) => (
          <article key={covenant.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center" data-testid={`covenant-${covenant.id}`}>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-medium">{covenant.name}</h2>
                <Badge variant={STATE_VARIANTS[evaluation.state]}>{STATE_LABELS[evaluation.state]}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                Threshold {covenant.direction === "minimum" ? "minimum" : "maximum"}: {formatMetric(covenant.threshold, covenant.unit)}
                {" · "}Tested {new Date(covenant.testedAt).toLocaleDateString()}
              </p>
              {covenant.cureDeadline && evaluation.breached && (
                <p className="mt-1 text-xs text-muted-foreground">Cure deadline: {new Date(covenant.cureDeadline).toLocaleDateString()}</p>
              )}
            </div>
            <div className="text-left sm:text-right">
              <p className="text-xs text-muted-foreground">Current value</p>
              <p className="text-lg font-semibold tabular-nums">{formatMetric(covenant.currentValue, covenant.unit)}</p>
              <p className="text-xs text-muted-foreground">Headroom {formatMetric(evaluation.headroom, covenant.unit)}</p>
            </div>
          </article>
        ))}
      </section>

      <Card data-testid="covenant-evidence-history">
        <CardHeader>
          <CardTitle className="text-base">Evidence and attestation history</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y">
            {EVIDENCE_HISTORY.map((entry) => (
              <div key={entry.id} className="grid gap-1 px-6 py-3 text-sm sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p className="font-medium">{entry.covenant}</p>
                  <p className="text-xs text-muted-foreground">{entry.type} · {entry.reference}</p>
                </div>
                <time className="text-xs text-muted-foreground" dateTime={entry.date}>{new Date(`${entry.date}T00:00:00`).toLocaleDateString()}</time>
              </div>
            ))}
          </div>
          <p className="border-t px-6 py-3 text-xs text-muted-foreground">
            Sample records only. Live values, evidence verification, and alert delivery require issuer API integration.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
