// Changes a user's role: npm run set-role -- <username> <role>
// The first admin has to be made this way. After that, admins can use the API.
import { isRole, ROLES } from "./src/roles.ts";
import { findUser, setRole } from "./src/users.ts";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const [username, role] = process.argv.slice(2);
if (!username || !isRole(role))
  fail(`Usage: npm run set-role -- <username> <${ROLES.join(" | ")}>`);

const user = findUser(username);
if (!user) fail(`There is no user called ${username}. Register it first.`);
if (!setRole(user.id, role))
  fail(`${user.username} is the only admin. Make someone else one first.`);
console.log(`${user.username} is now: ${role}`);
