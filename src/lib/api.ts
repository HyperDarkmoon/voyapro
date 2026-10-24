import type { AuthUser, LoginInput, RegisterInput } from "./auth";
import type { Database } from "./types";

export interface BackendFeatures {
  payments: { provider: "stripe"; enabled: boolean };
  ai: { provider: "gemini"; enabled: boolean };
}

export interface BackendHealth {
  status: "ok";
  database: "connected";
  db: string;
  authenticated: boolean;
  /** Only present for a signed-in caller. */
  collections?: Record<string, number>;
  features?: BackendFeatures;
  time: string;
}

interface SyncResult {
  ok: true;
  counts: Record<string, number>;
  syncedAt: string;
}

interface BootstrapResult {
  database: Database;
  meta: {
    source: string;
    db: string;
    counts: Record<string, number>;
    autoSeed: boolean;
    fetchedAt: string;
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body) headers.set("Content-Type", "application/json");

  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers,
  });

  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;

  if (!response.ok) {
    throw new Error(payload?.error ?? `Le backend a répondu ${response.status}.`);
  }
  if (!payload) {
    throw new Error("Réponse backend vide.");
  }
  return payload;
}

export function fetchBackendHealth(): Promise<BackendHealth> {
  return request<BackendHealth>("/api/health");
}

export async function pullDatabase(): Promise<Database> {
  const result = await request<BootstrapResult>("/api/bootstrap");
  return result.database;
}

export function pushDatabase(database: Database): Promise<SyncResult> {
  return request<SyncResult>("/api/sync", {
    method: "PUT",
    body: JSON.stringify({ database }),
  });
}

export interface CopilotAnswer {
  text: string;
  bullets: string[];
  chips: string[];
}

interface CopilotResponse {
  source: "gemini";
  model: string;
  answer: CopilotAnswer;
}

/** Server-side copilot. Throws when Gemini is unavailable; callers fall back locally. */
export async function askCopilot(question: string): Promise<CopilotAnswer> {
  const result = await request<CopilotResponse>("/api/ai/ask", {
    method: "POST",
    body: JSON.stringify({ question }),
    signal: AbortSignal.timeout(15_000),
  });
  return result.answer;
}

export async function registerAccount(input: RegisterInput): Promise<AuthUser> {
  const result = await request<{ user: AuthUser }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return result.user;
}

export async function loginAccount(input: LoginInput): Promise<AuthUser> {
  const result = await request<{ user: AuthUser }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return result.user;
}

export async function logoutAccount(): Promise<void> {
  await request<{ ok: true }>("/api/auth/logout", { method: "POST" });
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const result = await request<{ user: AuthUser | null }>("/api/auth/me");
  return result.user;
}
