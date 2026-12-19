import { api } from "./api";
import type { Role } from "./session";

/** A user as /api/users returns it. `useUser()` has the logged-in one. */
export interface UserRecord {
  id: number;
  username: string;
  role: Role;
  createdAt: string;
}

export const listUsers = () => api<UserRecord[]>("/api/users");

export const setUserRole = (id: number, role: Role) =>
  api<UserRecord>(`/api/users/${id}`, "PATCH", { role });

export const deleteUser = (id: number) => api(`/api/users/${id}`, "DELETE");
