export interface DecodedAccessToken {
  sub: string;
  email: string;
  tenant_id: string;
  role: "admin" | "member";
  exp: number;
}

export function decodeAccessToken(token: string): DecodedAccessToken | null {
  try {
    const payload = token.split(".")[1];
    const json = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(json) as DecodedAccessToken;
  } catch {
    return null;
  }
}
