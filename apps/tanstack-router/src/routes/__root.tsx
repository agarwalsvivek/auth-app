import { lazy, Suspense } from "react";
import { createRootRouteWithContext, Link, Outlet } from "@tanstack/react-router";
import { AccountSwitchedNotice, type AuthContext } from "@auth-app/auth-core";

interface RouterContext {
  auth: AuthContext;
}

// Router devtools only in development; excluded from the production bundle.
const RouterDevtools = import.meta.env.DEV
  ? lazy(() =>
      import("@tanstack/react-router-devtools").then((m) => ({
        default: m.TanStackRouterDevtools,
      })),
    )
  : () => null;

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  notFoundComponent: NotFound,
});

function RootLayout() {
  return (
    <>
      <main>
        <h1>Sample Auth App</h1>
        <AccountSwitchedNotice />
        <Outlet />
      </main>
      <Suspense>
        <RouterDevtools />
      </Suspense>
    </>
  );
}

function NotFound() {
  return (
    <p>
      Page not found. <Link to="/">Go home</Link>
    </p>
  );
}
