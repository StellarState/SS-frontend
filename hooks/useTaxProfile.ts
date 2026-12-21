"use client";

import { useState, useEffect, useCallback } from "react";
import {
  deleteTaxProfile,
  fetchTaxProfile,
  saveTaxProfileToServer,
  type ServerTaxProfile,
} from "@/lib/api/taxProfile";
import { STORAGE_KEYS, removeRawStorageItem, removeStorageItem } from "@/lib/storage";

export type TaxFormType = "W-9" | "W-8BEN" | "W-8BEN-E" | "OTHER";
export type TaxProfileStatus = "missing" | "pending" | "submitted" | "verified" | "rejected";

export interface TaxProfileData {
  country: string;
  maskedTin: string;
  formType: TaxFormType;
  certified: boolean;
  status: TaxProfileStatus;
  submittedAt: string;
  verifiedAt?: string;
}

export const TAX_STORAGE_KEY = "ss_tax_profile";

/**
 * Mask a Taxpayer Identification Number, showing only the last 4 characters.
 * Never displays or persists full unmasked numbers.
 */
export function maskTaxId(rawTin: string): string {
  const trimmed = rawTin.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 4) {
    return "••••";
  }
  const lastFour = trimmed.slice(-4);
  return `••••••${lastFour}`;
}

/**
 * Country-specific regulatory help text explaining required tax forms.
 */
export function getCountryHelpText(country: string): string {
  const norm = country.trim().toUpperCase();
  if (norm === "US" || norm === "USA" || norm === "UNITED STATES") {
    return "US persons (citizens, permanent residents, and domestic entities) must submit Form W-9 to certify their TIN (SSN or EIN) for IRS interest and yield reporting.";
  }
  if (norm === "GB" || norm === "UK" || norm === "UNITED KINGDOM" || norm === "DE" || norm === "GERMANY" || norm === "CA" || norm === "CANADA" || norm === "FR" || norm === "FRANCE") {
    return "Non-US individual investors must submit Form W-8BEN to certify foreign status and claim applicable bilateral tax treaty withholding rates.";
  }
  return "Non-US investors must submit Form W-8BEN (individuals) or Form W-8BEN-E (entities) to certify foreign tax residency before receiving invoice factoring distributions.";
}

/**
 * Suggest recommended tax form for a selected country.
 */
export function getDefaultFormForCountry(country: string): TaxFormType {
  const norm = country.trim().toUpperCase();
  if (norm === "US" || norm === "USA" || norm === "UNITED STATES") {
    return "W-9";
  }
  return "W-8BEN";
}

function toTaxProfileData(server: ServerTaxProfile): TaxProfileData {
  return {
    country: server.country,
    maskedTin: server.maskedTin,
    formType: (["W-9", "W-8BEN", "W-8BEN-E"].includes(server.formType)
      ? server.formType
      : "OTHER") as TaxFormType,
    certified: server.certified,
    status: server.status,
    submittedAt: server.submittedAt,
    verifiedAt: server.verifiedAt,
  };
}

/**
 * Server-backed tax profile (#819). On mount any previously stored browser
 * copy is cleared (migration) and the profile/status are read from the
 * backend, so the profile is available on another device and verification
 * status cannot be changed by the user.
 */
export function useTaxProfile() {
  const [profile, setProfile] = useState<TaxProfileData | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (typeof window !== "undefined") {
      // Migration: tax identifiers must not remain in browser storage.
      removeStorageItem(STORAGE_KEYS.taxProfile);
      try {
        removeRawStorageItem(TAX_STORAGE_KEY);
      } catch {
        // Storage unavailable; server remains source of truth.
      }
    }
    try {
      const server = await fetchTaxProfile();
      setProfile(server ? toTaxProfileData(server) : null);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load tax profile");
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const saveTaxProfile = useCallback(
    async (input: {
      country: string;
      tin: string;
      formType: TaxFormType;
      certified: boolean;
    }): Promise<TaxProfileData> => {
      if (!input.country.trim()) {
        throw new Error("Country of tax residence is required");
      }
      if (!input.tin.trim()) {
        throw new Error("Tax Identification Number (TIN) is required");
      }
      if (!input.certified) {
        throw new Error("You must certify the tax statements before submitting");
      }
      const server = await saveTaxProfileToServer({
        country: input.country.trim(),
        tin: input.tin.trim(),
        formType: input.formType,
        certified: true,
      });
      const saved = toTaxProfileData(server);
      setProfile(saved);
      return saved;
    },
    []
  );

  const resetTaxProfile = useCallback(async () => {
    await deleteTaxProfile();
    removeStorageItem(STORAGE_KEYS.taxProfile);
    if (typeof window !== "undefined") {
      try {
        removeRawStorageItem(TAX_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    setProfile(null);
  }, []);

  const status: TaxProfileStatus = profile ? profile.status : "missing";
  const isMissing = status === "missing";
  const isPending = status === "pending" || status === "submitted";
  const isSubmitted = isPending;
  const isVerified = status === "verified";
  const isRejected = status === "rejected";
  const canClaimPayout = isPending || isVerified;
  const payoutBlockReason = isMissing
    ? "Tax residency and tax form collection are required before claiming invoice factoring payouts. Please complete your tax profile in Settings or Onboarding."
    : isRejected
      ? "Your tax profile was rejected. Please correct and resubmit it before claiming invoice factoring payouts."
      : null;

  return {
    profile,
    status,
    isLoaded,
    loadError,
    isMissing,
    isPending,
    isSubmitted,
    isVerified,
    isRejected,
    canClaimPayout,
    payoutBlockReason,
    saveTaxProfile,
    resetTaxProfile,
    reloadProfile: loadProfile,
  };
}
