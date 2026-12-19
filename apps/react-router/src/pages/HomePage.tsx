import { useState } from "react";
import { Link } from "react-router";
import { hasRole, logout, useUser } from "@auth-app/auth-core";

export function HomePage() {
  const user = useUser();
  const [error, setError] = useState("");

  // RequireAuth only renders this page for a logged-in user, and redirects
  // to /login as soon as they log out.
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
