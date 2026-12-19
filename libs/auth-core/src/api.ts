import {
  dropSession,
  getAccessToken,
  getSwitchedTo,
  getUser,
  setSession,
  switchTo,
  type SessionResponse,
} from "./session";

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

async function readBody<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

// Everything that changes the refresh cookie goes through here, one tab at a time,
// because all tabs share the cookie. If two tabs refreshed at once, they would send
// the same single-use token, and the second would be logged out. Browsers only have
// locks on HTTPS and localhost.
const withCookieLock = <T>(change: () => Promise<T>): Promise<T> =>
  navigator.locks ? navigator.locks.request("auth-cookie", change) : change();

/** For logging in and out. Unlike api(), it never refreshes the session. */
export const changeLogin = <T>(path: string, body?: unknown): Promise<T> =>
  withCookieLock(async () => readBody<T>(await request(path, "POST", body)));

// Returns whether this tab's user is still logged in, with a new access token.
async function doRefresh(): Promise<boolean> {
  try {
    const res = await fetch("/api/refresh", { method: "POST" });
    if (res.ok) {
      const session = (await res.json()) as SessionResponse;
      const user = getUser();
      // The cookie belongs to whoever logged in last, in any tab. Never turn into
      // them here: the request that needed this refresh would be sent as them.
      if (user && user.username !== session.username) {
        switchTo(session.username);
        return false;
      }
      setSession(session);
      return true;
    }
    // After a 401, no tab has a valid login. Other errors say nothing about that.
    if (res.status === 401) setSession(null);
    else dropSession();
  } catch {
    dropSession();
  }
  return false;
}

// Callers in this tab share one refresh, so that they don't each get a new token.
let refreshing: Promise<boolean> | null = null;

export function refresh(): Promise<boolean> {
  refreshing ??= withCookieLock(doRefresh).finally(() => {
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
  // The user's role may have been changed since they logged in. Refreshing gets the
  // current one, so the UI stops offering what they can no longer do.
  if (res.status === 403) await refresh();
  if (!res.ok && getSwitchedTo()) throw new Error("Not done. Reload this page first.");
  return readBody<T>(res);
}
