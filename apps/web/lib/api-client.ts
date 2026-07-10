import { clearAccessToken, getAccessToken, setAccessToken } from "./auth";
import type { AuditLogEntry, AuthTokens, DocumentRecord, GpuStats } from "./types";

const API_BASE = "/api/v1";

class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (!(options.body instanceof FormData) && options.body) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (response.status === 401) {
    clearAccessToken();
    if (typeof window !== "undefined") window.location.href = "/login";
    throw new ApiError(401, "Session expired");
  }

  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: response.statusText }));
    throw new ApiError(response.status, body.error ?? "Request failed");
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function login(email: string, password: string): Promise<AuthTokens> {
  const tokens = await apiFetch<AuthTokens>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  setAccessToken(tokens.access_token);
  return tokens;
}

export async function register(
  email: string,
  password: string,
  tenant_name: string
): Promise<AuthTokens> {
  const tokens = await apiFetch<AuthTokens>("/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, tenant_name }),
  });
  setAccessToken(tokens.access_token);
  return tokens;
}

export function listDocuments(): Promise<DocumentRecord[]> {
  return apiFetch<DocumentRecord[]>("/documents");
}

export function getDocumentStatus(
  documentId: string
): Promise<Pick<DocumentRecord, "status" | "page_count">> {
  return apiFetch(`/documents/${documentId}/status`);
}

export async function uploadDocument(
  file: File
): Promise<{ document_id: string; status: string }> {
  const form = new FormData();
  form.append("file", file);
  return apiFetch("/documents/upload", { method: "POST", body: form });
}

export function deleteDocument(documentId: string): Promise<void> {
  return apiFetch(`/documents/${documentId}`, { method: "DELETE" });
}

export function getAuditLog(page = 1): Promise<AuditLogEntry[]> {
  return apiFetch<AuditLogEntry[]>(`/audit-log?page=${page}`);
}

export function getGpuStats(): Promise<GpuStats> {
  return apiFetch<GpuStats>("/system/gpu-stats");
}

export { ApiError, getAccessToken };
