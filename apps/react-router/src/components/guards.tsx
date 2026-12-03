import { Navigate, Outlet, useLocation, useSearchParams } from "react-router";
import { useUser } from "../lib/session";
import { safeRedirect } from "../lib/redirect";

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
