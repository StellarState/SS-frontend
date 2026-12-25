"use client";

/**
 * Draft resume banner (#448)
 *
 * Shows a banner for incomplete invoice drafts with a resume button.
 */

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FileText, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useConfirm } from "@/hooks/useConfirm";
import { useLocale } from "@/hooks/useLocale";

interface DraftResumeBannerProps {
  draftId: string;
  title: string;
  lastSavedAt: Date;
  onResume: () => void;
  onDiscard: () => void;
}

export function DraftResumeBanner({
  draftId,
  title,
  lastSavedAt,
  onResume,
  onDiscard,
}: DraftResumeBannerProps) {
  const [isDismissed, setIsDismissed] = useState(false);
  const confirm = useConfirm();
  const { t } = useTranslation();
  const { locale } = useLocale();

  if (isDismissed) return null;

  const timeAgo = new Intl.RelativeTimeFormat(locale).format(
    Math.round((lastSavedAt.getTime() - Date.now()) / 1000),
    "second"
  );

  return (
    <Card className="border-blue-200 bg-blue-50/50 dark:border-blue-800 dark:bg-blue-950/20">
      <div className="flex items-center justify-between p-4">
        <div className="flex items-center gap-3">
          <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <div className="flex-1">
            <p className="font-medium text-sm">{t("drafts.resumeDraft", { title })}</p>
            <p className="text-xs text-muted-foreground">
              {t("drafts.lastSaved", { time: timeAgo })}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={onResume}>
            {t("drafts.resume")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              const confirmed = await confirm({
                title: t("confirm.discardDraftTitle"),
                description: t("confirm.discardDraftDescription"),
                confirmLabel: t("confirm.discardDraftConfirm"),
                destructive: true,
              });
              if (confirmed) onDiscard();
            }}
          >
            {t("drafts.discard")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIsDismissed(true)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
