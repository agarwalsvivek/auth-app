import { Link } from "react-router";
import { UsersTable } from "@auth-app/auth-core";

export function UsersPage() {
  return (
    <section>
      <h2>Users</h2>
      <UsersTable />
      <p className="switch">
        <Link to="/">Back to home</Link>
      </p>
    </section>
  );
}
