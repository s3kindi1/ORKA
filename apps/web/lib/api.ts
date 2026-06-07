/**
 * Client-side API layer. Reads the access token from localStorage and
 * forwards it as a Bearer header. Never imports server-only modules.
 */

const BASE =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_URL) ||
  "http://localhost:8000";

// ── Token helpers ─────────────────────────────────────────────────────

export const TOKEN_KEY = "orka_access_token";
const REFRESH_KEY = "orka_refresh_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(REFRESH_KEY);
}

function setRefreshToken(token: string): void {
  localStorage.setItem(REFRESH_KEY, token);
}

// Attempt a silent token refresh. Returns true on success.
let _refreshing: Promise<boolean> | null = null;
async function tryRefresh(): Promise<boolean> {
  // Deduplicate concurrent refresh attempts
  if (_refreshing) return _refreshing;
  _refreshing = (async () => {
    const rt = getRefreshToken();
    if (!rt) return false;
    try {
      const res = await fetch(`${BASE}/api/v1/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: rt }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      if (data.access_token) {
        setToken(data.access_token);
        if (data.refresh_token) setRefreshToken(data.refresh_token);
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      _refreshing = null;
    }
  })();
  return _refreshing;
}

// ── Core fetch wrapper ────────────────────────────────────────────────

interface ApiError {
  code: string;
  message: string;
  details: Record<string, unknown>;
}

export class OrkaError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  _retry = true,
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${BASE}/api/v1${path}`, { ...options, headers });

  // 401 → try a silent refresh once, then retry the original request
  if (res.status === 401 && _retry) {
    const refreshed = await tryRefresh();
    if (refreshed) return apiFetch<T>(path, options, false);
    // Refresh failed — redirect to sign-in
    clearToken();
    if (typeof window !== "undefined") window.location.href = "/sign-in";
    throw new OrkaError(401, "session_expired", "Your session has expired. Please sign in again.");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    let message = `Request failed (${res.status})`;
    if (body?.error?.message) {
      message = body.error.message;
    } else if (Array.isArray(body?.detail) && body.detail.length > 0) {
      message = body.detail
        .map((d: { msg?: string; loc?: string[] }) =>
          d.loc ? `${d.loc.slice(1).join(".")}: ${d.msg}` : d.msg,
        )
        .join(" · ");
    }
    throw new OrkaError(res.status, body?.error?.code ?? "unknown", message);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// ── Auth ──────────────────────────────────────────────────────────────

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export async function signUp(body: {
  email: string;
  password: string;
  full_name: string;
  account_type: "admin" | "member";
  org_name?: string;
  join_code?: string;
}): Promise<AuthTokens> {
  const tokens = await apiFetch<AuthTokens>("/auth/signup", {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (tokens.refresh_token) setRefreshToken(tokens.refresh_token);
  return tokens;
}

export async function signIn(body: {
  email: string;
  password: string;
  mfa_code?: string;
}): Promise<AuthTokens> {
  const tokens = await apiFetch<AuthTokens>("/auth/signin", {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (tokens.refresh_token) setRefreshToken(tokens.refresh_token);
  return tokens;
}

export async function signOut(): Promise<void> {
  await apiFetch("/auth/logout", { method: "POST" }).catch(() => {});
  clearToken();
}

// ── Users ─────────────────────────────────────────────────────────────

export type UserRole =
  | "super_admin" | "org_admin" | "manager" | "analyst" | "finance" | "viewer";

export interface User {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  job_title: string | null;
  mfa_enabled: boolean;
  status: string;
  created_at: string;
  role: UserRole | null;
}

// General approver roles (manager and above) — used for budget-style approvals.
const APPROVER_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  "super_admin", "org_admin", "manager", "finance",
]);

export function canApprove(role: UserRole | null | undefined): boolean {
  return !!role && APPROVER_ROLES.has(role);
}

// Campaign approval requires org_admin+ (mirrors the backend). Org admins may
// approve their own campaigns (self-approval is allowed).
const CAMPAIGN_APPROVER_ROLES: ReadonlySet<UserRole> = new Set<UserRole>([
  "super_admin", "org_admin",
]);

export function canApproveCampaign(
  role: UserRole | null | undefined,
  _opts?: { isOwner?: boolean },
): boolean {
  return !!role && CAMPAIGN_APPROVER_ROLES.has(role);
}

export async function getMe(): Promise<User> {
  return apiFetch<User>("/users/me");
}

export async function updateProfile(body: {
  full_name?: string;
  job_title?: string;
  avatar_url?: string;
}): Promise<User> {
  return apiFetch<User>("/users/me", { method: "PATCH", body: JSON.stringify(body) });
}

// ── MFA & password ────────────────────────────────────────────────────

export interface MFAEnroll {
  secret: string;
  otpauth_uri: string;
  qr_code_data_url: string;
}

export async function enrollMfa(): Promise<MFAEnroll> {
  return apiFetch<MFAEnroll>("/auth/mfa/enroll", { method: "POST" });
}
export async function verifyMfa(code: string): Promise<{ message: string }> {
  return apiFetch("/auth/mfa/verify", { method: "POST", body: JSON.stringify({ code }) });
}
export async function disableMfa(code: string): Promise<{ message: string }> {
  return apiFetch("/auth/mfa/disable", { method: "POST", body: JSON.stringify({ code }) });
}
export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  return apiFetch("/auth/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
}

// ── Organisations ─────────────────────────────────────────────────────

export interface Org {
  id: string;
  name: string;
  slug: string;
  join_code: string | null;
  plan: string;
  settings: Record<string, unknown>;
}

export async function getMyOrg(): Promise<Org> {
  return apiFetch<Org>("/organizations/me");
}

// ── Campaigns ─────────────────────────────────────────────────────────

export interface Campaign {
  id: string;
  org_id: string;
  space_id: string | null;
  name: string;
  status: "draft" | "pending_approval" | "approved" | "live" | "completed";
  objective: string | null;
  start_date: string | null;
  end_date: string | null;
  budget_total: string | null;
  created_by: string;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export async function listCampaigns(params?: { space_id?: string }): Promise<Campaign[]> {
  const qs = params?.space_id ? `?space_id=${params.space_id}` : "";
  return apiFetch<Campaign[]>(`/campaigns${qs}`);
}

export async function createCampaign(body: {
  name: string;
  objective?: string;
  start_date?: string;
  end_date?: string;
  budget_total?: string;
  space_id?: string;
}): Promise<Campaign> {
  return apiFetch<Campaign>("/campaigns", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function getCampaign(id: string): Promise<Campaign> {
  return apiFetch<Campaign>(`/campaigns/${id}`);
}

export async function updateCampaign(
  id: string,
  body: { name?: string; objective?: string; start_date?: string; end_date?: string; budget_total?: string },
): Promise<Campaign> {
  return apiFetch<Campaign>(`/campaigns/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export async function transitionCampaign(
  id: string,
  status: Campaign["status"],
): Promise<Campaign> {
  return apiFetch<Campaign>(`/campaigns/${id}/transition`, {
    method: "POST",
    body: JSON.stringify({ status }),
  });
}

export async function getAISummary(campaignId: string): Promise<{ content: string; confidence: number; is_ai_generated: boolean }> {
  return apiFetch(`/ai/campaigns/${campaignId}/summary`, { method: "POST" });
}

export async function getAIRecommendations(context: Record<string, unknown>): Promise<{ content: string; confidence: number; is_ai_generated: boolean }> {
  return apiFetch(`/ai/recommendations`, { method: "POST", body: JSON.stringify({ context }) });
}

// ── Budgets ───────────────────────────────────────────────────────────

export interface Budget {
  id: string;
  org_id: string;
  campaign_id: string;
  name: string;
  total_amount: string;
  allocated_amount: string;
  actual_spend: string;
  currency: string;
  status: string;
  created_at: string;
}

export async function listBudgets(campaignId?: string): Promise<Budget[]> {
  const qs = campaignId ? `?campaign_id=${campaignId}` : "";
  return apiFetch<Budget[]>(`/budgets${qs}`);
}

export async function createBudget(body: {
  name: string;
  total_amount: string;
  currency?: string;
  campaign_id?: string;
}): Promise<Budget> {
  return apiFetch<Budget>("/budgets", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function allocateBudget(
  id: string,
  amount: string,
  cost_center_name?: string,
): Promise<Budget> {
  return apiFetch<Budget>(`/budgets/${id}/allocate`, {
    method: "POST",
    body: JSON.stringify({
      amount,
      ...(cost_center_name ? { cost_center_name } : {}),
    }),
  });
}

export async function approveBudget(id: string): Promise<Budget> {
  return apiFetch<Budget>(`/budgets/${id}/approve`, { method: "POST" });
}

// ── Notifications ─────────────────────────────────────────────────────

export interface Notification {
  id: string;
  type: string;
  category: string;
  title: string;
  body: string;
  action_url: string | null;
  priority: string;
  is_read: boolean;
  created_at: string;
}

export async function listNotifications(params?: {
  limit?: number;
  unread_only?: boolean;
}): Promise<Notification[]> {
  const qs = new URLSearchParams();
  if (params?.limit) qs.set("limit", String(params.limit));
  if (params?.unread_only) qs.set("unread_only", "true");
  const suffix = qs.toString() ? `?${qs}` : "";
  return apiFetch<Notification[]>(`/notifications${suffix}`);
}

/**
 * Subscribe to the real-time notification SSE stream.
 *
 * Uses fetch + a ReadableStream reader (not EventSource) so the JWT travels in
 * the Authorization header — never in the URL/query, which would risk it being
 * logged (CLAUDE.md §4.3 token hygiene).
 *
 * @param onNotification called with each parsed notification payload
 * @returns an unsubscribe function; caller MUST call it on unmount
 */
export function subscribeNotifications(
  onNotification: (data: unknown) => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const token = getToken();
  if (!token) return () => {};

  const controller = new AbortController();

  (async () => {
    try {
      const res = await fetch(`${BASE}/api/v1/notifications/stream`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      });
      if (!res.ok || !res.body) return;

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // SSE frames are separated by a blank line
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const dataLine = frame
            .split("\n")
            .find((l) => l.startsWith("data:"));
          if (!dataLine) continue;
          const payload = dataLine.slice(5).trim();
          if (!payload || payload === "connected") continue;
          try {
            onNotification(JSON.parse(payload));
          } catch {
            onNotification(payload);
          }
        }
      }
    } catch {
      // Aborted or network error — caller's polling fallback takes over
    }
  })();

  return () => controller.abort();
}

export async function getUnreadCount(): Promise<number> {
  const data = await apiFetch<{ count: number }>("/notifications/unread-count");
  return data.count;
}

export async function markRead(id: string): Promise<void> {
  await apiFetch(`/notifications/${id}/read`, { method: "PATCH" });
}

export async function markAllRead(): Promise<void> {
  await apiFetch("/notifications/read-all", { method: "POST" });
}

// Per-category delivery preferences (§M3): {category: {in_app, email}} + quiet hours.
export type NotificationChannelPref = { in_app: boolean; email: boolean };

export interface NotificationPrefs {
  preferences: Record<string, NotificationChannelPref>;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
}

export async function getNotificationPreferences(): Promise<NotificationPrefs> {
  return apiFetch<NotificationPrefs>("/notifications/preferences");
}

export async function updateNotificationPreferences(body: {
  preferences?: Record<string, NotificationChannelPref>;
  quiet_hours_start?: string | null;
  quiet_hours_end?: string | null;
}): Promise<{ message: string }> {
  return apiFetch("/notifications/preferences", {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

// ── Influencers ───────────────────────────────────────────────────────

export interface Influencer {
  id: string;
  org_id: string;
  handle: string;
  platform: string;
  full_name: string | null;
  follower_count: number;
  avg_engagement_rate: string;
  fake_follower_score: string;
  tier: string;
  status: string;
  niche_tags: string[];
  created_at: string;
}

export async function listInfluencers(params?: {
  q?: string;
  platform?: string;
  tier?: string;
  limit?: number;
}): Promise<Influencer[]> {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  if (params?.platform) qs.set("platform", params.platform);
  if (params?.tier) qs.set("tier", params.tier);
  if (params?.limit) qs.set("limit", String(params.limit));
  return apiFetch<Influencer[]>(`/influencers?${qs}`);
}

// ── Reports ───────────────────────────────────────────────────────────

export type ReportFormat = "pdf" | "excel" | "pptx";

export interface ReportJob {
  id: string;
  format: ReportFormat;
  status: "pending" | "running" | "completed" | "failed";
  download_url: string | null;
  error_detail: string | null;
  completed_at: string | null;
  created_at: string;
}

export async function createReport(body: {
  format: ReportFormat;
  parameters: Record<string, unknown>;
}): Promise<ReportJob> {
  return apiFetch<ReportJob>("/reports", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function getReport(id: string): Promise<ReportJob> {
  return apiFetch<ReportJob>(`/reports/${id}`);
}

export async function listReports(): Promise<ReportJob[]> {
  return apiFetch<ReportJob[]>("/reports");
}

// ── Media Plans ───────────────────────────────────────────────────────

export interface MediaPlan {
  id: string;
  org_id: string;
  space_id: string | null;
  campaign_id: string | null;
  title: string;
  objective: string;
  total_budget: string;
  currency: string;
  start_date: string;
  end_date: string;
  status: "draft" | "approved" | "live" | "completed";
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}

export interface MediaChannel {
  id: string;
  plan_id: string;
  channel: string;
  allocated_budget: string;
  objective_kpis: Record<string, unknown> | null;
  notes: string | null;
  flights: MediaFlight[];
}

export interface MediaFlight {
  id: string;
  channel_id: string;
  title: string;
  placement_type: string | null;
  start_date: string;
  end_date: string;
  budget: string;
  actual_spend: string;
  status: string;
}

// Plan + full channel/flight tree for the Gantt calendar.
export interface MediaPlanCalendar extends MediaPlan {
  channels: MediaChannel[];
}

export async function listMediaPlans(params?: { space_id?: string }): Promise<MediaPlan[]> {
  const qs = params?.space_id ? `?space_id=${params.space_id}` : "";
  return apiFetch<MediaPlan[]>(`/media-plans${qs}`);
}

export async function getMediaPlan(id: string): Promise<MediaPlan> {
  return apiFetch<MediaPlan>(`/media-plans/${id}`);
}

export async function getMediaPlanCalendar(id: string): Promise<MediaPlanCalendar> {
  return apiFetch<MediaPlanCalendar>(`/media-plans/${id}/calendar`);
}

export async function duplicateMediaPlan(id: string): Promise<MediaPlan> {
  return apiFetch<MediaPlan>(`/media-plans/${id}/duplicate`, { method: "POST" });
}

export async function createMediaPlan(body: {
  title: string;
  objective: string;
  total_budget: string;
  start_date: string;
  end_date: string;
  currency?: string;
  campaign_id?: string;
  space_id?: string;
}): Promise<MediaPlan> {
  return apiFetch<MediaPlan>("/media-plans", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function approveMediaPlan(id: string): Promise<MediaPlan> {
  return apiFetch<MediaPlan>(`/media-plans/${id}/approve`, { method: "POST" });
}

export async function addChannel(
  planId: string,
  body: { channel: string; allocated_budget: string; notes?: string },
): Promise<MediaChannel> {
  return apiFetch<MediaChannel>(`/media-plans/${planId}/channels`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function addFlight(
  planId: string,
  channelId: string,
  body: { title: string; start_date: string; end_date: string; budget: string; placement_type?: string },
): Promise<MediaFlight> {
  return apiFetch<MediaFlight>(
    `/media-plans/${planId}/channels/${channelId}/flights`,
    { method: "POST", body: JSON.stringify(body) },
  );
}

// ── Spaces (§M1b) ─────────────────────────────────────────────────────

export type SpaceVisibility = "private" | "public";
export type SpaceMemberRole = "viewer" | "contributor" | "manager" | "lead";

export interface Space {
  id: string;
  org_id: string;
  name: string;
  description: string | null;
  visibility: SpaceVisibility;
  parent_space_id: string | null;
  owner_id: string;
  created_by: string;
  archived_at: string | null;
  created_at: string;
  member_count: number;
  is_member: boolean;
}

export interface SpaceMember {
  user_id: string;
  space_id: string;
  role: SpaceMemberRole;
  display_name: string | null;
  avatar_url: string | null;
  joined_at: string;
}

export interface SpaceBudget {
  id: string;
  space_id: string;
  period: "quarterly" | "annual" | "custom";
  total_amount: string;
  currency: string;
  allocated_amount: string;
  spent_amount: string;
  status: string;
}

export interface BudgetAllocation {
  id: string;
  space_budget_id: string;
  category: string;
  allocated_amount: string;
  spent_amount: string;
  notes: string | null;
}

export interface BudgetOverview {
  org_total: string;
  org_allocated: string;
  org_spent: string;
  spaces: {
    space_id: string;
    name: string;
    parent_space_id: string | null;
    total_amount: string;
    allocated_amount: string;
    spent_amount: string;
    utilization_pct: number;
  }[];
}

export async function listSpaces(): Promise<Space[]> {
  return apiFetch<Space[]>("/spaces");
}
export async function createSpace(body: {
  name: string; description?: string; visibility?: SpaceVisibility; parent_space_id?: string;
}): Promise<Space> {
  return apiFetch<Space>("/spaces", { method: "POST", body: JSON.stringify(body) });
}
export async function getSpace(id: string): Promise<Space> {
  return apiFetch<Space>(`/spaces/${id}`);
}
export async function archiveSpace(id: string): Promise<void> {
  await apiFetch(`/spaces/${id}`, { method: "DELETE" });
}
export async function joinSpace(id: string): Promise<SpaceMember> {
  return apiFetch<SpaceMember>(`/spaces/${id}/join`, { method: "POST" });
}
export async function leaveSpace(id: string): Promise<void> {
  await apiFetch(`/spaces/${id}/leave`, { method: "POST" });
}
export async function listSpaceMembers(id: string): Promise<SpaceMember[]> {
  return apiFetch<SpaceMember[]>(`/spaces/${id}/members`);
}
export async function addSpaceMember(id: string, body: {
  user_id: string; role: SpaceMemberRole; display_name?: string;
}): Promise<SpaceMember> {
  return apiFetch<SpaceMember>(`/spaces/${id}/members`, { method: "POST", body: JSON.stringify(body) });
}
export async function removeSpaceMember(id: string, userId: string): Promise<void> {
  await apiFetch(`/spaces/${id}/members/${userId}`, { method: "DELETE" });
}
export async function getSpaceBudget(id: string): Promise<SpaceBudget | null> {
  return apiFetch<SpaceBudget | null>(`/spaces/${id}/budget`);
}
export async function createSpaceBudget(id: string, body: {
  period: "quarterly" | "annual" | "custom"; total_amount: string; currency?: string;
}): Promise<SpaceBudget> {
  return apiFetch<SpaceBudget>(`/spaces/${id}/budget`, { method: "POST", body: JSON.stringify(body) });
}
export async function listAllocations(id: string): Promise<BudgetAllocation[]> {
  return apiFetch<BudgetAllocation[]>(`/spaces/${id}/budget/allocations`);
}
export async function createAllocation(id: string, body: {
  category: string; allocated_amount: string; notes?: string;
}): Promise<BudgetAllocation> {
  return apiFetch<BudgetAllocation>(`/spaces/${id}/budget/allocations`, { method: "POST", body: JSON.stringify(body) });
}
export async function getBudgetOverview(): Promise<BudgetOverview> {
  return apiFetch<BudgetOverview>("/spaces/budget-overview");
}

// ── Dashboard overview (single aggregated payload, §M4) ───────────────

export interface DashboardOverview {
  campaigns: {
    total: number;
    draft: number;
    pending_approval: number;
    approved: number;
    live: number;
    completed: number;
  };
  budget: {
    total: string;
    allocated: string;
    spent: string;
    utilization_pct: number;
    spaces: {
      space_id: string;
      name: string;
      parent_space_id: string | null;
      total_amount: string;
      allocated_amount: string;
      spent_amount: string;
      utilization_pct: number;
    }[];
  };
  activity: { month: string; created: number; approved: number }[];
  spaces_count: number;
}

export async function getDashboardOverview(): Promise<DashboardOverview> {
  return apiFetch<DashboardOverview>("/dashboard/overview");
}

// ── Calendar events (shared team campaign calendar) ───────────────────

export type CalendarEventType =
  | "campaign" | "launch" | "meeting" | "deadline" | "review" | "other";

export interface CalendarEvent {
  id: string;
  org_id: string;
  title: string;
  event_type: CalendarEventType;
  start_date: string;
  end_date: string;
  all_day: boolean;
  campaign_id: string | null;
  notes: string | null;
  color: string | null;
  created_by: string;
  created_at: string;
}

export async function listCalendarEvents(start: string, end: string): Promise<CalendarEvent[]> {
  return apiFetch<CalendarEvent[]>(`/calendar-events?start=${start}&end=${end}`);
}

export async function createCalendarEvent(body: {
  title: string;
  event_type: CalendarEventType;
  start_date: string;
  end_date?: string;
  campaign_id?: string;
  notes?: string;
}): Promise<CalendarEvent> {
  return apiFetch<CalendarEvent>("/calendar-events", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function deleteCalendarEvent(id: string): Promise<void> {
  await apiFetch(`/calendar-events/${id}`, { method: "DELETE" });
}

// ── Custom Dashboards (§M4) ───────────────────────────────────────────

export type WidgetType =
  | "kpi_card" | "line_chart" | "bar_chart" | "pie_chart" | "table" | "map" | "text" | "image";
export type DashboardVisibility = "private" | "team" | "org" | "template";

export interface Dashboard {
  id: string;
  org_id: string;
  owner_id: string;
  title: string;
  description: string | null;
  visibility: DashboardVisibility;
  team_id: string | null;
  is_default: boolean;
  refresh_interval: number;
  created_at: string;
  updated_at: string;
}

export interface WidgetPosition { x: number; y: number; w: number; h: number }

export interface Widget {
  id: string;
  dashboard_id: string;
  widget_type: WidgetType;
  title: string | null;
  position: WidgetPosition;
  config: Record<string, unknown>;
  created_at: string;
}

export async function listDashboards(): Promise<Dashboard[]> {
  return apiFetch<Dashboard[]>("/dashboards");
}
export async function createDashboard(body: { title: string; description?: string; visibility?: DashboardVisibility }): Promise<Dashboard> {
  return apiFetch<Dashboard>("/dashboards", { method: "POST", body: JSON.stringify(body) });
}
export async function getDashboard(id: string): Promise<Dashboard> {
  return apiFetch<Dashboard>(`/dashboards/${id}`);
}
export async function deleteDashboard(id: string): Promise<void> {
  await apiFetch(`/dashboards/${id}`, { method: "DELETE" });
}
export async function listWidgets(dashboardId: string): Promise<Widget[]> {
  return apiFetch<Widget[]>(`/dashboards/${dashboardId}/widgets`);
}
export async function addWidget(dashboardId: string, body: {
  widget_type: WidgetType; title?: string; position: WidgetPosition; config?: Record<string, unknown>;
}): Promise<Widget> {
  return apiFetch<Widget>(`/dashboards/${dashboardId}/widgets`, {
    method: "POST", body: JSON.stringify({ ...body, config: body.config ?? {} }),
  });
}
export async function updateWidget(dashboardId: string, widgetId: string, body: {
  title?: string; position?: WidgetPosition; config?: Record<string, unknown>;
}): Promise<Widget> {
  return apiFetch<Widget>(`/dashboards/${dashboardId}/widgets/${widgetId}`, {
    method: "PATCH", body: JSON.stringify(body),
  });
}
export async function deleteWidget(dashboardId: string, widgetId: string): Promise<void> {
  await apiFetch(`/dashboards/${dashboardId}/widgets/${widgetId}`, { method: "DELETE" });
}

// ── Onboarding (§M2) ──────────────────────────────────────────────────

export type OnboardingStatus = "in_progress" | "completed" | "skipped_all";

export interface OnboardingProgress {
  user_id: string;
  checklist_id: string;
  completed_steps: string[];
  skipped_steps: string[];
  current_step: string | null;
  status: OnboardingStatus;
  started_at: string | null;
  completed_at: string | null;
}

export async function getOnboarding(): Promise<OnboardingProgress> {
  return apiFetch<OnboardingProgress>("/onboarding/checklist");
}

export async function completeOnboardingStep(stepId: string): Promise<OnboardingProgress> {
  return apiFetch<OnboardingProgress>(`/onboarding/checklist/steps/${stepId}/complete`, { method: "PATCH" });
}

export async function skipOnboardingStep(stepId: string): Promise<OnboardingProgress> {
  return apiFetch<OnboardingProgress>(`/onboarding/checklist/steps/${stepId}/skip`, { method: "PATCH" });
}

export async function skipAllOnboarding(): Promise<OnboardingProgress> {
  return apiFetch<OnboardingProgress>("/onboarding/checklist/skip-all", { method: "POST" });
}

export async function seedDemoData(): Promise<{ message: string }> {
  return apiFetch("/onboarding/demo-data", { method: "POST" });
}

// ── Social intelligence ───────────────────────────────────────────────

export interface SocialTopic {
  id: string;
  name: string;
  keywords: string[];
}

export interface SentimentSummary {
  topic_id: string;
  days: number;
  total_mentions: number;
  sentiment: Record<string, number>;
  share_of_voice: Record<string, number>;
  is_crisis: boolean;
  negative_pct: number;
}

export interface Competitor {
  id: string;
  name: string;
  benchmarks: Record<string, unknown> | null;
}

export async function listTopics(): Promise<SocialTopic[]> {
  return apiFetch<SocialTopic[]>("/social/topics");
}

export async function createTopic(body: { name: string; keywords: string[] }): Promise<{ id: string; name: string }> {
  return apiFetch("/social/topics", { method: "POST", body: JSON.stringify(body) });
}

export async function getTopicSummary(topicId: string, days = 7): Promise<SentimentSummary> {
  return apiFetch<SentimentSummary>(`/social/topics/${topicId}/summary?days=${days}`);
}

export async function listCompetitors(): Promise<Competitor[]> {
  return apiFetch<Competitor[]>("/social/competitors");
}

export async function createCompetitor(name: string): Promise<{ id: string; name: string }> {
  // Backend takes `name` as a query parameter.
  return apiFetch(`/social/competitors?name=${encodeURIComponent(name)}`, { method: "POST" });
}

// ── Integrations ──────────────────────────────────────────────────────

export type IntegrationProvider =
  | "google_analytics" | "google_ads" | "meta_ads" | "linkedin_ads"
  | "tiktok_ads" | "twitter" | "youtube" | "crm_generic" | "erp_generic" | "webhook";

export type IntegrationStatus = "active" | "paused" | "error" | "disconnected";

export interface Integration {
  id: string;
  org_id: string;
  provider: IntegrationProvider;
  status: IntegrationStatus;
  config: Record<string, unknown>;
  last_synced_at: string | null;
}

export async function listIntegrations(): Promise<Integration[]> {
  return apiFetch<Integration[]>("/integrations");
}

export async function connectIntegration(body: {
  provider: IntegrationProvider;
  credentials: Record<string, string>;
  config?: Record<string, string>;
}): Promise<Integration> {
  return apiFetch<Integration>("/integrations", {
    method: "POST",
    body: JSON.stringify({ ...body, config: body.config ?? {} }),
  });
}

export async function syncIntegration(id: string): Promise<{ job_id?: string }> {
  return apiFetch(`/integrations/${id}/sync`, { method: "POST" });
}

export async function disconnectIntegration(id: string): Promise<void> {
  await apiFetch(`/integrations/${id}`, { method: "DELETE" });
}

// ── Settings ──────────────────────────────────────────────────────────

export interface OrgSettings {
  theme: string | null;
  language: string | null;
  timezone: string | null;
  notifications_enabled: boolean;
  email_notifications_enabled: boolean;
  branding: { logo_url?: string; primary_color?: string; secondary_color?: string } | null;
}

export async function getSettings(): Promise<OrgSettings> {
  return apiFetch<OrgSettings>("/settings");
}

export async function updateSettings(patch: Partial<OrgSettings>): Promise<OrgSettings> {
  return apiFetch<OrgSettings>("/settings", {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}
