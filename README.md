# Sample Auth App

A minimal username/password authentication demo built with Express, JSON Web Tokens (`jsonwebtoken`) and `bcryptjs`, with a plain HTML/JS front end.

> **Note:** Users and refresh tokens are stored in memory, so every account and login is lost when the server restarts. This is a learning/demo project, not production-ready auth.

## Requirements

- Node.js 22.9 or later (`npm start` uses `--env-file-if-exists`)

## Getting started

```bash
npm install
npm start
```

Then open <http://localhost:3000> (or <https://localhost:3000> if you set up local HTTPS below).

`npm start` loads variables from a `.env` file if one exists. Copy `.env.example` to `.env` and fill in `JWT_SECRET`.

### Local HTTPS (optional)

If `certs/localhost.pem` and `certs/localhost-key.pem` exist, the server runs over HTTPS. Otherwise it uses plain HTTP. Generate the certificates with [mkcert](https://github.com/FiloSottile/mkcert):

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
- The front end writes the username with `textContent`, never `innerHTML`, to avoid XSS.

## Project structure

```
.
├── server.js          # Express server, JWT auth and API routes
└── public/
    ├── index.html     # Login / register UI
    ├── app.js         # Front-end logic (fetch calls, show/hide views)
    └── style.css      # Styles
```

## Development

Formatting and linting are handled by Prettier and ESLint.

```bash
npm run lint           # check code with ESLint
npm run format         # format all files with Prettier
npm run format:check   # check formatting without writing
```

In VS Code, install the recommended **Prettier** and **ESLint** extensions (see `.vscode/extensions.json`). Files then format and auto-fix lint issues on save.
