import { useState } from "react";
import { logout } from "../lib/auth";
import { useUser } from "../lib/session";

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
      <button type="button" onClick={handleLogout}>
        Log out
      </button>
      <p className="message" role="status">
        {error}
      </p>
    </section>
  );
}
