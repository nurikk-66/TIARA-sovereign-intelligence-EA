export type DocumentStatus = "processing" | "ready" | "failed";

export interface DocumentRecord {
  id: string;
  filename: string;
  page_count: number;
  status: DocumentStatus;
  uploaded_by: string;
  created_at: string;
}

export interface Citation {
  index: number;
  document_id: string;
  filename: string;
  page: number;
  snippet: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  latencyMs?: number;
  streaming?: boolean;
}

export interface AuditLogEntry {
  id: string;
  user_email: string;
  question: string;
  document_ids: string[];
  latency_ms: number;
  created_at: string;
}

export interface GpuStats {
  gpu_name: string;
  memory_used_gb: number;
  memory_total_gb: number;
  utilization_pct: number;
  temperature_c: number;
  power_draw_w: number;
  power_limit_w: number;
  throughput_tokens_per_sec: number;
}

export interface AuthTokens {
  access_token: string;
  refresh_token?: string;
}

export interface CurrentUser {
  id: string;
  email: string;
  tenant_id: string;
  tenant_name: string;
  role: "admin" | "member";
}
