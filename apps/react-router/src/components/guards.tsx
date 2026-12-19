import { Navigate, Outlet, useLocation, useSearchParams } from "react-router";
import { hasRole, useUser, safeRedirect, type Role } from "@auth-app/auth-core";

/**
 * Logged-in users only. Anyone else goes to /login?redirect=<this page>.
 * useUser() re-renders this component whenever the session changes, so a
 * logout (or a failed refresh) redirects straight away.
 */
export function RequireAuth() {
  const user = useUser();
  const location = useLocation();

  if (!user) {
    const here = location.pathname + location.search + location.hash;
    return <Navigate to={`/login?redirect=${encodeURIComponent(here)}`} replace />;
  }
  return <Outlet />;
}

/**
 * Users with this role or a higher one. Anyone else goes home. Goes inside
 * RequireAuth, which handles logged-out users.
 */
export function RequireRole({ role }: { role: Role }) {
  return hasRole(useUser(), role) ? <Outlet /> : <Navigate to="/" replace />;
}

/**
 * Logged-out users only (the login and register pages). Once logged in,
 * including right after a successful login, go to ?redirect= or home.
 */
export function RequireGuest() {
  const user = useUser();
  const [searchParams] = useSearchParams();

  if (user) {
    const redirectTo = safeRedirect(searchParams.get("redirect")) ?? "/";
    return <Navigate to={redirectTo} replace />;
  }
  return <Outlet />;
}
