# Sample Auth App

A minimal username/password authentication demo with a React front end (Vite) and a choice of two APIs:

- [`apps/api-node/`](apps/api-node/): TypeScript, built with Express, JSON Web Tokens (`jsonwebtoken`) and `bcryptjs`.
- [`apps/api-java/`](apps/api-java/): Java, built with Spring Boot. See [Java API](#java-api).

The front end exists twice, with the same UI, so you can compare two routers. Both use the same session, API and redirect code, and the same users table, from [`libs/auth-core/`](libs/auth-core/):

- [`apps/react-router/`](apps/react-router/): React Router, with routes declared as JSX and guards as small components. Start here if routing is new to you.
- [`apps/tanstack-router/`](apps/tanstack-router/): TanStack Router, with file-based routes and `beforeLoad` guards. This is the default.

The repo is an [Nx](https://nx.dev) monorepo using npm workspaces. It has five projects: `api-node` (the Express server in `apps/api-node/`), `api-java` (a [Spring Boot version](#java-api) of it in `apps/api-java/`), `react-router`, `tanstack-router`, and `auth-core` (the shared library in `libs/auth-core/`). Nx runs each project's `package.json` scripts (for `api-java`, its Gradle tasks) and caches `build`, `lint` and `typecheck`.

> **Note:** Accounts are saved in a local [SQLite database](#database). Refresh tokens are stored in memory, so everyone has to log in again when the server restarts. This is a learning/demo project, not production-ready auth.

## Requirements

- Node.js 22.18 or later, or 23.6 or later on version 23 (the API's TypeScript runs directly, using Node's built-in type stripping)
- JDK 21. Every command that uses Nx needs it, even if you only use the Node API, because Nx reads the Java project through Gradle. Gradle itself is downloaded on first use.

## Getting started

```bash
npm install            # installs every project's dependencies (one root lockfile)
```

Run one API and the front end in separate terminals:

```bash
# Terminal 1: one of these
npm run dev:java       # Java API, reloads when you save
npm run dev:node       # Node API, reloads when you save

# Terminal 2
npm run dev:ui         # TanStack Router front end (for the React Router one: npx nx dev react-router)
```

Both APIs use port 3000, so only one can run at a time. If one is already running, `dev:java` and `dev:node` stop with an "address already in use" error. The front end works with whichever one is running, so you can switch APIs without restarting it.

Then open <http://localhost:5173> (or <https://localhost:5173> if you set up local HTTPS below). Vite proxies `/api` to the API on port 3000, so the browser sees a single origin and the refresh cookie works unchanged.

To run any task in a single project, use `npx nx <task> <project>`, for example `npx nx build react-router`.

For a production-style run, build the client and let Express serve it:

```bash
npm run build                  # builds both front ends' dist/ folders, and builds and tests the Java API
npm start                      # builds both clients if needed, then serves apps/tanstack-router/dist and the API on port 3000
CLIENT=react-router npm start  # serves apps/react-router/dist instead
```

`npm start` loads variables from the root `.env` file if one exists. Copy `.env.example` to `.env` and fill in `JWT_SECRET`.

### Database

Both APIs save registered users in the same SQLite file, `data/auth.db`, so an account created with one works with the other. There is nothing to install or set up: the API creates the file when it starts. It is git-ignored.

[`data/schema.sql`](data/schema.sql) defines the `users` table, and both APIs run it at startup. It only creates tables that don't exist yet, so after changing a table, update the existing file yourself or delete it.

To start again with no accounts, stop the API and delete `data/auth.db`.

### Roles

Every user has one role, and [`data/roles.json`](data/roles.json) lists the permissions of each role. Both APIs read it when they start:

| Permission          | Allows                | Roles that have it |
| ------------------- | --------------------- | ------------------ |
| `users:list`        | Listing all users     | `support`, `admin` |
| `users:change-role` | Changing users' roles | `admin`            |
| `users:delete`      | Deleting users        | `admin`            |

New accounts get the role `user`, which has no extra permissions. To add a role, add it to that file and restart the API. The front ends need no changes, because they get the roles and permissions from the API. See [AUTH.md](AUTH.md#roles-and-permissions) for details.

Make the first admin from the command line, after registering the account. This works with either API, even while it is running:

```bash
npm run set-role -- bob admin
```

After that, admins can change roles on the [Users page](#front-end), or through the API. The last admin can't be deleted or given another role, so there is always at least one.

### Local HTTPS (optional)

If `certs/localhost.pem` and `certs/localhost-key.pem` exist, both APIs and the Vite dev server run over HTTPS. Otherwise they use plain HTTP. Generate the certificates with [mkcert](https://github.com/FiloSottile/mkcert):

```bash
mkcert -install    # once per machine: trust mkcert's local CA
mkdir -p certs
mkcert -cert-file certs/localhost.pem -key-file certs/localhost-key.pem localhost 127.0.0.1 ::1
```

On WSL, run mkcert on **Windows** (for example `winget install FiloSottile.mkcert`) so that the Windows browser trusts the certificate. `certs/` is git-ignored, so the private key is never committed.

### Environment variables

These are for `api-node` and the Vite dev servers. [Java API](#java-api) covers the ones `api-java` reads.

| Variable     | Default                   | Purpose                                                                                      |
| ------------ | ------------------------- | -------------------------------------------------------------------------------------------- |
| `PORT`       | `3000`                    | Port the server listens on                                                                   |
| `JWT_SECRET` | `dev-only-change-me`      | Secret used to sign access tokens (HS256). **Required when `NODE_ENV=production`.**          |
| `NODE_ENV`   | —                         | Set to `production` to require `JWT_SECRET`, mark cookies `secure` and trust the first proxy |
| `HTTPS_KEY`  | `certs/localhost-key.pem` | TLS private key for local HTTPS (a relative path is resolved from `apps/api-node/`)          |
| `HTTPS_CERT` | `certs/localhost.pem`     | TLS certificate for local HTTPS (a relative path is resolved from `apps/api-node/`)          |
| `DB_PATH`    | `data/auth.db`            | SQLite database file (a relative path is resolved from `apps/api-node/`)                     |
| `CLIENT`     | `tanstack-router`         | Which front end build `npm start` serves: `react-router` or `tanstack-router`                |
| `API_PORT`   | `3000`                    | Port the Vite dev server proxies `/api` to (set it if you change `PORT` in development)      |

Example:

```bash
JWT_SECRET="$(openssl rand -hex 32)" PORT=8080 npm start
```

## Java API

`apps/api-java/` is a Spring Boot version of `api-node` with the same endpoints, so either front end can run on it:

```bash
npm run dev:java
```

It takes 10–20 seconds to start, and API calls from the front end fail until then.

Saved Java changes go live in a few seconds, without restarting the command. Gradle recompiles the code (the `dev` target in [`project.json`](apps/api-java/project.json)), then Spring Boot DevTools restarts the app. Each restart logs everyone out, because refresh tokens are held in memory. If the code doesn't compile, the error appears in the terminal and API calls can fail until you fix it. Changes to `build.gradle` still need a manual restart.

It differs from `api-node` in these ways:

- It always serves the TanStack Router build from `apps/tanstack-router/dist`, and ignores `CLIENT`. Run `npm run build` first to create or update it.
- `npm start` runs `api-node`, not this API.
- It looks for the HTTPS certificates only in `certs/`, and ignores `HTTPS_KEY` and `HTTPS_CERT`.
- It reads `PORT`, `DB_PATH`, `JWT_SECRET` and `NODE_ENV` from the root `.env`, but `JWT_SECRET` must be at least 32 characters. If it isn't set, the server generates a random one at each start, even in production.
- It serves `/api/docs` even in production unless `API_DOCS=false` is set. `api-node` turns it off when `NODE_ENV=production`.
- It accepts an access token for up to 60 seconds after it expires, to allow for clock differences.
- It doesn't read `X-Forwarded-For`. Behind a reverse proxy, all clients would share one rate limit, so configure that before deploying it.

## API

All endpoints accept and return JSON. Authentication uses two tokens:

- **Access token:** a JWT signed with HS256 that expires after 15 minutes. It is returned in the response body and sent as `Authorization: Bearer <token>`. The front end keeps it in memory only.
- **Refresh token:** a random opaque value in the `refresh_token` cookie (`httpOnly`, `sameSite=strict`, `path=/api`). It lasts 7 days. Only its SHA-256 hash is stored on the server. Each refresh replaces it with a new one, and logout revokes it.

| Method | Path             | Body                     | Responses                                                                                                                                                                                            |
| ------ | ---------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/register`  | `{ username, password }` | `201` `{ username, role, permissions, accessToken }` · `400` missing fields / username > 50 chars / password < 5 chars or > 72 bytes / invalid JSON · `409` username taken · `429` too many attempts |
| POST   | `/api/login`     | `{ username, password }` | `200` `{ username, role, permissions, accessToken }` · `400` invalid JSON · `401` invalid username or password · `429` too many failed logins                                                        |
| POST   | `/api/refresh`   | — (uses refresh cookie)  | `200` `{ username, role, permissions, accessToken }` and a new refresh cookie · `401` missing, expired or revoked                                                                                    |
| POST   | `/api/logout`    | —                        | `200` `{ ok: true }` (revokes the refresh token)                                                                                                                                                     |
| GET    | `/api/me`        | — (Bearer token)         | `200` `{ username, role, permissions }` · `401` missing or invalid token                                                                                                                             |
| GET    | `/api/roles`     | — (Bearer token)         | `200` the roles a user can be given, such as `["user", "admin"]` · `401` · `403` without `users:change-role`                                                                                         |
| GET    | `/api/users`     | — (Bearer token)         | `200` `[{ id, username, role, createdAt }]` · `401` · `403` without `users:list`                                                                                                                     |
| PATCH  | `/api/users/:id` | `{ role }`               | `200` the changed user · `400` unknown role · `401` · `403` without `users:change-role` · `404` no such user · `409` last admin                                                                      |
| DELETE | `/api/users/:id` | — (Bearer token)         | `200` `{ ok: true }` · `401` · `403` without `users:delete` · `404` no such user · `409` last admin                                                                                                  |

Usernames match in any case: `Bob` and `bob` are the same user (for the letters A–Z only, so `É` and `é` still differ). Responses return the username as it was registered.

Using the wrong method on one of these paths returns `405`. Sending a body without `Content-Type: application/json` to `/api/register`, `/api/login` or `PATCH /api/users/:id` returns `415`. The body of both is `{ timestamp, status, error, path }`; the errors in the table above return only `{ error }`.

Both APIs serve interactive docs (Swagger UI) at `/api/docs`. To call the endpoints that need a Bearer token from there, log in with `/api/login`, then paste the `accessToken` into **Authorize**. `api-java` generates its docs from the code; for `api-node`, update [`openapi.ts`](apps/api-node/src/openapi.ts) when an endpoint changes.

Typing the URL of an endpoint that needs a Bearer token, such as `/api/users`, into the address bar returns `401` "Not logged in", even if you're logged in to the app. [AUTH.md](AUTH.md#opening-an-api-url-in-the-browser) explains why, and what to use instead.

### Status codes

Every status code the two APIs set, and where it comes from:

| Code                         | Request                                                                                   | Returned when                                                                                                               | `api-java`                          | `api-node`                          |
| ---------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ----------------------------------- |
| `200` OK                     | `POST /api/login`                                                                         | Username and password are correct                                                                                           | [AuthController][java-auth]         | [authRoutes.ts][node-auth]          |
| `200` OK                     | `POST /api/refresh`                                                                       | Refresh cookie is valid                                                                                                     | [AuthController][java-auth]         | [authRoutes.ts][node-auth]          |
| `200` OK                     | `GET /api/me`                                                                             | Access token is valid                                                                                                       | [AuthController][java-auth]         | [authRoutes.ts][node-auth]          |
| `200` OK                     | `POST /api/logout`                                                                        | Always, even if not logged in                                                                                               | [AuthController][java-auth]         | [authRoutes.ts][node-auth]          |
| `200` OK                     | `GET` any non-API path                                                                    | Front end is built                                                                                                          | [ClientConfig][java-client]         | [client.ts][node-client]            |
| `200` OK                     | `GET /api/users`                                                                          | Caller has the permission `users:list`                                                                                      | [UserController][java-users]        | [userRoutes.ts][node-users]         |
| `200` OK                     | `GET /api/roles`                                                                          | Caller has the permission `users:change-role`                                                                               | [UserController][java-users]        | [userRoutes.ts][node-users]         |
| `200` OK                     | `PATCH` or `DELETE /api/users/:id`                                                        | User is changed or deleted                                                                                                  | [UserController][java-users]        | [userRoutes.ts][node-users]         |
| `201` Created                | `POST /api/register`                                                                      | Account is created                                                                                                          | [AuthController][java-auth]         | [authRoutes.ts][node-auth]          |
| `400` Bad Request            | `POST /api/register`                                                                      | Username or password is missing, the username is over 50 characters, or the password is under 5 characters or over 72 bytes | [AuthController][java-auth]         | [authRoutes.ts][node-auth]          |
| `400` Bad Request            | `PATCH /api/users/:id`                                                                    | Role is missing or unknown                                                                                                  | [UserController][java-users]        | [userRoutes.ts][node-users]         |
| `400` Bad Request            | `api-java`: register, login and changing a role. `api-node`: any request with a JSON body | Body isn't valid JSON                                                                                                       | [ErrorHandler][java-error]          | [app.ts][node-app]                  |
| `401` Unauthorized           | `POST /api/login`                                                                         | Username or password is wrong or missing                                                                                    | [AuthController][java-auth]         | [authRoutes.ts][node-auth]          |
| `401` Unauthorized           | `POST /api/refresh`                                                                       | Refresh cookie is missing, expired or revoked                                                                               | [AuthController][java-auth]         | [authRoutes.ts][node-auth]          |
| `401` Unauthorized           | `/api/me`, `/api/roles` and `/api/users`                                                  | Access token is missing, invalid or expired, or its user was deleted                                                        | [AuthInterceptor][java-interceptor] | [requireAuth.ts][node-require-auth] |
| `403` Forbidden              | `/api/roles` and `/api/users`                                                             | User's role doesn't have the permission                                                                                     | [AuthInterceptor][java-interceptor] | [requireAuth.ts][node-require-auth] |
| `404` Not Found              | `PATCH` or `DELETE /api/users/:id`                                                        | No such user                                                                                                                | [UserController][java-users]        | [userRoutes.ts][node-users]         |
| `404` Not Found              | Unknown `/api/…` path                                                                     | No such endpoint                                                                                                            | [ErrorHandler][java-error]          | [app.ts][node-app]                  |
| `404` Not Found              | `GET` any non-API path                                                                    | Front end isn't built                                                                                                       | [ErrorHandler][java-error]          | — (returns `503`)                   |
| `405` Method Not Allowed     | Any endpoint                                                                              | Wrong method, such as `GET /api/login`                                                                                      | Spring default                      | [httpErrors.ts][node-http-errors]   |
| `409` Conflict               | `POST /api/register`                                                                      | Username is already taken                                                                                                   | [AuthController][java-auth]         | [authRoutes.ts][node-auth]          |
| `409` Conflict               | `PATCH` or `DELETE /api/users/:id`                                                        | It would leave no admin                                                                                                     | [UserController][java-users]        | [userRoutes.ts][node-users]         |
| `413` Content Too Large      | `api-java`: register, login and changing a role. `api-node`: any request with a JSON body | Body is over about 100 KB                                                                                                   | [ErrorHandler][java-error]          | Express default                     |
| `415` Unsupported Media Type | Register, login and changing a role                                                       | Body isn't sent as `application/json`                                                                                       | Spring default                      | [httpErrors.ts][node-http-errors]   |
| `429` Too Many Requests      | `POST /api/login`                                                                         | More than 10 failed logins in 15 minutes from one IP                                                                        | [RateLimitConfig][java-limits]      | [rateLimits.ts][node-limits]        |
| `429` Too Many Requests      | `POST /api/register`                                                                      | More than 10 attempts in 1 hour from one IP                                                                                 | [RateLimitConfig][java-limits]      | [rateLimits.ts][node-limits]        |
| `503` Service Unavailable    | `GET` any non-API path                                                                    | Front end isn't built                                                                                                       | — (returns `404`)                   | [client.ts][node-client]            |

Spring and Express can also return codes that this code doesn't set, such as `500` for an unexpected error or `304` for an unchanged file.

[java-auth]: apps/api-java/src/main/java/com/authapp/api/AuthController.java
[java-client]: apps/api-java/src/main/java/com/authapp/api/ClientConfig.java
[java-error]: apps/api-java/src/main/java/com/authapp/api/ErrorHandler.java
[java-interceptor]: apps/api-java/src/main/java/com/authapp/api/AuthInterceptor.java
[java-limits]: apps/api-java/src/main/java/com/authapp/api/RateLimitConfig.java
[java-users]: apps/api-java/src/main/java/com/authapp/api/UserController.java
[node-app]: apps/api-node/src/app.ts
[node-auth]: apps/api-node/src/authRoutes.ts
[node-client]: apps/api-node/src/client.ts
[node-http-errors]: apps/api-node/src/httpErrors.ts
[node-limits]: apps/api-node/src/rateLimits.ts
[node-require-auth]: apps/api-node/src/requireAuth.ts
[node-users]: apps/api-node/src/userRoutes.ts

## Security notes

[AUTH.md](AUTH.md) explains how authentication works: the two tokens, what the app protects against, its known limitations, and how to add a protected endpoint.

## Front end

Both front ends have the same routes:

| Path        | Access                  | Notes                                                                                                                                      |
| ----------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `/`         | Logged in only          | Welcome page; redirects to `/login?redirect=…` if logged out                                                                               |
| `/login`    | Logged out              | Redirects to `redirect` (or `/`) once logged in                                                                                            |
| `/register` | Logged out              | Same as `/login`                                                                                                                           |
| `/users`    | `users:list` permission | Lists all users. Changing roles and deleting users need their own [permissions](#roles). Others are sent to `/`. The home page links to it |

They differ only in how the routes and redirects are written:

- **React Router** (`apps/react-router/`): all routes are listed in `App.tsx`. Three guard components in `components/guards.tsx` wrap them: `RequireAuth`, `RequirePermission` and `RequireGuest`. Each reads the user with `useUser()` and returns `<Navigate>` to redirect, or `<Outlet />` to show the page. Because `useUser()` re-renders them whenever the session changes, a login or logout redirects on its own.
- **TanStack Router** (`apps/tanstack-router/`): each file in `src/routes/` is a route, and the plugin generates `routeTree.gen.ts` from them. Guards are `beforeLoad` functions that read the user from the router context. When the session changes, `main.tsx` calls `router.invalidate()`, so the guards run again and redirect.

## Project structure

```
.
├── nx.json                        # Nx task defaults: caching, build outputs, continuous dev tasks
├── package.json                   # Workspace root: npm workspaces, nx, prettier, eslint + plugins
├── tsconfig.base.json             # Compiler options shared by every project's tsconfig
├── eslint.config.base.mjs         # Shared ESLint setup; each project's eslint.config.mjs extends it
├── certs/                         # mkcert certificates (git-ignored), shared by both APIs and both dev servers
├── data/                          # schema.sql, roles.json, and the SQLite database auth.db (git-ignored), shared by both APIs
├── scripts/
│   └── check-port.mjs             # Stops dev:java and dev:node if the API port is already in use
├── libs/
│   └── auth-core/                 # Nx project "auth-core", npm package @auth-app/auth-core
│       └── src/
│           ├── index.ts           # Public exports: import from "@auth-app/auth-core"
│           ├── session.ts         # In-memory access token + current user store, useUser(), can()
│           ├── api.ts             # fetch wrapper: bearer token, 401 → refresh → retry, lock shared by all tabs
│           ├── auth.ts            # login / register / logout / restoreSession, TanStack router context
│           ├── redirect.ts        # ?redirect= validation
│           ├── users.ts           # API calls for managing users and their roles
│           ├── UsersTable.tsx     # The Users page's table, used by both front ends
│           ├── AccountSwitchedNotice.tsx  # "You're now logged in as … in another tab"
│           └── index.css          # Base styles: import "@auth-app/auth-core/styles.css"
└── apps/
    ├── api-node/                  # Nx project "api-node"
    │   ├── server.ts              # Starts the HTTP or HTTPS server
    │   ├── setRole.ts             # npm run set-role: changes a user's role
    │   └── src/                   # Express app, API routes, tokens, roles, users, database, rate limits, config
    ├── api-java/                  # Nx project "api-java", built with Gradle
    │   ├── build.gradle           # Plugins and dependencies
    │   └── src/main/java/         # Controllers, permission check, roles, user store, error handler, token services, rate limiter, front end build
    ├── react-router/              # Nx project "react-router"
    │   ├── vite.config.ts         # HTTPS certs, /api proxy
    │   └── src/
    │       ├── main.tsx           # Restores session, renders <BrowserRouter>
    │       ├── App.tsx            # All routes, wrapped in guards
    │       ├── pages/             # Layout, HomePage, LoginPage, RegisterPage, UsersPage, NotFound
    │       └── components/        # AuthForm.tsx, guards.tsx (RequireAuth, RequirePermission, RequireGuest)
    └── tanstack-router/           # Nx project "tanstack-router"
        ├── vite.config.ts         # TanStack Router plugin, HTTPS certs, /api proxy
        └── src/
            ├── main.tsx           # Restores session, creates router, renders
            ├── routeTree.gen.ts   # Generated by the router plugin. Don't edit.
            ├── routes/            # __root.tsx, index.tsx, login.tsx, register.tsx, users.tsx
            └── components/        # AuthForm.tsx
```

To add a dependency to one project, run `npm install <pkg> -w apps/<project>` from the root. For `api-java`, add it to `dependencies` in `apps/api-java/build.gradle` instead.

`auth-core` has no build step: its `package.json` exports point at the TypeScript source, which each app's Vite and `tsc` compile directly, so edits hot-reload in both apps. It must not import from either router, so both apps can use it. Router-specific code, such as `AuthForm`'s links, stays in the apps.

`api-node` has no build step either: Node runs its `.ts` files directly by stripping the types. Node doesn't check them, so run `npm run typecheck` for that. Syntax that Node can't strip, such as enums, is a type error (`erasableSyntaxOnly`).

## Development

Formatting and linting are handled by Prettier and ESLint. The ESLint plugins are root devDependencies, and each project's `eslint.config.mjs` builds on `eslint.config.base.mjs`. Change shared rules or compiler options there, not in each project.

```bash
npm run lint           # ESLint for every project (nx run-many -t lint)
npm run typecheck      # TypeScript check for every project (nx run-many -t typecheck)
npm run graph          # open the Nx project graph
npm run format         # format all files with Prettier
npm run format:check   # check formatting without writing
```

These don't cover the Java code. To compile it and run its tests, use `npx nx build api-java`.

In VS Code, install the recommended **Prettier** and **ESLint** extensions (see `.vscode/extensions.json`). Files then format and auto-fix lint issues on save.
