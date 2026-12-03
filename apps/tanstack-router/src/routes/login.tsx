import { createFileRoute, redirect } from "@tanstack/react-router";
import { AuthForm } from "../components/AuthForm";
import { safeRedirect } from "@auth-app/auth-core";

export const Route = createFileRoute("/login")({
  validateSearch: (search): { redirect?: string } => ({ redirect: safeRedirect(search.redirect) }),
  // Already logged in (including right after a successful login): leave.
  beforeLoad: ({ context, search }) => {
    console.log("inside beforeLoad", context.auth);
    if (context.auth.user) throw redirect({ href: search.redirect ?? "/" });
  },
  component: LoginPage,
});

function LoginPage() {
  const { redirect } = Route.useSearch();
  return <AuthForm mode="login" redirectTo={redirect} />;
}
