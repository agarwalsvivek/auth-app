# How authentication works

This app uses its own username and password login, with two tokens:

- A short-lived **access token** (a JWT) proves who the user is on each API call.
- A long-lived **refresh token** (in a cookie) gets a new access token when the old one expires or the page reloads.

Both APIs, [`api-node`](apps/api-node/) and [`api-java`](apps/api-java/), work this way. Both front ends share the client code in [`libs/auth-core`](libs/auth-core/). For setup, endpoints and status codes, see the [README](README.md).

## The two tokens

|                        | Access token                              | Refresh token                        |
| ---------------------- | ----------------------------------------- | ------------------------------------ |
| **What it is**         | JWT signed with `JWT_SECRET` (HS256)      | 32 random bytes                      |
| **Lifetime**           | 15 minutes                                | 7 days, single use                   |
| **Stored in browser**  | JavaScript memory only                    | `httpOnly`, `sameSite=strict` cookie |
| **Stored on server**   | Not stored; only its signature is checked | SHA-256 hash, in memory              |
| **How it's sent**      | `Authorization: Bearer <token>` header    | By the browser, only to `/api` paths |
| **Can it be revoked?** | Only by deleting the user                 | Yes, by logging out or using it      |

Page scripts can't read the long-lived token, and the one they can read expires quickly.

## Login and API calls

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API

    B->>A: POST /api/login (username, password)
    A->>A: Check rate limit, then password (bcrypt)
    A-->>B: Access token in body, refresh token in cookie

    B->>A: GET /api/me (Bearer access token)
    A->>A: Verify JWT signature and expiry, then load the user
    A-->>B: 200 { username, role }

    Note over B,A: 15 minutes later, the access token has expired
    B->>A: GET /api/me (expired token)
    A-->>B: 401
    B->>A: POST /api/refresh (cookie)
    A->>A: Delete old refresh token, create a new one
    A-->>B: New access token and new cookie
    B->>A: GET /api/me (new token)
    A-->>B: 200 { username, role }
```

**Register** works like login, but first saves the account (username and bcrypt hash) in the SQLite database that both APIs share. The user is logged in straight away.

**Refresh and retry** happens inside the client's `api()` function, so callers don't handle it. On a `403`, it also refreshes, because the user's role may have been changed since they logged in. The UI then stops offering what they can no longer do.

**Page reload** clears the access token from memory. Before React renders, `restoreSession()` calls `/api/refresh` to get a new one from the cookie. If that fails, the user is logged out.

**Parallel refreshes** would log the user out, because each refresh token works only once. So all callers in a tab share one `/api/refresh` request, and tabs take turns, using a browser lock (Web Locks). `restoreSession()` runs outside React, where StrictMode can't run it twice.

**Logout** deletes the refresh token on the server and clears the cookie and the client's session, in every tab.

## Opening an API URL in the browser

Typing a protected URL such as `/api/users` into the address bar returns `401` "Not logged in", even while you're logged in to the app. This is expected:

- **The access token isn't sent.** It exists only in the memory of the app's page, and the client's `api()` function adds it to each request. The address bar sends a plain `GET` without it.
- **The refresh cookie doesn't help.** The browser sends it, but protected endpoints only check the `Authorization` header.

If the cookie were enough, other sites could try to use it, because browsers attach cookies by themselves. They never add this header by themselves, which helps protect against CSRF.

To see the response of a protected endpoint, use one of these:

- **The app:** for example, `/users` shows the data from `/api/users`.
- **Swagger UI:** open `/api/docs`, call `/api/login`, then paste the `accessToken` into **Authorize**. This also replaces the browser's login, as in [any other tab](#several-tabs).
- **curl:** `curl -H "Authorization: Bearer <token>" http://localhost:5173/api/users`, with an `accessToken` from `/api/login`. With local HTTPS, use `https://`, and add `-k` if curl doesn't trust the certificate.

The user's role still applies. With a valid token but too low a role, the API returns `403` "Not allowed".

## Several tabs

All tabs share one refresh cookie, but each has its own access token. So there is one login per browser, and the last one counts:

- **Logging out** in one tab logs out all of them.
- **Logging in as someone else** makes the other tabs drop their access token and show a message with a Reload button. The page stays visible, so unsaved text can be copied, but it can't do anything until it is reloaded.
- **A tab never turns into another user by itself.** Tabs tell each other about logins through a `BroadcastChannel`. If a tab missed that, its next refresh returns a different user than the one it shows. It then shows the message, and doesn't repeat the request that needed the refresh.
- **The login that was replaced ends** on the server too: logging in revokes the refresh token that the browser had before.

Different browsers, or a normal and a private window, don't share cookies, so they can have different users at the same time.

## Roles

Each user has one role: `user`, `support` or `admin`. The [README](README.md#roles) lists what each can do. The API enforces them like this:

- **The role isn't in the access token.** The API loads the user from the database on every protected request, so changing a role or deleting a user takes effect at once, not when the token expires.
- **Sign-up always gives the role `user`.** The API ignores a role in the request, so the first admin has to be made with `npm run set-role`.
- **There is always an admin.** The database change itself checks this, so even two admins demoting each other at the same moment can't leave none.
- **Tokens hold the user's id, not their name.** Ids are never reused, so if someone signs up with a deleted user's name, the old tokens don't work on the new account.

To add a role, add it to `ROLES` in [users.ts](apps/api-node/src/users.ts) and in the front ends' [session.ts](libs/auth-core/src/session.ts), and to [Role.java](apps/api-java/src/main/java/com/authapp/api/Role.java), in the same position. The order matters, because each role can do everything that the ones before it can.

## Where the code is

| Job                          | `api-node` (in `src/`)                             | `api-java`                                                                                  |
| ---------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Endpoints and refresh cookie | [authRoutes.ts](apps/api-node/src/authRoutes.ts)   | [AuthController](apps/api-java/src/main/java/com/authapp/api/AuthController.java)           |
| Access tokens                | [tokens.ts](apps/api-node/src/tokens.ts)           | [TokenService](apps/api-java/src/main/java/com/authapp/api/TokenService.java)               |
| Refresh tokens               | [tokens.ts](apps/api-node/src/tokens.ts)           | [RefreshTokenService](apps/api-java/src/main/java/com/authapp/api/RefreshTokenService.java) |
| Access token and role checks | [requireAuth.ts](apps/api-node/src/requireAuth.ts) | [AuthInterceptor](apps/api-java/src/main/java/com/authapp/api/AuthInterceptor.java)         |
| Managing users               | [userRoutes.ts](apps/api-node/src/userRoutes.ts)   | [UserController](apps/api-java/src/main/java/com/authapp/api/UserController.java)           |
| Users                        | [users.ts](apps/api-node/src/users.ts)             | [UserStore](apps/api-java/src/main/java/com/authapp/api/UserStore.java)                     |
| Password hashing             | [users.ts](apps/api-node/src/users.ts)             | [AuthController](apps/api-java/src/main/java/com/authapp/api/AuthController.java)           |
| Database connection          | [db.ts](apps/api-node/src/db.ts)                   | [application.yaml](apps/api-java/src/main/resources/application.yaml)                       |
| Rate limits                  | [rateLimits.ts](apps/api-node/src/rateLimits.ts)   | [RateLimitConfig](apps/api-java/src/main/java/com/authapp/api/RateLimitConfig.java)         |

Both APIs create their tables from [schema.sql](data/schema.sql).

On the client:

| Job                               | File                                                                                                                                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Access token, current user, roles | [session.ts](libs/auth-core/src/session.ts)                                                                                                                 |
| Bearer header, refresh and retry  | [api.ts](libs/auth-core/src/api.ts)                                                                                                                         |
| Login, register, logout, restore  | [auth.ts](libs/auth-core/src/auth.ts)                                                                                                                       |
| `?redirect=` check                | [redirect.ts](libs/auth-core/src/redirect.ts)                                                                                                               |
| Managing users                    | [users.ts](libs/auth-core/src/users.ts), [UsersTable.tsx](libs/auth-core/src/UsersTable.tsx)                                                                |
| Keeping tabs in step              | [session.ts](libs/auth-core/src/session.ts), [api.ts](libs/auth-core/src/api.ts), [AccountSwitchedNotice.tsx](libs/auth-core/src/AccountSwitchedNotice.tsx) |
| Page guards (React Router)        | [guards.tsx](apps/react-router/src/components/guards.tsx)                                                                                                   |
| Page guards (TanStack Router)     | `beforeLoad` in each file in [routes/](apps/tanstack-router/src/routes/)                                                                                    |

## Adding a protected endpoint

**New endpoints are public by default in both APIs.** The page guards only decide which page is shown, so they don't protect data. Every endpoint that needs a logged-in user must check the access token itself.

In `api-node`, add `requireAuth` to the route. It returns `401` for a missing or invalid token, and otherwise sets `req.user`. To also require a role, add `requireRole` after it, which returns `403` if the user's role is too low:

```ts
authRoutes.get("/orders", requireAuth, (req, res) => {
  res.json({ owner: req.user?.username });
});
authRoutes.get("/reports", requireAuth, requireRole("support"), (req, res) => { ... });
```

In `api-java`, add `@RequireRole` to the controller method. It does both checks, so use `Role.user` to allow any logged-in user. Add a `@RequestAttribute` parameter if you need the user:

```java
@GetMapping("/orders")
@RequireRole(Role.user)
Map<String, String> orders(@Parameter(hidden = true) @RequestAttribute UserStore.User user) {
	return Map.of("owner", user.username());
}
```

In the front end, call the endpoint with `api()` from `@auth-app/auth-core`, not `fetch`. It adds the token and handles refreshing.

## What it protects against

| Threat                         | Protection                                                                                                                                                                  |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stolen password database       | Passwords are hashed with bcrypt (cost 10), and refresh tokens with SHA-256. Registration rejects passwords over 72 bytes, because bcrypt can't use the rest                |
| Password guessing              | 10 failed logins per 15 minutes, per IP. Past the limit, the API returns `429` with a `Retry-After` header                                                                  |
| Mass sign-ups                  | 10 attempts per hour, per IP                                                                                                                                                |
| Finding valid usernames        | Login gives the same error and does the same bcrypt work whether or not the user exists. Registration still reveals it                                                      |
| Lookalike usernames            | `Bob` and `bob` count as the same username, so nobody can register a copy of a name in a different case                                                                     |
| Users giving themselves a role | Only admins can change roles, and sign-up ignores a role in the request                                                                                                     |
| Forged JWTs                    | Only HS256 is accepted, which blocks `alg: none` and algorithm confusion                                                                                                    |
| Token theft through XSS        | The refresh cookie is `httpOnly`, and the access token is never written to `localStorage`. React escapes rendered text, and the client never uses `dangerouslySetInnerHTML` |
| CSRF                           | The cookie is `sameSite=strict`, and protected endpoints need a header that other sites can't send                                                                          |
| Open redirects                 | `?redirect=` must be a path inside the app                                                                                                                                  |

## Known limitations

This is a demo. Fix these before using it for anything real:

- **Default secret:** without `JWT_SECRET`, `api-node` signs tokens with a default that is visible in the source code, so anyone could forge one. It refuses to start this way only when `NODE_ENV=production`. `api-java` generates a random secret instead.
- **In-memory storage:** refresh tokens and rate limit counts are lost on restart, and can't be shared between several servers. Users are kept, but in a SQLite file that only one machine can use.
- **Client IPs behind a proxy:** with `NODE_ENV=production`, `api-node` takes the client IP from the `X-Forwarded-For` header set by the reverse proxy. Don't expose it directly in that mode, because clients could fake the header and get around the rate limits. `api-java` ignores the header, so behind a proxy all clients would share one limit.
- **Several tabs without HTTPS:** browsers only offer locks on HTTPS and `localhost`. On any other address, two tabs that refresh at the same moment send the same single-use token, and the user can be logged out.
- **Stolen refresh tokens:** a used token is rejected, but using one twice doesn't revoke the user's other sessions, even though it can be a sign of theft.
- **No security headers:** neither API sets any, such as a Content Security Policy.
- **No account features:** there is no password reset, email verification, multi-factor login or "log out everywhere".

## Settings

| Setting               | Where                                                                           | Effect                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `JWT_SECRET`          | `.env`                                                                          | Signs access tokens. `api-java` needs at least 32 characters. Changing it invalidates every access token |
| `NODE_ENV=production` | `.env`                                                                          | Marks the refresh cookie `secure`. `api-node` also requires `JWT_SECRET` and trusts one proxy            |
| `DB_PATH`             | `.env`                                                                          | SQLite database file. The default is `data/auth.db`; a relative path is resolved from the API's folder   |
| Token lifetimes       | [config.ts](apps/api-node/src/config.ts), `TokenService`, `RefreshTokenService` | 15 minutes and 7 days. Change them in both APIs                                                          |

Generate a secret with `openssl rand -hex 32`.
