"use client";

import { useState } from "react";
import { format } from "date-fns";
import { UserProfile } from "@/components/dashboard/UserProfile";
import { RiskProfileQuestionnaire } from "@/components/onboarding/RiskProfileQuestionnaire";
import { AccreditationRenewalBanner } from "@/components/investor/AccreditationRenewalBanner";
import { AccreditationTierBadge } from "@/components/investor/AccreditationTierBadge";
import { Button } from "@/components/ui/button";
import { ThemeSelector } from "@/components/layout/ThemeSelector";
import { Card, CardContent } from "@/components/ui/card";
import { useAccreditationStatus } from "@/hooks/useAccreditationStatus";
import { usePageTitle } from "@/hooks/usePageTitle";
import { useSuitabilityTier } from "@/hooks/useSuitabilityTier";
import { TIER_LABELS } from "@/lib/suitability";

export default function ProfilePage() {
  usePageTitle("Profile");
  const {
    tier,
    expired,
    submitAssessment,
    isSubmitting,
    submitError,
  } = useSuitabilityTier();
  const [retaking, setRetaking] = useState(false);
  const { data: accreditation, isError: accreditationError } = useAccreditationStatus();
  const expiry = accreditation?.expires_at ? new Date(accreditation.expires_at) : null;
  const accreditationExpiry = expiry && !Number.isNaN(expiry.getTime()) ? expiry : null;

  return (
    <main className="container mx-auto px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold">Profile</h1>
      <div className="mb-6">
        <AccreditationRenewalBanner />
      </div>
      <UserProfile />

      <section id="accreditation" className="mt-8 space-y-3" aria-labelledby="accreditation-heading">
        <h2 id="accreditation-heading" className="text-lg font-semibold">
          Accreditation
        </h2>
        {accreditation ? (
          <div className="flex flex-wrap items-center gap-3">
            <AccreditationTierBadge tier={accreditation.tier} />
            {accreditationExpiry && (
              <p className="text-sm text-muted-foreground" data-testid="profile-accreditation-expiry">
                Expires {format(accreditationExpiry, "MMM d, yyyy")}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {accreditationError
              ? "Couldn't load your accreditation status."
              : "Connect your wallet to see your accreditation status."}
          </p>
        )}
      </section>

      <section className="mt-8 space-y-3" aria-labelledby="risk-profile-heading">
        <h2 id="risk-profile-heading" className="text-lg font-semibold">
          Risk profile
        </h2>
        {retaking ? (
          <RiskProfileQuestionnaire
            onComplete={(answers) => {
              void submitAssessment(answers).then(() => setRetaking(false));
            }}
            onCancel={() => setRetaking(false)}
          />
        ) : (
          <div className="space-y-2">
            {expired && (
              <p
                role="alert"
                className="rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900"
                data-testid="suitability-expired"
              >
                Your risk profile has expired. Retake the questionnaire to keep investing.
              </p>
            )}
            {submitError && (
              <p role="alert" className="text-sm text-red-700" data-testid="suitability-submit-error">
                {submitError}
              </p>
            )}
            <div className="flex items-center gap-4">
              <p className="text-sm">
                Suitability tier:{" "}
                <strong data-testid="profile-tier">{tier ? TIER_LABELS[tier] : "Not set"}</strong>
              </p>
              <Button variant="outline" disabled={isSubmitting} onClick={() => setRetaking(true)}>
                {tier ? "Retake questionnaire" : "Take questionnaire"}
              </Button>
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="settings-heading" className="mt-8">
        <h2 id="settings-heading" className="mb-4 text-lg font-semibold">
          Settings
        </h2>
        <Card>
          <CardContent className="pt-6">
            <ThemeSelector />
          </CardContent>
        </Card>
      </section>
    </main>
  );
}
