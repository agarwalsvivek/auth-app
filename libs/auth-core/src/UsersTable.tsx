import { useEffect, useState } from "react";
import { refresh } from "./api";
import { hasRole, ROLES, useUser, type Role } from "./session";
import { deleteUser, listUsers, setUserRole, type UserRecord } from "./users";

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Request failed");

/**
 * Lists all users. Admins can also change roles and delete users. Hiding those
 * controls from others is only for convenience: the API does the real check.
 */
export function UsersTable() {
  const me = useUser();
  const [users, setUsers] = useState<UserRecord[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isAdmin = hasRole(me, "admin");

  useEffect(() => {
    listUsers().then(setUsers, (err: unknown) => setError(errorMessage(err)));
  }, []);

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

  function handleRole(user: UserRecord, role: Role) {
    const question =
      user.username === me?.username
        ? `Change your own role to ${role}? Only another admin can change it back.`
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
                {isAdmin && <th aria-label="Actions" />}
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
                    {isAdmin ? (
                      <select
                        aria-label={`Role of ${user.username}`}
                        value={user.role}
                        disabled={busy}
                        onChange={(e) => handleRole(user, e.target.value as Role)}
                      >
                        {ROLES.map((role) => (
                          <option key={role}>{role}</option>
                        ))}
                      </select>
                    ) : (
                      user.role
                    )}
                  </td>
                  <td className="joined">{new Date(user.createdAt).toLocaleDateString()}</td>
                  {isAdmin && (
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
