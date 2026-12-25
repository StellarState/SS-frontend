"use client";

/**
 * Invoice drafts list (#448)
 *
 * Shows all incomplete invoice drafts with last-saved timestamps.
 */

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { FileText, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useConfirm } from "@/hooks/useConfirm";
import { useLocale } from "@/hooks/useLocale";
import { useTimeZone } from "@/hooks/useTimeZone";
import { formatDateTime } from "@/lib/format";

interface Draft {
  id: string;
  title: string;
  lastSavedAt: Date;
  faceValue?: number;
}

interface InvoiceDraftsListProps {
  drafts: Draft[];
  isLoading?: boolean;
  onDelete?: (draftId: string) => Promise<void>;
}

export function InvoiceDraftsList({ drafts, isLoading = false, onDelete }: InvoiceDraftsListProps) {
  const confirm = useConfirm();
  const { t } = useTranslation();
  const { locale } = useLocale();
  const { timeZone } = useTimeZone();

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("drafts.title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={`placeholder-${i}`} className="space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-3 w-32" />
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  if (drafts.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="pt-6 text-center">
          <FileText className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
          <p className="text-sm text-muted-foreground">{t("drafts.empty")}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5" />
          {t("drafts.titleWithCount", { count: drafts.length })}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {drafts.map((draft) => (
            <div
              key={draft.id}
              className="flex items-center justify-between p-3 border rounded-lg hover:bg-accent/50 transition-colors"
            >
              <div className="flex-1">
                <h4 className="font-medium text-sm">
                  {draft.title || t("drafts.untitled")}
                </h4>
                <p className="text-xs text-muted-foreground">
                  {t("drafts.lastSaved", {
                    time: formatDateTime(draft.lastSavedAt, locale, timeZone),
                  })}
                </p>
              </div>
              <div className="flex gap-2">
                <Button asChild size="sm">
                  <Link href={`/dashboard/seller/invoices/${draft.id}/edit`}>
                    {t("drafts.resume")}
                  </Link>
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t("confirm.discardDraftConfirm")}
                  onClick={async () => {
                    const confirmed = await confirm({
                      title: t("confirm.discardDraftTitle"),
                      description: t("confirm.discardDraftDescription"),
                      confirmLabel: t("confirm.discardDraftConfirm"),
                      destructive: true,
                    });
                    if (confirmed && onDelete) {
                      await onDelete(draft.id);
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
