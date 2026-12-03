import { Outlet } from "react-router";

export function Layout() {
  return (
    <main>
      <h1>Sample Auth App</h1>
      <Outlet />
    </main>
  );
}
