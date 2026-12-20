# Learning notes: AuthN, AuthZ and web security in this app

These notes explain how [`api-java`](apps/api-java/) and [`tanstack-router`](apps/tanstack-router/) log users in, decide what each user may do, and block common attacks. They focus on **why** each piece is there. For a short reference, see [AUTH.md](AUTH.md).

The behaviour described here was tested on 19 December 2026 (commit `5a1de51`, plus that day's fixes to logout, redirects and sign-up) against a separate copy of the API and a real browser.

1. [The big picture](#1-the-big-picture)
2. [Authentication: who are you?](#2-authentication-who-are-you)
3. [Authorization: what may you do?](#3-authorization-what-may-you-do)
4. [Security checks](#4-security-checks)
5. [What is still missing](#5-what-is-still-missing)
6. [Try it yourself](#6-try-it-yourself)
7. [Test yourself](#7-test-yourself)
8. [Checklist for your next web app](#8-checklist-for-your-next-web-app)

## 1. The big picture

|                        | Authentication (AuthN)                      | Authorization (AuthZ)                             |
| ---------------------- | ------------------------------------------- | ------------------------------------------------- |
| **Question**           | Who are you?                                | Are you allowed to do this?                       |
| **Answered with**      | Password at login, then an access token     | The permissions of the user's role                |
| **When it fails**      | `401` (named "Unauthorized", confusingly)   | `403` Forbidden                                   |
| **Checked on the API** | `TokenService`, called by `AuthInterceptor` | `Roles`, called by `AuthInterceptor`              |
| **Used in the UI**     | Is there a user? If not, go to `/login`     | `can(user, "users:list")` shows or hides features |

AuthN always comes first: you can't decide what someone may do until you know who they are.

This is what happens to every request for an endpoint marked `@RequireAuth`:

```mermaid
flowchart TD
    R[Request] --> H{"Authorization: Bearer header?"}
    H -- no --> E1["401 Not logged in"]
    H -- yes --> J{"JWT signature and expiry OK?"}
    J -- no --> E2["401 Invalid or expired token"]
    J -- yes --> U{"User still in the database?"}
    U -- no --> E2
    U -- yes --> P{"Role has the permission?"}
    P -- no --> E3["403 Not allowed"]
    P -- yes --> C[Controller method runs]
```

**The one rule to remember:** the API enforces security, and the UI only reflects it. Anyone can skip the UI and call the API with curl.

### Reading order

Read the code in this order. Each file is short.

| #   | File                                                                                                                                                                                 | What to look for                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| 1   | [RequireAuth](apps/api-java/src/main/java/com/authapp/api/RequireAuth.java) and [AuthInterceptor](apps/api-java/src/main/java/com/authapp/api/AuthInterceptor.java)                  | The flowchart above, in about 20 lines                                     |
| 2   | [TokenService](apps/api-java/src/main/java/com/authapp/api/TokenService.java)                                                                                                        | Creating and verifying access tokens                                       |
| 3   | [AuthController](apps/api-java/src/main/java/com/authapp/api/AuthController.java)                                                                                                    | Register, login, refresh, logout, and the cookie                           |
| 4   | [RefreshTokenService](apps/api-java/src/main/java/com/authapp/api/RefreshTokenService.java)                                                                                          | Single-use refresh tokens                                                  |
| 5   | [Roles](apps/api-java/src/main/java/com/authapp/api/Roles.java), [roles.json](data/roles.json) and [UserController](apps/api-java/src/main/java/com/authapp/api/UserController.java) | Permissions in use                                                         |
| 6   | [session.ts](libs/auth-core/src/session.ts) and [api.ts](libs/auth-core/src/api.ts)                                                                                                  | Where the browser keeps the token, and how it recovers from a `401`        |
| 7   | [main.tsx](apps/tanstack-router/src/main.tsx), [users.tsx](apps/tanstack-router/src/routes/users.tsx) and [login.tsx](apps/tanstack-router/src/routes/login.tsx)                     | Restoring the session before the first render, and the `beforeLoad` guards |

`tanstack-router` contains only routes and forms. Its session and API code comes from the shared library [`auth-core`](libs/auth-core/).

### How this compares to Spring Security

The API doesn't use the full Spring Security framework. It uses two of its libraries, one for bcrypt and one for JWTs, and does the request check itself in a Spring MVC interceptor. That is good for learning, because you can see every step. Most Java jobs use the framework, so here is how the parts match up:

| In this app                                  | In Spring Security                                          |
| -------------------------------------------- | ----------------------------------------------------------- |
| `AuthInterceptor` reads and checks the token | `oauth2ResourceServer().jwt()`, which adds a filter         |
| `@RequireAuth(permission = "users:list")`    | `@PreAuthorize("hasAuthority('users:list')")`               |
| `@RequestAttribute UserStore.User user`      | `@AuthenticationPrincipal`, or the `SecurityContext`        |
| `Roles` turns a role into permissions        | A `JwtAuthenticationConverter` that returns authorities     |
| Endpoints without `@RequireAuth` are public  | `anyRequest().authenticated()` makes them protected instead |
| `RateLimiter`                                | Not included: use a library or an API gateway               |

## 2. Authentication: who are you?

### Storing passwords

The database never holds a password, only a **bcrypt hash** of it ([AuthController](apps/api-java/src/main/java/com/authapp/api/AuthController.java)):

```java
private final BCryptPasswordEncoder passwordEncoder = new BCryptPasswordEncoder(10);
```

- **A hash is one-way.** To check a login, the API hashes what the user typed and compares the results.
- **bcrypt is slow on purpose.** One check took about 85 ms here. A user doesn't notice, but someone with a stolen database can only try a few guesses at a time. The `10` is the cost, and each step up doubles the work.
- **Each hash has its own random salt.** Two users with the same password get different hashes, so attackers can't use precomputed lists.
- **bcrypt only uses the first 72 bytes.** Registration rejects longer passwords, instead of silently ignoring the rest.

`UserStore.User` has no password hash field. The hash has its own method, `findPasswordHash()`, so it can't end up in a JSON response by accident.

### Login that gives nothing away

A login form can reveal which usernames exist, in two ways: through the error message, and through the response time. The API closes both:

```java
Optional<UserStore.User> user = users.find(readString(body, "username"));
String hash = user.flatMap(found -> users.findPasswordHash(found.id())).orElse(dummyHash);
boolean passwordOk = passwordEncoder.matches(password, hash);
if (user.isEmpty() || !passwordOk) {
	return error(HttpStatus.UNAUTHORIZED, "Invalid username or password");
}
```

For an unknown user, it still runs bcrypt against a dummy hash. In testing, known and unknown usernames both took 80 to 100 ms. If the code returned early instead, unknown users would be answered in a few milliseconds.

Registration still reveals taken names with `409`. Avoiding that needs email verification, where the form always says "check your inbox".

### Why there are two tokens

HTTP has no memory, so each request must prove who sent it. A single token forces a bad choice: if it lives long, a stolen one is useful for a long time, and if it expires quickly, the user keeps having to log in. Two tokens avoid that:

|                    | Access token                        | Refresh token                         |
| ------------------ | ----------------------------------- | ------------------------------------- |
| **Job**            | Proves who you are on each API call | Gets a new access token               |
| **Lifetime**       | 15 minutes                          | 7 days, single use                    |
| **Format**         | JWT, signed with HS256              | 32 random bytes, with no meaning      |
| **In the browser** | A JavaScript variable               | An `httpOnly` cookie                  |
| **On the server**  | Not stored                          | SHA-256 hash, in memory               |
| **If stolen**      | Useful for minutes                  | Useful until used, revoked or expired |

### The access token (JWT)

A JWT has three parts separated by dots: `header.payload.signature`. Decoded, ours looks like this:

```text
header   {"kid":"TQME…","alg":"HS256"}
payload  {"sub":"1","iat":1797727281,"exp":1797728181}
```

- **Signed is not encrypted.** Anyone can read the payload, so never put secrets in it. The signature only proves that nobody changed it.
- **`sub` is the user's id, not their name.** Ids are never reused (`AUTOINCREMENT`), so an old token can't work for a new account that takes a deleted user's name.
- **The role is deliberately left out.** [Section 3](#the-check-on-the-api) explains why.

The decoder accepts exactly one algorithm ([TokenService](apps/api-java/src/main/java/com/authapp/api/TokenService.java)):

```java
this.decoder = NimbusJwtDecoder.withSecretKey(secretKey).macAlgorithm(MacAlgorithm.HS256).build();
```

This matters because the token's own header says which algorithm it uses, and an attacker writes that header. A careless server that trusts it can be told `"alg":"none"`, meaning "no signature needed". In testing, `none`, HS512 and a changed signature all got `401`.

The decoder also allows 60 seconds of clock difference, so a token really works for up to 16 minutes.

### The refresh token

It is a random value that only means something to the server ([RefreshTokenService](apps/api-java/src/main/java/com/authapp/api/RefreshTokenService.java)):

```java
Optional<Long> consume(String token) {
	return Optional.ofNullable(entries.remove(hash(token)))
		.filter(entry -> entry.expiresAt().isAfter(Instant.now()))
		.map(Entry::userId);
}
```

- **Each token works once.** `remove()` finds and deletes it in one step, so two parallel requests can't both use it. Every refresh returns a new token, which is called _rotation_.
- **Only its hash is stored.** Someone who reads the server's memory or storage can't use what they find.
- **Why SHA-256 here, but bcrypt for passwords?** Passwords are guessable, so hashing must be slow. Nobody can guess 32 random bytes, so a fast hash is enough.
- **It comes from `SecureRandom`.** The output of plain `Random` can be predicted.

### The cookie settings

`refreshCookie()` in `AuthController` sets five attributes. Each one blocks something different:

| Attribute           | Effect                                        | Protects against                                                      |
| ------------------- | --------------------------------------------- | --------------------------------------------------------------------- |
| `HttpOnly`          | JavaScript can't read the cookie              | A malicious script copying the 7-day token                            |
| `SameSite=Strict`   | Not sent with requests that other sites start | CSRF ([section 4](#csrf-cross-site-request-forgery))                  |
| `Secure`            | Only sent over HTTPS                          | Someone on the network reading it. On only when `NODE_ENV=production` |
| `Path=/api`         | Only sent to API paths                        | Sending it where it isn't needed                                      |
| `Max-Age` of 7 days | The browser deletes it when the token expires | Old cookies lying around                                              |

### In the browser: keeping the session

[session.ts](libs/auth-core/src/session.ts) keeps the access token in a plain variable, never in `localStorage`. The cost is that a page reload loses it, so [main.tsx](apps/tanstack-router/src/main.tsx) gets a new one before anything is shown:

```tsx
void restoreSession().finally(() => {
  subscribe(() => {
    void router.invalidate();
  });
  createRoot(document.getElementById("root")!).render(/* … */);
});
```

Two details here are easy to get wrong:

- **Restore first, render second.** If the app rendered first, the route guards would see no user, and every reload would send you to the login page.
- **Do it outside React.** In development, StrictMode runs effects twice. The second run could reuse a single-use refresh token and log the user out.

### In the browser: recovering from a 401

All API calls go through `api()` in [api.ts](libs/auth-core/src/api.ts), so pages never handle expired tokens themselves:

```mermaid
flowchart TD
    A["api(path)"] --> B[Send with Bearer token]
    B --> C{Status?}
    C -- "401, and we had a token" --> D["POST /api/refresh"]
    D -- OK --> E[Retry once with the new token]
    D -- failed --> F[Session cleared, guard redirects to /login]
    C -- 403 --> G[Refresh, to get the current permissions]
    G --> H["Show the error, no retry"]
    C -- other --> I[Return the data or the error]
```

- **It retries only once.** Otherwise a token that keeps failing would cause an endless loop.
- **Parallel calls share one refresh.** If five requests get `401` together, five refreshes would compete for one single-use token. The `refreshing` variable makes them all wait for the same one.
- **Tabs share the cookie too.** The same race exists between tabs, so refreshes take turns through a browser lock (`navigator.locks`).
- **A tab never silently becomes another user.** If someone else logged in from another tab, this tab stops working and asks to be reloaded.

### Logout

Logout deletes the refresh token on the server, clears the cookie, and clears the session in every tab. Clearing only the browser side would leave a stolen refresh token working.

**If the API can't be reached, logout fails, and says so.** Only the API can delete an `httpOnly` cookie. An earlier version showed the login page anyway, but the cookie was still there, so reloading the page logged the user back in. On a shared computer, the next person would have got the account. A security action that fails must never look like it worked.

The **access token** isn't cancelled. In testing, one copied before logout still worked afterwards, until it expired. That is the usual price of tokens the server doesn't store, and the reason they are short-lived.

## 3. Authorization: what may you do?

### The model

Access control here is role-based (RBAC), with one extra step that keeps it flexible:

```text
user  ──has one──▶  role  ──has many──▶  permissions
ann                 support              users:list
```

[roles.json](data/roles.json) holds the whole policy:

```json
{
  "user": [],
  "support": ["users:list"],
  "admin": ["users:list", "users:change-role", "users:delete"]
}
```

**Code checks permissions, never roles.** With `if (role == "admin")` spread through the code, adding a "support" role means finding and editing every one of those checks. Here you edit one file and restart.

### The check on the API

An endpoint declares what it needs, and [AuthInterceptor](apps/api-java/src/main/java/com/authapp/api/AuthInterceptor.java) enforces it before the method runs:

```java
@DeleteMapping("/users/{id}")
@RequireAuth(permission = "users:delete")
Map<String, Boolean> delete(@PathVariable long id) { … }
```

```java
UserStore.User user = tokenService.verifyAccessToken(authorization.substring(BEARER.length()))
	.flatMap(users::find)
	.orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid or expired token"));
String permission = required.permission();
if (!permission.isEmpty() && !roles.permissionsOf(user.role()).contains(permission)) {
	throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed");
}
```

**The user is loaded from the database on every request.** Many tutorials put the role inside the JWT and skip this. Then someone who has just been demoted stays an admin until the token expires. Here, a role change or a deleted account takes effect on the next request. The cost is one quick database query each time.

**Unknown means no.** A role that isn't in `roles.json` gets an empty list, so it can do nothing. Failing this way round is called _deny by default_.

**The check runs before the body is read.** Someone without access gets `401` or `403`, and never learns whether their input was valid.

### The check in the UI

Each protected route has a `beforeLoad` guard, such as this one in [users.tsx](apps/tanstack-router/src/routes/users.tsx):

```tsx
beforeLoad: ({ context, location }) => {
  if (!context.auth.user) {
    throw redirect({ to: "/login", search: { redirect: location.href } });
  }
  if (!can(context.auth.user, "users:list")) throw redirect({ to: "/" });
},
```

- **The first check is AuthN, the second is AuthZ**, in the same order as on the API. A logged-out visitor goes to the login page and comes back afterwards. A logged-in user without the permission goes home, because logging in again wouldn't help.
- **`context.auth.user` is always current.** `auth` has a getter that reads the session each time, so the guards never see an old user.
- **The login form never navigates.** It only changes the session. `main.tsx` then calls `router.invalidate()`, the guards run again, and the one on `/login` sends the user on. Logout and expired sessions work the same way.
- **Guards must not have side effects.** With `defaultPreload: "intent"`, hovering over a link can already run its guard.

Within a page, `can()` hides single controls, such as the Delete button in [UsersTable.tsx](libs/auth-core/src/UsersTable.tsx).

None of this is protection. Anyone can download the JavaScript for `/users`, or change `permissions` in the debugger and see the buttons. The API would still answer `403`.

**What happens if a role changes while the user is logged in?** In testing, an admin was demoted while the Users page was open, and then clicked Delete. The API answered `403`, `api()` fetched the new permissions, and the guard sent them to the home page, where the Users link was gone.

### Rules that must always hold

Some rules are about the whole system, not one user:

- **Nobody can choose their own role.** Registration reads only `username` and `password`. In testing, sending `"role": "admin"` still created a plain `user`. Copying every field from a request into an object, and so accepting such extras, is called _mass assignment_.
- **There is always an admin.** The check is part of the SQL statement itself ([UserStore](apps/api-java/src/main/java/com/authapp/api/UserStore.java)):

```sql
DELETE FROM users WHERE id = ? AND (role <> 'admin' OR (SELECT count(*) FROM users WHERE role = 'admin') > 1)
```

Counting first and deleting in a second step would leave a gap: two admins could remove each other at the same moment, and both counts would say "2, fine". Creating an account uses the same idea, with `ON CONFLICT DO NOTHING`.

### The check this app doesn't need yet

Every check here asks "may this user do this kind of thing?". Apps where users own data need a second question: "**is this particular item theirs?**"

Suppose you add `GET /api/orders/{id}` with just `@RequireAuth`. Ann could then change the id in the URL and read Bob's orders. This bug is called IDOR or broken object-level authorization, and it is one of the most common serious web flaws. The fix is to make ownership part of the query: `WHERE id = ? AND user_id = ?`. Return `404` when nothing matches, so that you don't confirm the order exists.

## 4. Security checks

### XSS (cross-site scripting)

**The attack:** someone gets their own JavaScript to run in your page, for example by registering with a `<script>` tag as their username.

**What the app does:** React escapes all text it renders, and the code never uses `dangerouslySetInnerHTML`. If a script did get in, it couldn't read the refresh cookie (`HttpOnly`), and would find nothing in `localStorage`.

**What that doesn't cover:** `HttpOnly` stops a script from _copying_ the refresh token, not from _using_ it. In testing, a script on the page could call `/api/refresh` and get a fresh access token. So the first defence is to keep scripts out, and a Content Security Policy would be a strong second one. The app doesn't have one yet.

### CSRF (cross-site request forgery)

**The attack:** you are logged in here and visit a malicious site. Its page sends a request to our API, and your browser attaches your cookies to it.

**What the app does:**

1. Protected endpoints ignore cookies and need the `Authorization` header. Browsers never add that by themselves.
2. The refresh cookie is `SameSite=Strict`, so requests from other sites don't carry it.
3. Login and registration only accept `application/json`, and return `415` for anything else. An HTML form can't send that type, and a script on another site needs permission from our API first, which it never gives.

### CORS (cross-origin resource sharing)

Browsers stop one site's scripts from reading another site's responses. CORS headers **loosen** that rule; they don't add protection. This API has no CORS settings, which is the strictest choice. In testing, a call from another site was blocked.

It works because the UI and API share one origin. In development, Vite passes `/api` on to port 3000 ([vite.config.ts](apps/tanstack-router/vite.config.ts)). If you ever host them apart, allow your exact UI address, and never every origin together with credentials.

### Open redirects

**The attack:** a link such as `/login?redirect=https://evil.example`. The victim sees your real login page, logs in, and lands on a fake copy that asks for the password "again".

**What the app does:** `safeRedirect()` in [redirect.ts](libs/auth-core/src/redirect.ts) only accepts paths inside the app. It rejects `//evil.example` and `/\evil.example`, which look like paths but lead to another site. Both login and registration check this in `validateSearch`, before the page sees the value.

```ts
if (typeof value !== "string" || !value.startsWith("/")) return undefined;
const { origin } = window.location;
if (!URL.canParse(value, origin) || new URL(value, origin).origin !== origin) return undefined;
return value;
```

**Why it parses the URL:** an earlier version only looked at the first characters, and missed a trick. Browsers ignore tabs and line breaks in URLs, so `/%09/evil.example` also means `//evil.example`. Both routers have their own check and blocked it, so nobody reached the other site, but the user got an error page after logging in. Two lessons: don't check URLs as text, let the browser parse them and compare the result. And two layers are better than one.

### Injection

`UserStore` sends values separately from the SQL, as `?` or `:role`. A username like `ann' --` is therefore only a strange username, never part of the command. The last-admin rule is joined into the SQL as text, which is safe only because it is a constant in the code.

### Password guessing and abuse

[RateLimiter](apps/api-java/src/main/java/com/authapp/api/RateLimiter.java) allows 10 failed logins per 15 minutes and 10 sign-ups per hour, for each IP address. After that it returns `429`, with a `Retry-After` header.

- **It runs before the controller**, so blocked requests don't cost 85 ms of bcrypt each.
- **It counts the attempt first**, then takes it back if the login succeeds. A burst of parallel guesses can't slip through before the counter moves.
- **A successful login doesn't reset the count.** If it did, an attacker could log in to their own account after every nine guesses.
- **Once blocked, even the right password gets `429`.** Otherwise guessing would still work.

Size is limited too. Usernames can have 50 characters, and the API stops reading a JSON body at about 100 KB and returns `413`. Before that, it accepted and saved a 5 MB username, so a few requests could have filled the memory or the disk.

### All checks at a glance

| Area          | Check                                                              | Where                                                                                   |
| ------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| **Passwords** | bcrypt with cost 10, and at most 72 bytes                          | `AuthController`                                                                        |
|               | Same error and same time for unknown users                         | `AuthController.login`                                                                  |
| **Tokens**    | Only HS256 is accepted, and the secret needs 32 characters         | `TokenService`                                                                          |
|               | Access token lasts 15 minutes, and is kept only in memory          | `TokenService`, `session.ts`                                                            |
|               | Refresh token is single use, and stored as a hash                  | `RefreshTokenService`                                                                   |
|               | A new login cancels the browser's old refresh token                | `AuthController`                                                                        |
| **Cookie**    | `HttpOnly`, `SameSite=Strict`, `Path=/api`, `Secure` (production)  | `AuthController.refreshCookie`                                                          |
| **Access**    | Permission checked on every call, with the role from the database  | `AuthInterceptor`                                                                       |
|               | Unknown roles can do nothing                                       | `Roles.permissionsOf`                                                                   |
|               | The last admin can't be removed                                    | `UserStore`                                                                             |
| **Input**     | SQL parameters                                                     | `UserStore`                                                                             |
|               | Username and password must be JSON strings                         | `AuthController.readString`                                                             |
|               | A new role must exist in `roles.json`                              | `UserController.changeRole`                                                             |
|               | Usernames up to 50 characters, JSON up to 100 KB                   | `AuthController`, [application.yaml](apps/api-java/src/main/resources/application.yaml) |
|               | `Bob` and `bob` are the same user                                  | [schema.sql](data/schema.sql)                                                           |
| **Browser**   | Output escaping (XSS)                                              | React                                                                                   |
|               | Redirect target must be inside the app                             | `safeRedirect`                                                                          |
| **Abuse**     | Rate limits on login and registration                              | `RateLimiter`                                                                           |
| **Errors**    | Short JSON messages, with no internals                             | `ErrorHandler`                                                                          |
| **Secrets**   | `.env`, certificates and the database are not in git               | [.gitignore](.gitignore)                                                                |
|               | Random signing key if `JWT_SECRET` is missing, not a known default | `TokenService`                                                                          |

The API's error responses include a Java stack trace under `npm run dev:java`, for errors that `ErrorHandler` doesn't handle. That comes from Spring Boot DevTools. The packaged jar leaves DevTools out, and its responses had no stack trace.

Some of this has automated tests in [src/test](apps/api-java/src/test/java/com/authapp/api/): what each role may do, deleted users, replaced logins, the last admin, username case and size limits. The token checks, cookie attributes, rate limits and front end have none.

## 5. What is still missing

This is a learning project, and these gaps matter before real use. The first group is the most urgent.

| Gap                                                                                    | Why it matters                                                                           | Fix                                                                                              |
| -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Fix first**                                                                          |                                                                                          |                                                                                                  |
| New endpoints are public unless you add `@RequireAuth`                                 | One forgotten line exposes data, and nothing warns you                                   | Reject methods without an annotation, and mark public ones with something like `@Public`         |
| Passwords can have 5 characters                                                        | NIST asks for at least 15 when a password is the only factor, or 8 with a second factor  | Raise the minimum, and reject passwords known from leaks                                         |
| No security headers                                                                    | No second defence against XSS, and browsers may still try plain HTTP                     | Add `Content-Security-Policy`, `Strict-Transport-Security` and `X-Content-Type-Options: nosniff` |
| `Secure` is off unless `NODE_ENV=production`, with no warning                          | Forgetting one setting sends the 7-day token over plain HTTP                             | Turn it on by default, and off only for local HTTP                                               |
| **Before growing**                                                                     |                                                                                          |                                                                                                  |
| Refresh tokens and rate limits live in memory, and expired tokens are never cleaned up | A restart logs everyone out, a second server wouldn't know them, and memory slowly fills | Store them in a database or Redis, with an expiry                                                |
| Reusing an old refresh token is rejected, but the newer one keeps working              | Reuse can mean that the token was stolen, and the thief may hold the newer one           | Link tokens from one login, and cancel them all on reuse                                         |
| Security events aren't logged                                                          | You can't see an attack, or who changed a role                                           | Log failed logins, `403`s, role changes and deletions, but never passwords or tokens             |
| Login limits count only per IP address                                                 | An attacker with many addresses gets around them, and people in one office share a limit | Also limit per account                                                                           |
| Behind a proxy, every client has the proxy's address                                   | All users share one rate limit                                                           | Set `server.forward-headers-strategy`, and trust only your own proxy                             |
| API docs are public unless `API_DOCS=false`                                            | Gives outsiders a map of the API                                                         | Turn them off by default in production                                                           |
| **Smaller**                                                                            |                                                                                          |                                                                                                  |
| Another site can log a user out by submitting a form to `/api/logout`                  | Annoying, but no data is exposed                                                         | Check the `Origin` header on requests that change something                                      |
| `"ann"` and `"ann "` (with a space) are different users                                | Helps someone pose as another user                                                       | Trim names, or allow only certain characters                                                     |
| No password reset, email verification, multi-factor login or "log out everywhere"      | Users expect them, and a second factor stops most password attacks                       | Add them, or use an identity provider                                                            |

**Should you write your own auth at work?** Usually not. Use Spring Security with an identity provider such as Keycloak, Auth0 or Entra ID. Building it once, as here, is how you learn to configure and review those well.

## 6. Try it yourself

Start the API with `npm run dev:java`, then paste this into a terminal in the project folder. If you have no certificates in `certs/`, use `http://` instead.

```bash
API=https://localhost:3000
JAR=$(mktemp)   # curl's cookie file, separate from your browser
call() { curl -sk -w ' [%{http_code}]\n' -b "$JAR" -c "$JAR" -H 'Content-Type: application/json' "$@"; }
```

Try to predict each result before you look at the comment.

**1. Register, try to become an admin, and read the token**

```bash
TOKEN=$(call "$API/api/register" -d '{"username":"learner","password":"secret","role":"admin"}' |
  sed 's/.*"accessToken":"\([^"]*\)".*/\1/')
echo "$TOKEN" | cut -d. -f2 | tr '_-' '/+' | base64 -d 2>/dev/null; echo   # sub, iat, exp. No role
cat "$JAR"                                                                # the HttpOnly cookie
```

**2. See what proves who you are**

```bash
call "$API/api/me"                                            # 401: the cookie alone isn't enough
call "$API/api/me" -H "Authorization: Bearer $TOKEN"          # 200, with role "user"
call "$API/api/me" -H "Authorization: Bearer ${TOKEN%????}AAAA"  # 401: the signature is wrong
```

**3. Change the role, and keep the same token**

```bash
call "$API/api/users" -H "Authorization: Bearer $TOKEN"                # 403
npm run -s set-role -- learner support
call "$API/api/users" -H "Authorization: Bearer $TOKEN"                # 200, without logging in again
call -X DELETE "$API/api/users/1" -H "Authorization: Bearer $TOKEN"    # 403: support can't delete
```

**4. Use a refresh token twice**

```bash
cp "$JAR" "$JAR.old"
call -X POST "$API/api/refresh"                                        # 200, and a new cookie
curl -sk -w ' [%{http_code}]\n' -X POST -b "$JAR.old" "$API/api/refresh"  # 401: already used
```

**5. Log out**

```bash
call -X POST "$API/api/logout"                                # 200
call -X POST "$API/api/refresh"                               # 401
call "$API/api/me" -H "Authorization: Bearer $TOKEN"          # still 200! See "Logout" in section 2
```

**6. Guess passwords.** This blocks logins from your computer for 15 minutes, and possibly in the browser too. Restart the API to reset it.

```bash
for i in $(seq 11); do call "$API/api/login" -d '{"username":"learner","password":"wrong"}'; done
call "$API/api/login" -d '{"username":"learner","password":"secret"}'   # 429, even though it's right
```

An admin can delete `learner` on the Users page afterwards.

**In the browser:** open the developer tools and log in at <https://localhost:5173>.

- Under **Application**, find the `refresh_token` cookie and its flags. Check that Local Storage is empty.
- In the **Console**, run `document.cookie`. The refresh token isn't there.
- In the **Network** tab, reload the page and find the call to `/api/refresh`.

**Then change the code,** from easiest to hardest:

1. Add a role `auditor` that can list and delete users, but not change roles. You shouldn't need to change any code.
2. Add `GET /api/reports`, protected by a new permission `reports:read`, and a page for it with a guard.
3. Trim usernames, so that `"ann "` can't be registered next to `"ann"`. Add a test for it.
4. Add a test that a token with a changed signature gets `401`.
5. Make endpoints protected by default. Remember that login, registration, refresh, logout and the API docs must stay public.

## 7. Test yourself

<details>
<summary>1. A demoted admin still has a valid access token. What can they do with it?</summary>

Only what their new role allows. The token holds just their id, and the API reads the role from the database on every request.

</details>

<details>
<summary>2. Why not keep the access token in <code>localStorage</code>? It would survive a reload.</summary>

Any script on the page can read `localStorage`, at any time until the token is removed. A variable inside a module is harder to reach and disappears with the page. The `httpOnly` cookie already takes care of reloads.

</details>

<details>
<summary>3. Why doesn't the API accept the refresh cookie as proof on <code>/api/users</code>?</summary>

Browsers attach cookies by themselves, which is what CSRF uses. The `Authorization` header is only there if our own code adds it.

</details>

<details>
<summary>4. Why is a refresh token hashed with SHA-256, when a password needs bcrypt?</summary>

Slow hashing protects values that can be guessed. People choose guessable passwords. Nobody can guess 32 random bytes, however fast the hash is.

</details>

<details>
<summary>5. A colleague hides the Delete button from normal users and calls it done. What's wrong?</summary>

That is only the UI. Anyone can send the `DELETE` request directly, so the endpoint needs `@RequireAuth(permission = "users:delete")`.

</details>

<details>
<summary>6. When do you return 401, and when 403?</summary>

`401` when we don't know who you are, so logging in may help. `403` when we do know, and you aren't allowed, so logging in again won't help.

</details>

<details>
<summary>7. Login runs bcrypt even when the username doesn't exist. Isn't that a waste?</summary>

It is deliberate. Without it, unknown usernames would be answered much faster, and an attacker could find out which accounts exist by timing the responses.

</details>

<details>
<summary>8. Five requests get a 401 at the same moment. How many refreshes happen, and why does it matter?</summary>

One, shared by all five. Each refresh token works once, so with five separate refreshes, the first would succeed and another would fail and log the user out.

</details>

<details>
<summary>9. Does turning on CORS make an API safer?</summary>

No. Browsers block cross-site reading by default, and CORS headers allow exceptions. It also has no effect on curl or other servers.

</details>

<details>
<summary>10. You add <code>GET /api/orders/{id}</code> with <code>@RequireAuth</code>. What did you forget?</summary>

To check that the order belongs to the user. Without that, anyone who is logged in can read every order by changing the id.

</details>

## 8. Checklist for your next web app

The [OWASP Top 10:2025](https://owasp.org/Top10/2025/) lists the most serious risks for web applications. This is where the app stands on each, and what to ask about any other app:

| Risk                                          | Ask yourself                                                       | This app                                                                               |
| --------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| **A01** Broken access control                 | Is every endpoint checked on the server? Is ownership checked too? | **Partly.** Permissions are enforced, but new endpoints start out public               |
| **A02** Security misconfiguration             | Are defaults safe? Are headers set, and debug pages off?           | **Partly.** No security headers, and the docs are on by default                        |
| **A03** Software supply chain failures        | Are dependencies locked, updated and scanned?                      | **Partly.** npm versions are locked, but nothing is scanned                            |
| **A04** Cryptographic failures                | HTTPS everywhere? Strong hashing? Are secrets out of git?          | **Mostly.** `Secure` depends on a setting                                              |
| **A05** Injection (including XSS)             | Are queries parameterized, and is output escaped?                  | **Yes.** A Content Security Policy would add a second layer                            |
| **A06** Insecure design                       | Did you think about abuse? Are there limits?                       | **Mostly.** Rate limits, size limits and the last-admin rule, but no limit per account |
| **A07** Authentication failures               | Strong passwords? Rate limits? A second factor? Real logout?       | **Partly.** Good token handling, but weak password rules and no second factor          |
| **A08** Software or data integrity failures   | Can tokens or data be changed without anyone noticing?             | **Yes, for tokens.** They are signed, with one fixed algorithm                         |
| **A09** Logging and alerting failures         | Would you notice an attack?                                        | **No.** Nothing is logged                                                              |
| **A10** Mishandling of exceptional conditions | Do errors deny access, and hide internals?                         | **Yes.** Checks fail closed, and a failed logout says so                               |

### Learn more

- [OWASP Cheat Sheets](https://cheatsheetseries.owasp.org/): short, practical guides. Start with Authentication, Authorization, Session Management and Password Storage.
- [NIST SP 800-63B](https://pages.nist.gov/800-63-4/sp800-63b.html): the source of the password length rules in section 5.
- [TanStack Router: authenticated routes](https://tanstack.com/router/latest/docs/framework/react/guide/authenticated-routes) and [Spring Security: JWT resource server](https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html)
