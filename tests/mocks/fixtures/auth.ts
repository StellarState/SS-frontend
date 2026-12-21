import type { AccountProfile, KycStatus } from "@/lib/api";
import { makeAccountProfile } from "@/lib/testing/factories";

export const mockAuthChallenge = {
  challengeXdr: "AAAAAgAAAABMOCKCHALLENGEXDR==",
} as const;

export const mockAuthToken = {
  token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJHVEVTVFdBTExFVCIsInJvbGUiOiJ1c2VyIn0.mock",
} as const;

export const mockKycStatus: { status: KycStatus; rejection_reason: string | null } = {
  status: "approved",
  rejection_reason: null,
};

export const mockAccountProfile: AccountProfile = makeAccountProfile();
