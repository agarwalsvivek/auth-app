import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { can, UsersTable } from "@auth-app/auth-core";

export const Route = createFileRoute("/users")({
  beforeLoad: ({ context, location }) => {
    if (!context.auth.user) {
      throw redirect({ to: "/login", search: { redirect: location.href } });
    }
    if (!can(context.auth.user, "users:list")) throw redirect({ to: "/" });
  },
  component: UsersPage,
});

function UsersPage() {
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
