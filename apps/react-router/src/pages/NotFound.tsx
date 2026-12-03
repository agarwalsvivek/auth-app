import { Link } from "react-router";

export function NotFound() {
  return (
    <p>
      Page not found. <Link to="/">Go home</Link>
    </p>
  );
}
