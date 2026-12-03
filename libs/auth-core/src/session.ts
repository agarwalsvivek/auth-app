import { useSyncExternalStore } from "react";

export interface User {
  username: string;
}

/** Shape returned by /api/login, /api/register and /api/refresh. */
export interface SessionResponse {
  username: string;
  accessToken: string;
}

// The access token lives only in module memory (never localStorage), so XSS
// can't read it from storage. It's restored on page load via the httpOnly
// refresh cookie. Kept outside React state so non-React code (the api helper,
// TanStack Router's beforeLoad guards) can read it synchronously; components
// read the user with useUser().
let accessToken: string | null = null;
let user: User | null = null;
const listeners = new Set<() => void>();

export function getAccessToken(): string | null {
  return accessToken;
}

export function getUser(): User | null {
  return user;
}

export function setSession(session: SessionResponse | null): void {
  accessToken = session?.accessToken ?? null;
  const next = session ? { username: session.username } : null;
  if (next?.username === user?.username) return;
  user = next;
  listeners.forEach((listener) => listener());
}

/** Called whenever the logged-in user changes (login, logout, failed refresh). */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUser(): User | null {
  return useSyncExternalStore(subscribe, getUser);
}
