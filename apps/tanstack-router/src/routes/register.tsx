import { createFileRoute, redirect } from "@tanstack/react-router";
import { AuthForm } from "../components/AuthForm";
import { safeRedirect } from "@auth-app/auth-core";

export const Route = createFileRoute("/register")({
  validateSearch: (search): { redirect?: string } => ({ redirect: safeRedirect(search.redirect) }),
  beforeLoad: ({ context, search }) => {
    if (context.auth.user) throw redirect({ href: search.redirect ?? "/" });
  },
  component: RegisterPage,
});

function RegisterPage() {
  const { redirect } = Route.useSearch();
  return <AuthForm mode="register" redirectTo={redirect} />;
}
