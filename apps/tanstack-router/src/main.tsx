import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { auth, restoreSession } from "./lib/auth";
import { subscribe } from "./lib/session";
import "./index.css";

const router = createRouter({
  routeTree,
  context: { auth },
  defaultPreload: "intent",
  scrollRestoration: true,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// Restore the session once, outside React, before the first render. Doing it
// in an effect would run twice under StrictMode, and the second call would
// reuse the already-rotated refresh token and log the user out.
void restoreSession().finally(() => {
  // Whenever the user changes (login, logout, failed refresh), re-run the
  // route guards so the router redirects to the right page.
  subscribe(() => {
    void router.invalidate();
  });

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
});
