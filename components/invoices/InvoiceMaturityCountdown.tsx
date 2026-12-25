"use client";

/**
 * Enhanced maturity countdown display (#460)
 * Shows days to settlement in a prominent card format
 */

import { useTranslation } from "react-i18next";
import { useCountdown } from "@/hooks/useCountdown";
import { useLocale } from "@/hooks/useLocale";
import { useTimeZone } from "@/hooks/useTimeZone";
import { isExpired } from "@/components/marketplace";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDateWithTimeZone, formatNumber } from "@/lib/format";

interface InvoiceMaturityCountdownProps {
  maturityDate: string | null | undefined;
  maturityAmount?: number;
}

export function InvoiceMaturityCountdown({
  maturityDate,
  maturityAmount,
}: InvoiceMaturityCountdownProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { timeZone } = useTimeZone();
  const hasMaturityDate = Boolean(maturityDate);
  const matured = hasMaturityDate && isExpired(maturityDate as string);
  const countdown = useCountdown(
    maturityDate ?? null,
    hasMaturityDate && !matured
  );

  if (!hasMaturityDate) return null;

  const daysRemaining = countdown.days;
  const isUrgent = daysRemaining <= 7;
  const isCritical = daysRemaining <= 1;

  if (matured) {
    return (
      <Card className="border-amber-200 bg-amber-50">
        <CardHeader className="pb-3">
          <CardTitle className="text-base text-amber-900">
            {t("invoice.settlementComplete")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-amber-800">
            {t("invoice.settlementCompleteBody")}
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">{t("invoice.daysToSettlement")}</CardTitle>
          {isUrgent && (
            <Badge variant="destructive" className="text-xs">
              {isCritical ? t("invoice.critical") : t("invoice.urgent")}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <p className="text-3xl font-bold text-primary">{daysRemaining}</p>
          <p className="text-xs text-muted-foreground">
            {daysRemaining === 0
              ? t("invoice.settlementToday")
              : daysRemaining === 1
              ? t("invoice.settlementTomorrow")
              : t("invoice.settlementIn", { count: daysRemaining })}
          </p>
        </div>

        <div className="rounded-md bg-slate-50 p-3">
          <p className="text-xs text-slate-600">
            {t("invoice.settlementDate")}{" "}
            <span className="font-mono font-semibold">
              {formatDateWithTimeZone(maturityDate as string, timeZone, locale)}
            </span>
          </p>
          {maturityAmount !== undefined && (
            <p className="text-xs text-slate-600 mt-1">
              {t("invoice.settlementAmount")}{" "}
              <span className="font-mono font-semibold">
                $
                {formatNumber(
                  maturityAmount,
                  { minimumFractionDigits: 2, maximumFractionDigits: 2 },
                  locale
                )}
              </span>
            </p>
          )}
        </div>

        <div className="text-xs text-muted-foreground pt-2 border-t">
          <p>
            {t("invoice.timeRemaining")} {countdown.days}d {countdown.hours}h {countdown.minutes}m
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
