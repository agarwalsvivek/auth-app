// The user store and password hashing. Nothing here depends on Express.
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { BCRYPT_ROUNDS } from "./config.ts";
import { db } from "./db.ts";

// Lowest first: each role can do everything that the ones before it can.
export const ROLES = ["user", "support", "admin"] as const;
export type Role = (typeof ROLES)[number];
export const isRole = (value: unknown): value is Role => ROLES.some((role) => role === value);

export interface User {
  id: number;
  username: string; // as it was registered
  role: Role;
  createdAt: string;
}

// The password hash is left out, so that it can't end up in a response.
const COLUMNS = "id, username, role, strftime('%Y-%m-%dT%H:%M:%SZ', created_at) AS createdAt";
// Makes a change to the last admin do nothing, so there is always someone who can
// manage roles. Being part of the change itself, it also works for parallel requests.
const NOT_LAST_ADMIN = "(role <> 'admin' OR (SELECT count(*) FROM users WHERE role = 'admin') > 1)";

// Usernames match in any case: see data/schema.sql.
const insertUser = db.prepare(
  `INSERT INTO users (username, password_hash) VALUES (?, ?)
   ON CONFLICT (username) DO NOTHING RETURNING ${COLUMNS}`,
);
const selectUsers = db.prepare(`SELECT ${COLUMNS} FROM users ORDER BY username`);
const selectById = db.prepare(`SELECT ${COLUMNS} FROM users WHERE id = ?`);
const selectByUsername = db.prepare(`SELECT ${COLUMNS} FROM users WHERE username = ?`);
const selectHash = db.prepare("SELECT password_hash AS hash FROM users WHERE id = ?");
const updateRole = db.prepare(
  `UPDATE users SET role = :role WHERE id = :id AND (:role = 'admin' OR ${NOT_LAST_ADMIN})`,
);
const deleteById = db.prepare(`DELETE FROM users WHERE id = ? AND ${NOT_LAST_ADMIN}`);

// checkPassword compares against this when the username is unknown, so that it
// takes as long as it does for a known one.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString("hex"), BCRYPT_ROUNDS);

export const listUsers = () => selectUsers.all() as unknown as User[];
export const getUser = (id: number) => selectById.get(id) as User | undefined;
export const findUser = (username: string) => selectByUsername.get(username) as User | undefined;

// New users always get the role "user". Returns undefined if the username is already
// taken. The insert checks and saves in one step, so two simultaneous sign-ups can't
// both take the same username.
export async function addUser(username: string, password: string): Promise<User | undefined> {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  return insertUser.get(username, passwordHash) as User | undefined;
}

// Returns undefined for both an unknown user and a wrong password, after the same
// bcrypt work, to avoid leaking which usernames exist.
export async function checkPassword(username: string, password: string): Promise<User | undefined> {
  const user = findUser(username);
  const row = user && (selectHash.get(user.id) as { hash: string } | undefined);
  const passwordOk = await bcrypt.compare(password, row?.hash ?? DUMMY_HASH);
  return passwordOk ? user : undefined;
}

// These two return false if the user is the last admin, who must stay one.
export const setRole = (id: number, role: Role) => updateRole.run({ id, role }).changes === 1;
export const deleteUser = (id: number) => deleteById.run(id).changes === 1;
