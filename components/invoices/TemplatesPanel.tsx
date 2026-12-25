"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useConfirm } from "@/hooks/useConfirm";
import { useInvoiceTemplates } from "@/hooks/useInvoiceTemplates";
import { buildTemplate, hasExistingValues, templateValues } from "@/lib/invoiceTemplates";
import { useTranslation } from "react-i18next";

/** Saved templates for reusing recurring debtor and terms details. */
export function TemplatesPanel({
  values,
  onApply,
}: {
  values: { debtor?: string; terms?: string; description?: string };
  onApply: (values: { debtor: string; terms: string; description: string }) => void;
}) {
  const [name, setName] = useState("");
  const confirm = useConfirm();
  const { t } = useTranslation();
  const {
    data: templates = [],
    isLoading,
    saveTemplate,
    deleteTemplate,
    isSaving,
    isDeleting,
  } = useInvoiceTemplates();

  const apply = async (templateId: string) => {
    const template = templates.find((entry) => entry.id === templateId);
    if (!template) return;
    if (hasExistingValues(values)) {
      const confirmed = await confirm({
        title: t("confirm.applyTemplateTitle"),
        description: t("confirm.applyTemplateDescription"),
        confirmLabel: t("confirm.applyTemplateConfirm"),
      });
      if (!confirmed) return;
    }
    onApply(templateValues(template));
  };

  return (
    <section className="space-y-3 rounded-lg border p-4" data-testid="templates-panel">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{t("templates.title")}</h3>
        <span className="text-xs text-muted-foreground">
          {t("templates.saved", { count: templates.length })}
        </span>
      </div>

      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("templates.namePlaceholder")}
          aria-label={t("templates.nameAria")}
          data-testid="template-name"
        />
        <Button
          type="button"
          variant="outline"
          disabled={!name.trim() || isSaving}
          onClick={async () => {
            await saveTemplate(buildTemplate(name, values));
            setName("");
          }}
          data-testid="template-save"
        >
          {t("templates.save")}
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-12 w-full" data-testid="templates-loading" />
      ) : templates.length === 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="templates-empty">
          {t("templates.empty")}
        </p>
      ) : (
        <ul className="divide-y rounded-md border" data-testid="template-rows">
          {templates.map((template) => (
            <li key={template.id} className="flex items-center justify-between p-2 text-sm" data-testid={`template-${template.id}`}>
              <span className="font-medium">{template.name}</span>
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="ghost" onClick={() => apply(template.id)} data-testid={`template-apply-${template.id}`}>
                  {t("templates.apply")}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isDeleting}
                  onClick={() => deleteTemplate(template.id)}
                  data-testid={`template-delete-${template.id}`}
                >
                  {t("templates.delete")}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
