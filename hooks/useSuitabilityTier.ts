"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchSuitabilityAssessment,
  submitSuitabilityAssessment,
} from "@/lib/api/suitability";
import {
  isAssessmentExpired,
  type Answers,
  type SuitabilityAssessment,
} from "@/lib/suitability";

/**
 * Investor suitability tier, read from the account API (#828).
 *
 * The scored result lives on the server so it follows the account and cannot
 * be edited in the browser. `expired` is true once the assessment passes its
 * expiry, which blocks investment until the questionnaire is retaken.
 */
export function useSuitabilityTier() {
  const [assessment, setAssessment] = useState<SuitabilityAssessment | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    fetchSuitabilityAssessment()
      .then((result) => {
        if (!cancelled) setAssessment(result);
      })
      .catch(() => {
        if (!cancelled) setAssessment(null);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const submitAssessment = useCallback(async (answers: Answers) => {
    setIsSubmitting(true);
    try {
      const result = await submitSuitabilityAssessment(answers);
      setAssessment(result);
      setSubmitError(null);
      return result;
    } catch (error) {
      setSubmitError("Could not save your risk profile. Try again.");
      throw error;
    } finally {
      setIsSubmitting(false);
    }
  }, []);

  return {
    /** Server-scored tier, or null before the first assessment. */
    tier: assessment?.tier ?? null,
    assessment,
    expired: isAssessmentExpired(assessment),
    isLoading,
    submitAssessment,
    isSubmitting,
    submitError,
  };
}
