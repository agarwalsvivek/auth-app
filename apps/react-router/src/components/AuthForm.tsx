import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { login, register } from "@auth-app/auth-core";

interface AuthFormProps {
  mode: "login" | "register";
  redirectTo?: string;
}

export function AuthForm({ mode, redirectTo }: AuthFormProps) {
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const isLogin = mode === "login";
  // Keep ?redirect= when switching between the login and register pages.
  const switchTo =
    (isLogin ? "/register" : "/login") +
    (redirectTo ? `?redirect=${encodeURIComponent(redirectTo)}` : "");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const credentials = {
      username: String(form.get("username") ?? ""),
      password: String(form.get("password") ?? ""),
    };
    setError("");
    setSubmitting(true);
    try {
      // On success the session changes, and RequireGuest (which wraps this
      // page) redirects to `redirectTo` (or home).
      await (isLogin ? login : register)(credentials);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
      setSubmitting(false);
    }
  }

  return (
    <section>
      <h2>{isLogin ? "Log in" : "Register"}</h2>
      <form onSubmit={handleSubmit}>
        <label>
          Username <input name="username" required autoComplete="username" />
        </label>
        <label>
          Password{" "}
          <input
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete={isLogin ? "current-password" : "new-password"}
          />
        </label>
        <div className="row">
          <button type="submit" disabled={submitting}>
            {isLogin ? "Log in" : "Register"}
          </button>
        </div>
      </form>
      <p className="switch">
        {isLogin ? "No account? " : "Already registered? "}
        <Link to={switchTo}>{isLogin ? "Register" : "Log in"}</Link>
      </p>
      <p className="message" role="status">
        {error}
      </p>
    </section>
  );
}
