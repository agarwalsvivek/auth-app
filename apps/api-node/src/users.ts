// The user store and password hashing. Nothing here depends on Express.
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { BCRYPT_ROUNDS } from "./config.ts";

// In memory, so it resets on restart. Keyed by username.
const users = new Map<string, { passwordHash: string }>();

// checkPassword compares against this when the username is unknown, so that it
// takes as long as it does for a known one.
const DUMMY_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString("hex"), BCRYPT_ROUNDS);

export const userExists = (username: string) => users.has(username);

// Returns false if the username is already taken.
export async function addUser(username: string, password: string): Promise<boolean> {
  // Check the username only after hashing. With no await between the check and the
  // set, two simultaneous sign-ups can't both see the username as free.
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  if (users.has(username)) return false;
  users.set(username, { passwordHash });
  return true;
}

// Returns false for both an unknown user and a wrong password, after the same
// bcrypt work, to avoid leaking which usernames exist.
export async function checkPassword(username: string, password: string): Promise<boolean> {
  const user = users.get(username);
  const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  return user !== undefined && passwordOk;
}
