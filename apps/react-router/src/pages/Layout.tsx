import { Outlet } from "react-router";
import { AccountSwitchedNotice } from "@auth-app/auth-core";

export function Layout() {
  return (
    <main>
      <h1>Sample Auth App</h1>
      <AccountSwitchedNotice />
      <Outlet />
    </main>
  );
}
