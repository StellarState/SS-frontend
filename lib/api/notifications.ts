import { API_BASE, authHeaders } from "./shared";
import { asRecord, booleanField, optionalStringField, stringField } from "@/lib/unknown";
import type { Invoice } from "./types";

export type NotificationEventType =
  | "new_invoice"
  | "funding_milestone"
  | "settlement"
  | "invoice_funded"
  | "invoice_settled"
  | "invoice_rejected"
  | "deadline_extended"
  | "invoice_matured"
  | "payout"
  | "dispute"
  | "security";

export type NotificationChannel = "email" | "in_app";

export async function updateNotificationPreference(
  eventType: NotificationEventType,
  channel: NotificationChannel,
  enabled: boolean,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/notifications/preferences/${eventType}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel, enabled }),
    },
  );
  if (!res.ok) throw new Error("Failed to update notification preference");
  return res.json();
}

/* ─── Notification centre (issue #283) ──────────────────────────────────── */

export interface NotificationItem {
  id: string;
  /** Short notification title, e.g. "Invoice fully funded". */
  title?: string;
  /** Alternative message field some backend versions return. */
  message?: string;
  /** Optional longer body text. */
  body?: string;
  /** Notification category, used for icons and deep links. */
  type?: string;
  /** Invoice this notification refers to, when applicable. */
  invoice_id?: string | null;
  /** Where clicking the notification should navigate, e.g. /marketplace/123. */
  link?: string;
  read: boolean;
  /** snake_case alias emitted by some backend versions. */
  is_read?: boolean;
  created_at?: string;
  /** camelCase alias emitted by some components. */
  createdAt?: string;
}

export async function fetchNotifications(): Promise<NotificationItem[]> {
  const res = await fetch(`${API_BASE}/notifications`);
  if (!res.ok) throw new Error("Failed to fetch notifications");
  const payload = await res.json();
  const raw = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.notifications)
      ? payload.notifications
      : [];
  return sortNotificationsByRecency(raw.map(normalizeNotification));
}

export async function fetchUnreadCount(): Promise<{ count: number }> {
  const res = await fetch(`${API_BASE}/notifications/unread-count`);
  if (!res.ok) throw new Error("Failed to fetch unread count");
  return res.json();
}

export async function markNotificationAsRead(
  notificationId: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/notifications/${notificationId}/read`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to mark notification as read");
  return res.json();
}

export async function markAllNotificationsAsRead(): Promise<{
  success: boolean;
}> {
  const res = await fetch(`${API_BASE}/notifications/read-all`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to mark all notifications as read");
  return res.json();
}

/* ─── Settled-invoice pro-rata returns (issue #284) ─────────────────────── */

export interface EmailNotificationPreference {
  event_type: EmailNotificationType;
  email: boolean;
}

export type EmailNotificationType =
  | "settlement"
  | "kyc_status"
  | "watchlist_invoice_match"
  | "secondary_market_sale"
  | "invoice_decision";

export async function fetchEmailNotificationPreferences(): Promise<
  EmailNotificationPreference[]
> {
  const res = await fetch(`${API_BASE}/notifications/preferences/email`);
  if (!res.ok) throw new Error("Failed to fetch notification preferences");
  return res.json();
}

export async function fetchNotificationPreferences(): Promise<
  NotificationPreference[]
> {
  const res = await fetch(`${API_BASE}/notifications/preferences`);
  if (!res.ok) throw new Error("Failed to fetch notification preferences");
  return res.json();
}

export function normalizeNotification(input: unknown): NotificationItem {
  const raw = asRecord(input);
  const read = booleanField(raw, ["read", "is_read"]);
  return {
    id: stringField(raw, ["id"]),
    title: optionalStringField(raw, ["title"]),
    message: optionalStringField(raw, ["message"]),
    body: optionalStringField(raw, ["body", "description"]),
    link: optionalStringField(raw, ["link", "url"]),
    type: optionalStringField(raw, ["type", "event_type", "eventType"]),
    invoice_id: optionalStringField(raw, ["invoice_id", "invoiceId"]),
    read,
    is_read: read,
    created_at: optionalStringField(raw, ["created_at", "createdAt"]),
    createdAt: optionalStringField(raw, ["createdAt", "created_at"]),
  };
}

export interface NotificationPreference {
  event_type: NotificationEventType;
  email: boolean;
  in_app: boolean;
}

export async function saveEmailNotificationPreferences(
  preferences: EmailNotificationPreference[],
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/notifications/preferences/email`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preferences }),
  });
  if (!res.ok) throw new Error("Failed to save notification preferences");
  return res.json();
}

export function sortNotificationsByRecency(
  notifications: NotificationItem[],
): NotificationItem[] {
  return [...notifications].sort((a, b) => {
    const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
    const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
    // Items with no timestamp sort last rather than jumping to the top.
    if (a.created_at && !b.created_at) return -1;
    if (!a.created_at && b.created_at) return 1;
    return bTime - aTime;
  });
}

export interface AlertPreferences {
  settlement: boolean;
  kyc_expiry: boolean;
  watchlist_change: boolean;
  auto_invest: boolean;
  maturity_approaching: boolean;
}

/** Full alert payload: the per-event toggles plus the maturity reminder days (#542). */
export interface AlertPreferencesPayload extends AlertPreferences {
  /** Days before maturity that trigger a reminder, e.g. `[30, 7]`. */
  maturity_reminder_days: number[];
}

/** Resolves `null` for a wallet that has never saved preferences (404). */
export async function fetchAlertPreferences(
  wallet: string,
  token?: string,
): Promise<Partial<AlertPreferencesPayload> | null> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/alert-preferences`,
    {
      headers: authHeaders(token),
    },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch alert preferences");
  return res.json();
}

export interface SetAlertPreferencesResult {
  success: boolean;
  /** Soroban transaction hash for the `set_alert_preferences` call. */
  tx_hash?: string;
}

/** Submits the `set_alert_preferences` contract call with every toggle state. */
export async function setAlertPreferences(
  wallet: string,
  preferences: AlertPreferencesPayload,
  token?: string,
): Promise<SetAlertPreferencesResult> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(wallet)}/alert-preferences`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify(preferences),
    },
  );
  if (!res.ok) throw new Error("Failed to save alert preferences");
  return res.json();
}

/* ─── Invoice performance leaderboard (#527) ───────────────────────────────── */
