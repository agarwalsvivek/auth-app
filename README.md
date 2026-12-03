# Sample Auth App

A minimal username/password authentication demo built with Express, JSON Web Tokens (`jsonwebtoken`) and `bcryptjs`, with a React + TypeScript front end (Vite).

The front end exists twice, with the same UI and the same `src/lib/` code, so you can compare two routers:

- [`react-router/`](react-router/): React Router, with routes declared as JSX and guards as small components. Start here if routing is new to you.
- [`tanstack-router/`](tanstack-router/): TanStack Router, with file-based routes and `beforeLoad` guards.

> **Note:** Users and refresh tokens are stored in memory, so every account and login is lost when the server restarts. This is a learning/demo project, not production-ready auth.

## Requirements

- Node.js 22.9 or later (`npm start` uses `--env-file-if-exists`)

## Getting started

```bash
npm install          # also installs both front ends' dependencies (postinstall)
npm run dev          # API server (watch mode) + React Router front end
npm run dev:tanstack # API server (watch mode) + TanStack Router front end
```

Then open <http://localhost:5173> (or <https://localhost:5173> if you set up local HTTPS below). Vite proxies `/api` to the Express server on port 3000, so the browser sees a single origin and the refresh cookie works unchanged.

For a production-style run, build the client and let Express serve it:

```bash
npm run build                   # builds react-router/dist and tanstack-router/dist
npm start                       # serves react-router/dist and the API on port 3000
CLIENT=tanstack-router npm start  # serves tanstack-router/dist instead
```

`npm start` loads variables from a `.env` file if one exists. Copy `.env.example` to `.env` and fill in `JWT_SECRET`.

### Local HTTPS (optional)

If `certs/localhost.pem` and `certs/localhost-key.pem` exist, both the Express server and the Vite dev server run over HTTPS. Otherwise they use plain HTTP. Generate the certificates with [mkcert](https://github.com/FiloSottile/mkcert):

```bash
mkcert -install    # once per machine: trust mkcert's local CA
mkdir -p certs
mkcert -cert-file certs/localhost.pem -key-file certs/localhost-key.pem localhost 127.0.0.1 ::1
```

On WSL, run mkcert on **Windows** (for example `winget install FiloSottile.mkcert`) so that the Windows browser trusts the certificate. `certs/` is git-ignored, so the private key is never committed.

### Environment variables

| Variable     | Default                   | Purpose                                                                                      |
| ------------ | ------------------------- | -------------------------------------------------------------------------------------------- |
| `PORT`       | `3000`                    | Port the server listens on                                                                   |
| `JWT_SECRET` | `dev-only-change-me`      | Secret used to sign access tokens (HS256). **Required when `NODE_ENV=production`.**          |
| `NODE_ENV`   | —                         | Set to `production` to require `JWT_SECRET`, mark cookies `secure` and trust the first proxy |
| `HTTPS_KEY`  | `certs/localhost-key.pem` | TLS private key for local HTTPS                                                              |
| `HTTPS_CERT` | `certs/localhost.pem`     | TLS certificate for local HTTPS                                                              |
| `CLIENT`     | `react-router`            | Which front end build `npm start` serves: `react-router` or `tanstack-router`                |
| `API_PORT`   | `3000`                    | Port the Vite dev server proxies `/api` to (set it if you change `PORT` in development)      |

Example:

```bash
JWT_SECRET="$(openssl rand -hex 32)" PORT=8080 npm start
```

## API

All endpoints accept and return JSON. Authentication uses two tokens:

- **Access token:** a JWT signed with HS256 that expires after 15 minutes. It is returned in the response body and sent as `Authorization: Bearer <token>`. The front end keeps it in memory only.
- **Refresh token:** a random opaque value in the `refresh_token` cookie (`httpOnly`, `sameSite=strict`, `path=/api`). It lasts 7 days. Only its SHA-256 hash is stored on the server. Each refresh replaces it with a new one, and logout revokes it.

| Method | Path            | Body                     | Responses                                                                                            |
| ------ | --------------- | ------------------------ | ---------------------------------------------------------------------------------------------------- |
| POST   | `/api/register` | `{ username, password }` | `201` `{ username, accessToken }` · `400` missing fields / password < 8 chars · `409` username taken |
| POST   | `/api/login`    | `{ username, password }` | `200` `{ username, accessToken }` · `401` invalid username or password                               |
| POST   | `/api/refresh`  | — (uses refresh cookie)  | `200` `{ username, accessToken }` and a new refresh cookie · `401` missing, expired or revoked       |
| POST   | `/api/logout`   | —                        | `200` `{ ok: true }` (revokes the refresh token)                                                     |
| GET    | `/api/me`       | — (Bearer token)         | `200` `{ username }` · `401` missing or invalid token                                                |

## Security notes

- Passwords are hashed with bcrypt (cost factor 10).
- Login returns the same error for an unknown user and a wrong password, so usernames can't be enumerated through it.
- JWTs are verified with an explicit `algorithms: ["HS256"]` allow-list, which blocks `alg: none` and algorithm-confusion attacks.
- The access token is never written to `localStorage`, so an XSS bug can't read it from storage. The refresh cookie is `httpOnly` and `sameSite=strict`.
- A logged-out user can still use an access token they already hold until it expires (at most 15 minutes). This is the usual trade-off of stateless JWTs.
- React escapes rendered text, and the client never uses `dangerouslySetInnerHTML`, to avoid XSS.
- The client restores the session once, before React renders, and all callers share one in-flight `/api/refresh` request. Because refresh tokens are single-use, two parallel refreshes (for example from React StrictMode running effects twice) would otherwise log the user out.
- `?redirect=` values on `/login` and `/register` must be same-app paths, which blocks open redirects.

## Front end

Both front ends have the same routes:

| Path        | Access         | Notes                                                        |
| ----------- | -------------- | ------------------------------------------------------------ |
| `/`         | Logged in only | Welcome page; redirects to `/login?redirect=…` if logged out |
| `/login`    | Logged out     | Redirects to `redirect` (or `/`) once logged in              |
| `/register` | Logged out     | Same as `/login`                                             |

They differ only in how the routes and redirects are written:

- **React Router** (`react-router/`): all routes are listed in `App.tsx`. Two guard components in `components/guards.tsx` wrap them: `RequireAuth` and `RequireGuest`. Each reads the user with `useUser()` and returns `<Navigate>` to redirect, or `<Outlet />` to show the page. Because `useUser()` re-renders them whenever the session changes, a login or logout redirects on its own.
- **TanStack Router** (`tanstack-router/`): each file in `src/routes/` is a route, and the plugin generates `routeTree.gen.ts` from them. Guards are `beforeLoad` functions that read the user from the router context. When the session changes, `main.tsx` calls `router.invalidate()`, so the guards run again and redirect.

## Project structure...

```
.
├── server.js                  # Express server, JWT auth, API routes, serves a front end's dist/
├── react-router/              # React Router front end (own package.json)
│   ├── vite.config.ts         # HTTPS certs, /api proxy
│   └── src/
│       ├── main.tsx           # Restores session, renders <BrowserRouter>
│       ├── App.tsx            # All routes, wrapped in guards
│       ├── pages/             # Layout, HomePage, LoginPage, RegisterPage, NotFound
│       ├── components/        # AuthForm.tsx, guards.tsx (RequireAuth, RequireGuest)
│       └── lib/               # Same as tanstack-router/src/lib
└── tanstack-router/           # TanStack Router front end (own package.json)
    ├── vite.config.ts         # TanStack Router plugin, HTTPS certs, /api proxy
    └── src/
        ├── main.tsx           # Restores session, creates router, renders
        ├── routeTree.gen.ts   # Generated by the router plugin. Don't edit.
        ├── routes/            # __root.tsx, index.tsx, login.tsx, register.tsx
        ├── components/        # AuthForm.tsx
        └── lib/
            ├── session.ts     # In-memory access token + current user store
            ├── api.ts         # fetch wrapper: bearer token, 401 → refresh → retry
            ├── auth.ts        # login / register / logout / restoreSession
            └── redirect.ts    # ?redirect= validation
```

## Development

Formatting and linting are handled by Prettier and ESLint.

```bash
npm run lint           # ESLint for the server and both front ends
npm run typecheck      # TypeScript check for both front ends
npm run format         # format all files with Prettier
npm run format:check   # check formatting without writing
```

In VS Code, install the recommended **Prettier** and **ESLint** extensions (see `.vscode/extensions.json`). Files then format and auto-fix lint issues on save.
