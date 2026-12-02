# Sample Auth App

A minimal username/password authentication demo built with Express, `express-session` and `bcryptjs`, with a plain HTML/JS front end.

> **Note:** Users are stored in memory, so every account is lost when the server restarts. This is a learning/demo project, not production-ready auth.

## Requirements

- Node.js 22.9 or later (`npm start` uses `--env-file-if-exists`)

## Getting started

```bash
npm install
npm start
```

Then open <http://localhost:3000> (or <https://localhost:3000> if you set up local HTTPS below).

`npm start` loads variables from a `.env` file if one exists. Copy `.env.example` to `.env` and fill in `SESSION_SECRET`.

### Local HTTPS (optional)

If `certs/localhost.pem` and `certs/localhost-key.pem` exist, the server runs over HTTPS. Otherwise it uses plain HTTP. Generate the certificates with [mkcert](https://github.com/FiloSottile/mkcert):

```bash
mkcert -install    # once per machine: trust mkcert's local CA
mkdir -p certs
mkcert -cert-file certs/localhost.pem -key-file certs/localhost-key.pem localhost 127.0.0.1 ::1
```

On WSL, run mkcert on **Windows** (for example `winget install FiloSottile.mkcert`) so that the Windows browser trusts the certificate. `certs/` is git-ignored, so the private key is never committed.

### Environment variables

| Variable         | Default                     | Purpose                                         |
| ---------------- | --------------------------- | ----------------------------------------------- |
| `PORT`           | `3000`                      | Port the server listens on                      |
| `SESSION_SECRET` | `dev-only-change-me`        | Secret used to sign the session cookie. **Required when `NODE_ENV=production`.** |
| `NODE_ENV`       | —                           | Set to `production` to require `SESSION_SECRET`, mark cookies `secure` and trust the first proxy |
| `HTTPS_KEY`      | `certs/localhost-key.pem`   | TLS private key for local HTTPS                 |
| `HTTPS_CERT`     | `certs/localhost.pem`       | TLS certificate for local HTTPS                 |

Example:

```bash
SESSION_SECRET="$(openssl rand -hex 32)" PORT=8080 npm start
```

## API

All endpoints accept and return JSON. Authentication uses a session cookie (`connect.sid`) that is `httpOnly`, `sameSite=lax`, and expires after 1 hour.

| Method | Path            | Body                     | Responses                                                                 |
| ------ | --------------- | ------------------------ | ------------------------------------------------------------------------- |
| POST   | `/api/register` | `{ username, password }` | `201` created and logged in · `400` missing fields / password < 8 chars · `409` username taken |
| POST   | `/api/login`    | `{ username, password }` | `200` logged in · `401` invalid username or password                      |
| POST   | `/api/logout`   | —                        | `200` `{ ok: true }`                                                      |
| GET    | `/api/me`       | —                        | `200` `{ username }` · `401` not logged in                                |

## Security notes

- Passwords are hashed with bcrypt (cost factor 10).
- Login returns the same error for an unknown user and a wrong password, so usernames can't be enumerated through it.
- The session ID is regenerated on login and on register to prevent session fixation.
- The front end writes the username with `textContent`, never `innerHTML`, to avoid XSS.

## Project structure

```
.
├── server.js          # Express server, session setup and API routes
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
