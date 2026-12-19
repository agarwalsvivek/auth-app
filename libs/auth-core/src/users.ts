import { api } from "./api";

/** A user as /api/users returns it. `useUser()` has the logged-in one. */
export interface UserRecord {
  id: number;
  username: string;
  role: string;
  createdAt: string;
}

export const listUsers = () => api<UserRecord[]>("/api/users");

/** The roles that a user can be given. */
export const listRoles = () => api<string[]>("/api/roles");

export const setUserRole = (id: number, role: string) =>
  api<UserRecord>(`/api/users/${id}`, "PATCH", { role });

export const deleteUser = (id: number) => api(`/api/users/${id}`, "DELETE");
