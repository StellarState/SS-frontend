/**
 * Dispute evidence upload, signing, and persistence (#817).
 *
 * File evidence is uploaded to the document API and the CID it returns is
 * the only CID recorded — there is no locally invented fallback.
 * Attestations are signed with the connected wallet over a canonical
 * message, and every submission is persisted through the API so evidence
 * survives a reload.
 */

import type { DisputeTimelineEvent, EvidencePayload, EvidenceType, ParticipantRole } from "@/lib/disputeEvidence";
import { API_BASE, asRecord, authHeaders, readApiJson, stringFrom } from "./shared";

export const EVIDENCE_MAX_FILE_BYTES = 10 * 1024 * 1024;
export const EVIDENCE_ACCEPTED_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
] as const;

export function validateEvidenceFile(file: File): void {
  if (!EVIDENCE_ACCEPTED_TYPES.includes(file.type as (typeof EVIDENCE_ACCEPTED_TYPES)[number])) {
    throw new Error(
      `Unsupported file type "${file.type || "unknown"}". Accepted: PDF, PNG, JPEG, WebP, or plain text.`,
    );
  }
  if (file.size === 0) throw new Error("Evidence file is empty");
  if (file.size > EVIDENCE_MAX_FILE_BYTES) {
    throw new Error(
      `Evidence file exceeds the ${Math.round(EVIDENCE_MAX_FILE_BYTES / (1024 * 1024))} MB limit`,
    );
  }
}

export interface UploadedEvidenceFile {
  cid: string;
  fileName: string;
  fileMimeType: string;
  fileSizeBytes: number;
}

/** Upload a file to the document API; resolves only with its returned CID. */
export async function uploadEvidenceFile(
  file: File,
  token?: string,
): Promise<UploadedEvidenceFile> {
  validateEvidenceFile(file);
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/documents/upload`, {
    method: "POST",
    headers: authHeaders(token),
    body: formData,
  });
  if (!res.ok) throw new Error("Failed to upload evidence file");
  const payload = asRecord(await readApiJson<unknown>(res));
  const cid =
    stringFrom(payload.cid) ||
    stringFrom(payload.ipfs_cid) ||
    stringFrom(payload.ipfsCid) ||
    stringFrom(payload.document_cid);
  if (!cid) throw new Error("Document API did not return a CID for the uploaded file");
  return {
    cid,
    fileName: file.name,
    fileMimeType: file.type,
    fileSizeBytes: file.size,
  };
}

/** Canonical message an attestation signature commits to. */
export function attestationMessage(input: {
  invoiceId: string;
  signer: string;
  claim: string;
}): string {
  return [
    "StellarSettle dispute attestation",
    `invoice:${input.invoiceId}`,
    `signer:${input.signer}`,
    `claim:${input.claim}`,
  ].join("\n");
}

export type SignMessageFn = (message: string) => Promise<string | null>;

/** Resolve a wallet message signer (Freighter/Albedo) when available. */
export function getWalletMessageSigner(): SignMessageFn | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    freighterApi?: {
      signMessage?: (message: string) => Promise<{ signedMessage?: string } | string>;
    };
    albedo?: {
      signMessage?: (options: { message: string }) => Promise<{ signedMessage?: string }>;
    };
  };
  if (w.freighterApi?.signMessage) {
    const sign = w.freighterApi.signMessage.bind(w.freighterApi);
    return async (message) => {
      const result = await sign(message);
      return typeof result === "string" ? result : result.signedMessage ?? null;
    };
  }
  if (w.albedo?.signMessage) {
    const sign = w.albedo.signMessage.bind(w.albedo);
    return async (message) => (await sign({ message })).signedMessage ?? null;
  }
  return null;
}

/** Request a verifiable wallet signature for an attestation claim. */
export async function signAttestation(
  input: { invoiceId: string; signer: string; claim: string },
  signMessage: SignMessageFn | null = getWalletMessageSigner(),
): Promise<string> {
  if (!signMessage) {
    throw new Error("Wallet signer unavailable — connect a wallet that can sign messages");
  }
  const signature = await signMessage(attestationMessage(input));
  if (!signature) throw new Error("Attestation was not signed");
  return signature;
}

export interface PersistEvidenceInput {
  actorRole: ParticipantRole;
  actorAddress: string;
  evidenceType: EvidenceType;
  title: string;
  payload: EvidencePayload;
  isConfidential: boolean;
}

/** Persist an evidence submission through the API. */
export async function persistEvidence(
  invoiceId: string,
  input: PersistEvidenceInput,
  token?: string,
): Promise<DisputeTimelineEvent | null> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/dispute/evidence`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) throw new Error("Failed to save evidence");
  const payload = await readApiJson<unknown>(res);
  return normalizeEvidenceEvent(payload);
}

function normalizeEvidenceEvent(raw: unknown): DisputeTimelineEvent | null {
  const record = asRecord(raw);
  const eventId = stringFrom(record.eventId) || stringFrom(record.id);
  if (!eventId) return null;
  return raw as DisputeTimelineEvent;
}

/** Load persisted evidence so the timeline survives a reload. */
export async function fetchPersistedEvidence(
  invoiceId: string,
  token?: string,
): Promise<DisputeTimelineEvent[]> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/dispute/evidence`,
    { headers: authHeaders(token), cache: "no-store" },
  );
  if (!res.ok) throw new Error("Failed to load dispute evidence");
  const payload = await readApiJson<unknown>(res);
  const rows = Array.isArray(payload)
    ? payload
    : Array.isArray(asRecord(payload).events)
      ? (asRecord(payload).events as unknown[])
      : [];
  return rows
    .map(normalizeEvidenceEvent)
    .filter((row): row is DisputeTimelineEvent => row !== null);
}
