import { useSearchParams } from "react-router";
import { AuthForm } from "../components/AuthForm";
import { safeRedirect } from "../lib/redirect";

export function LoginPage() {
  const [searchParams] = useSearchParams();
  return <AuthForm mode="login" redirectTo={safeRedirect(searchParams.get("redirect"))} />;
}
