import { useSearchParams } from "react-router";
import { AuthForm } from "../components/AuthForm";
import { safeRedirect } from "../lib/redirect";

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  return <AuthForm mode="register" redirectTo={safeRedirect(searchParams.get("redirect"))} />;
}
