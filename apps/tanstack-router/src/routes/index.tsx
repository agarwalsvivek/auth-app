import { useState } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { hasRole, logout, useUser } from "@auth-app/auth-core";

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
      {hasRole(user, "support") && (
        <p>
          <Link to="/users">Users</Link>
        </p>
      )}
      <button type="button" onClick={handleLogout}>
        Log out
      </button>
      <p className="message" role="status">
        {error}
      </p>
    </section>
  );
}
