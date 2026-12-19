import { useEffect, useState } from "react";
import { refresh } from "./api";
import { can, useUser } from "./session";
import { deleteUser, listRoles, listUsers, setUserRole, type UserRecord } from "./users";

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Request failed");

/**
 * Lists all users, with controls to change roles and delete users for those who may.
 * Hiding them from others is only for convenience: the API does the real check.
 */
export function UsersTable() {
  const me = useUser();
  const [users, setUsers] = useState<UserRecord[]>();
  const [roles, setRoles] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canChangeRole = can(me, "users:change-role");
  const canDelete = can(me, "users:delete");

  useEffect(() => {
    listUsers().then(setUsers, (err: unknown) => setError(errorMessage(err)));
  }, []);

  useEffect(() => {
    if (canChangeRole) listRoles().then(setRoles, (err: unknown) => setError(errorMessage(err)));
  }, [canChangeRole]);

  // After a logout, the route guard redirects. Render nothing meanwhile.
  if (!me) return null;

  async function change(user: UserRecord, action: () => Promise<unknown>) {
    setError("");
    setBusy(true);
    try {
      await action();
      // Your own account: get your new role, or log out if you deleted yourself.
      // The route guard then redirects if you can't see this page any more.
      if (user.username === me?.username) await refresh();
    } catch (err) {
      setError(errorMessage(err));
    }
    try {
      // After an error too, because it can mean that the list is out of date.
      setUsers(await listUsers());
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  }

  function handleRole(user: UserRecord, role: string) {
    const question =
      user.username === me?.username
        ? `Change your own role to ${role}? You might not be able to change it back.`
        : `Change the role of ${user.username} from ${user.role} to ${role}?`;
    if (window.confirm(question)) void change(user, () => setUserRole(user.id, role));
  }

  function handleDelete(user: UserRecord) {
    const who = user.username === me?.username ? "your own account" : user.username;
    if (window.confirm(`Delete ${who}? This can't be undone.`))
      void change(user, () => deleteUser(user.id));
  }

  return (
    <>
      {users ? (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Username</th>
                <th>Role</th>
                <th className="joined">Joined</th>
                {canDelete && <th aria-label="Actions" />}
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td className="username">
                    {user.username}
                    {user.username === me.username && " (you)"}
                  </td>
                  <td>
                    {canChangeRole ? (
                      <select
                        aria-label={`Role of ${user.username}`}
                        value={user.role}
                        disabled={busy}
                        onChange={(e) => handleRole(user, e.target.value)}
                      >
                        {/* Their own role too, in case it isn't loaded yet or no longer exists. */}
                        {[...new Set([...roles, user.role])].map((role) => (
                          <option key={role}>{role}</option>
                        ))}
                      </select>
                    ) : (
                      user.role
                    )}
                  </td>
                  <td className="joined">{new Date(user.createdAt).toLocaleDateString()}</td>
                  {canDelete && (
                    <td>
                      <button
                        type="button"
                        className="danger"
                        aria-label={`Delete ${user.username}`}
                        disabled={busy}
                        onClick={() => handleDelete(user)}
                      >
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        !error && <p>Loading…</p>
      )}
      <p className="message" role="status">
        {error}
      </p>
    </>
  );
}
