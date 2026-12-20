/** Domain API client: notifications (#864). */

import { apiClient, isNotFound } from "./shared";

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
  return apiClient.patch<{ success: boolean }>(
    `/notifications/preferences/${eventType}`,
    { channel, enabled },
  );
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
  created_at?: string;
  /** camelCase alias emitted by some components. */
  createdAt?: string;
}

export async function fetchNotifications(
  signal?: AbortSignal,
): Promise<NotificationItem[]> {
  const payload = await apiClient.get<unknown>("/notifications", { signal });
  const raw = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { notifications?: unknown[] })?.notifications)
      ? (payload as { notifications: unknown[] }).notifications
      : [];
  return sortNotificationsByRecency(raw.map(normalizeNotification));
}

export async function fetchUnreadCount(
  signal?: AbortSignal,
): Promise<{ count: number }> {
  return apiClient.get(`/notifications/unread-count`, { signal });
}

export async function markNotificationAsRead(
  notificationId: string,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>(
    `/notifications/${notificationId}/read`,
  );
}

export async function markAllNotificationsAsRead(): Promise<{
  success: boolean;
}> {
  return apiClient.post<{ success: boolean }>("/notifications/read-all");
}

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

export async function fetchEmailNotificationPreferences(
  signal?: AbortSignal,
): Promise<EmailNotificationPreference[]> {
  return apiClient.get(`/notifications/preferences/email`, { signal });
}

export async function fetchNotificationPreferences(
  signal?: AbortSignal,
): Promise<NotificationPreference[]> {
  return apiClient.get(`/notifications/preferences`, { signal });
}

export function normalizeNotification(raw: any): NotificationItem {
  return {
    ...raw,
    id: raw.id,
    title: raw.title ?? undefined,
    message: raw.message ?? undefined,
    body: raw.body ?? raw.description ?? undefined,
    link: raw.link ?? raw.url ?? undefined,
    type: raw.type ?? raw.event_type ?? raw.eventType ?? undefined,
    invoice_id: raw.invoice_id ?? raw.invoiceId ?? undefined,
    read: Boolean(raw.read ?? raw.is_read ?? false),
    created_at: raw.created_at ?? raw.createdAt ?? undefined,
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
  return apiClient.put<{ success: boolean }>(
    "/notifications/preferences/email",
    { preferences },
  );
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

/* ─── Investor alert preferences (#531) ────────────────────────────────────── */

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
  signal?: AbortSignal,
): Promise<Partial<AlertPreferencesPayload> | null> {
  try {
    return await apiClient.get<Partial<AlertPreferencesPayload>>(
      `/investors/${encodeURIComponent(wallet)}/alert-preferences`,
      { token, signal },
    );
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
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
  return apiClient.put<SetAlertPreferencesResult>(
    `/investors/${encodeURIComponent(wallet)}/alert-preferences`,
    preferences,
    { token },
  );
}
