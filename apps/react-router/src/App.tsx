import { Route, Routes } from "react-router";
import { RequireAuth, RequireGuest, RequirePermission } from "./components/guards";
import { Layout } from "./pages/Layout";
import { HomePage } from "./pages/HomePage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { UsersPage } from "./pages/UsersPage";
import { NotFound } from "./pages/NotFound";

// Every route of the app, in one place. A guard route renders its child
// routes only when its check passes; otherwise it redirects.
export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route element={<RequireAuth />}>
          <Route path="/" element={<HomePage />} />
          <Route element={<RequirePermission permission="users:list" />}>
            <Route path="/users" element={<UsersPage />} />
          </Route>
        </Route>
        <Route element={<RequireGuest />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
