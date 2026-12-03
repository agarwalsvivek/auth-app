import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { logout } from "../lib/auth";
import { useUser } from "../lib/session";

export const Route = createFileRoute("/")({
  beforeLoad: ({ context, location }) => {
    if (!context.auth.user) {
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }
  },
  component: HomePage,
});

function HomePage() {
  const user = useUser();
  const [error, setError] = useState("");

  // After logout the router redirects to /login; render nothing meanwhile.
  if (!user) return null;

  async function handleLogout() {
    try {
      await logout();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Logout failed");
    }
  }

  return (
    <section>
      <p>
        Welcome, <strong>{user.username}</strong>!
      </p>
      <button type="button" onClick={handleLogout}>
        Log out
      </button>
      <p className="message" role="status">
        {error}
      </p>
    </section>
  );
}
