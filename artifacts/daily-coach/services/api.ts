const getBaseUrl = () => `https://${process.env.EXPO_PUBLIC_DOMAIN}`;

export interface ApiError {
  code: string;
  message: string;
}

async function request<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, ...rest } = options;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> ?? {}),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${getBaseUrl()}/api${path}`, { ...rest, headers });
  const data = await res.json();

  if (!res.ok) {
    const err = data?.error ?? { code: "UNKNOWN", message: "Request failed" };
    throw Object.assign(new Error(err.message), { code: err.code });
  }
  return data as T;
}

export interface AuthResponse {
  success: boolean;
  accessToken: string;
  refreshToken: string;
  user: import("../context/AuthContext").User;
}

export interface Session {
  id: string;
  userId: string;
  date: string;
  successDefinition: string;
  aiRefinedGoals: Array<{ id: string; text: string; priority: "high" | "medium" | "low"; completed: boolean; completedAt?: string }>;
  customTasks: Array<{ id: string; text: string; completed: boolean }>;
  status: "pending" | "in_progress" | "evaluated";
  morningCompletedAt?: string | null;
  eveningReflection?: string | null;
  evaluation?: { score: number; feedback: string; encouragement: string; improvements: string[] } | null;
  conversationHistory: Array<{ role: "user" | "assistant"; content: string; timestamp: string }>;
  createdAt: string;
  updatedAt: string;
}

export const api = {
  register: (email: string, password: string, name?: string) =>
    request<AuthResponse>("/auth/register", { method: "POST", body: JSON.stringify({ email, password, name }) }),

  login: (email: string, password: string) =>
    request<AuthResponse>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),

  logout: (token: string, refreshToken: string) =>
    request<{ success: boolean }>("/auth/logout", { method: "POST", token, body: JSON.stringify({ refreshToken }) }),

  getMe: (token: string) => request<import("../context/AuthContext").User>("/auth/me", { token }),

  updateSettings: (token: string, updates: Partial<{ morningReminderTime: string; eveningReminderTime: string; notificationsEnabled: boolean; name: string }>) =>
    request<import("../context/AuthContext").User>("/auth/settings", { method: "PATCH", token, body: JSON.stringify(updates) }),

  getToday: (token: string) => request<{ session: Session | null }>("/sessions/today", { token }),

  sendMorning: (token: string, message: string) =>
    request<{ reply: string; session: Session; goalsReady: boolean }>("/sessions/morning", { method: "POST", token, body: JSON.stringify({ message }) }),

  sendEvening: (token: string, message: string) =>
    request<{ reply: string; session: Session; evaluationReady: boolean }>("/sessions/evening", { method: "POST", token, body: JSON.stringify({ message }) }),

  addTask: (token: string, text: string) =>
    request<Session>("/sessions/tasks", { method: "POST", token, body: JSON.stringify({ text }) }),

  toggleTask: (token: string, taskId: string, completed: boolean, taskType: "goal" | "custom") =>
    request<Session>("/sessions/tasks/" + taskId, { method: "PATCH", token, body: JSON.stringify({ completed, taskType }) }),

  getHistory: (token: string, page = 1, limit = 10) =>
    request<{ sessions: Session[]; total: number; page: number; totalPages: number }>(`/sessions/history?page=${page}&limit=${limit}`, { token }),

  getAnalyticsSummary: (token: string) =>
    request<{ streakCurrent: number; streakLongest: number; avgScore: number; completionRate: number; totalSessions: number }>("/analytics/summary", { token }),

  getWeeklyAnalytics: (token: string) =>
    request<{ days: Array<{ date: string; score: number | null; completionRate: number | null; status: string | null }> }>("/analytics/weekly", { token }),
};
