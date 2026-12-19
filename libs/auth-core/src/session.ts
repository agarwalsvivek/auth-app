import { useSyncExternalStore } from "react";

export interface User {
  username: string;
  /** Only for display. To decide what to show, use can(). */
  role: string;
  permissions: string[];
}

/**
 * Whether the user may do something, such as "users:list". The API says what each user
 * may do, so the UI doesn't need to know which roles there are.
 */
export function can(user: User | null, permission: string): boolean {
  return user !== null && user.permissions.includes(permission);
}

/** Shape returned by /api/login, /api/register and /api/refresh. */
export interface SessionResponse extends User {
  accessToken: string;
}

// The access token lives only in module memory (never localStorage), so XSS
// can't read it from storage. It's restored on page load via the httpOnly
// refresh cookie. Kept outside React state so non-React code (the api helper,
// TanStack Router's beforeLoad guards) can read it synchronously; components
// read the user with useUser().
let accessToken: string | null = null;
let user: User | null = null;
// Who another tab has logged in as, if that isn't this tab's user.
let switchedTo: string | null = null;
const listeners = new Set<() => void>();

// All tabs share one refresh cookie, so the last login counts for all of them. This
// channel tells the other tabs who is logged in now (null: nobody).
const channel = new BroadcastChannel("auth");
channel.onmessage = ({ data: username }: MessageEvent<string | null>) => {
  if (username === null) update(null);
  else if (username !== user?.username || switchedTo) switchTo(username);
};

export function getAccessToken(): string | null {
  return accessToken;
}

export function getUser(): User | null {
  return user;
}

/** Who another tab has logged in as. This tab must be reloaded before it can be used. */
export function getSwitchedTo(): string | null {
  return switchedTo;
}

function update(session: SessionResponse | null): void {
  accessToken = session?.accessToken ?? null;
  const next = session && {
    username: session.username,
    role: session.role,
    permissions: session.permissions,
  };
  if (JSON.stringify(next) === JSON.stringify(user) && !switchedTo) return;
  user = next;
  switchedTo = null;
  listeners.forEach((listener) => listener());
}

/** Sets this tab's session. If that changes the user, the other tabs are told. */
export function setSession(session: SessionResponse | null): void {
  const before = user?.username;
  update(session);
  if (user?.username !== before) channel.postMessage(user?.username ?? null);
}

/** Logs out this tab only, for when the API can't be reached. */
export function dropSession(): void {
  update(null);
}

/**
 * Someone else has logged in, in another tab. Keeps showing this tab's user, but
 * without a token, so that it can no longer act as them.
 */
export function switchTo(username: string): void {
  accessToken = null;
  switchedTo = username;
  listeners.forEach((listener) => listener());
}

/** Called whenever the session changes: the user, what they may do, or an account switch. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUser(): User | null {
  return useSyncExternalStore(subscribe, getUser);
}

export function useSwitchedTo(): string | null {
  return useSyncExternalStore(subscribe, getSwitchedTo);
}
