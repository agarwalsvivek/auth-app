import { changeLogin, refresh } from "./api";
import { getUser, setSession, type SessionResponse, type User } from "./session";

export interface Credentials {
  username: string;
  password: string;
}

export async function login(credentials: Credentials): Promise<void> {
  setSession(await changeLogin<SessionResponse>("/api/login", credentials));
}

export async function register(credentials: Credentials): Promise<void> {
  setSession(await changeLogin<SessionResponse>("/api/register", credentials));
}

/**
 * If the request fails, the user stays logged in. Only the API can delete the refresh
 * cookie, so clearing just this tab would look like a logout until the next page load.
 */
export async function logout(): Promise<void> {
  try {
    await changeLogin("/api/logout");
  } catch (cause) {
    throw new Error("Couldn't log out. You're still logged in, so please try again.", { cause });
  }
  setSession(null);
}

/** On page load, use the refresh cookie (if any) to restore the session. */
export function restoreSession(): Promise<boolean> {
  return refresh();
}

/** Passed to TanStack Router as context so route guards can check the user. */
export interface AuthContext {
  readonly user: User | null;
}

export const auth: AuthContext = {
  get user() {
    return getUser();
  },
};
