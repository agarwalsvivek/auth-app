import { api, refresh } from "./api";
import { setSession, type SessionResponse } from "./session";

export interface Credentials {
  username: string;
  password: string;
}

export async function login(credentials: Credentials): Promise<void> {
  setSession(await api<SessionResponse>("/api/login", "POST", credentials));
}

export async function register(credentials: Credentials): Promise<void> {
  setSession(await api<SessionResponse>("/api/register", "POST", credentials));
}

export async function logout(): Promise<void> {
  try {
    await api("/api/logout", "POST");
  } finally {
    setSession(null);
  }
}

/** On page load, use the refresh cookie (if any) to restore the session. */
export function restoreSession(): Promise<boolean> {
  return refresh();
}
