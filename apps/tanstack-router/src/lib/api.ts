import { getAccessToken, setSession, type SessionResponse } from "./session";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

function request(path: string, method: Method, body?: unknown): Promise<Response> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function doRefresh(): Promise<boolean> {
  try {
    const res = await fetch("/api/refresh", { method: "POST" });
    if (!res.ok) {
      setSession(null);
      return false;
    }
    const sess = (await res.json()) as SessionResponse;
    console.log("sess tanstack router...", sess);
    setSession(sess);
    return true;
  } catch {
    setSession(null);
    return false;
  }
}

// Refresh tokens are single-use (rotated on every call). Two concurrent
// refreshes would send the same cookie, and the second would fail and log the
// user out. So every caller shares one in-flight refresh.
let refreshing: Promise<boolean> | null = null;

export function refresh(): Promise<boolean> {
  refreshing ??= doRefresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export async function api<T>(path: string, method: Method = "GET", body?: unknown): Promise<T> {
  const hadToken = getAccessToken() !== null;
  let res = await request(path, method, body);
  // Access token expired? Get a new one once and retry.
  if (res.status === 401 && hadToken && (await refresh())) {
    res = await request(path, method, body);
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}
