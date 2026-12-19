# api-node

The default API for this repo: TypeScript on [Express](https://expressjs.com). Node runs the `.ts` files directly, so there is no build step. This page explains how the code is organized and where to make changes. For the endpoints, environment variables and security notes, read the [main README](../../README.md#api).

## Run it

From the repo root:

```bash
npm run dev:api   # this API only, on port 3000
npm run dev       # this API and a front end
```

Both restart the API when you save a file. Each restart clears the accounts and logins, because they are held in memory.

## What each file does

| File                                       | Purpose                                                                                 |
| ------------------------------------------ | --------------------------------------------------------------------------------------- |
| [`server.ts`](server.ts)                   | Starts the server, over HTTPS if local certificates exist.                              |
| [`src/app.ts`](src/app.ts)                 | Builds the Express app: middleware, then the API routes, then the front end.            |
| [`src/config.ts`](src/config.ts)           | Reads environment variables, and holds token lifetimes and file paths.                  |
| [`src/authRoutes.ts`](src/authRoutes.ts)   | Defines the five endpoints. Checks input, sets cookies and picks status codes.          |
| [`src/requireAuth.ts`](src/requireAuth.ts) | Middleware that rejects requests without a valid access token, and sets `req.user`.     |
| [`src/rateLimits.ts`](src/rateLimits.ts)   | Sets how many login and sign-up attempts are allowed.                                   |
| [`src/tokens.ts`](src/tokens.ts)           | Creates and verifies access tokens, and stores the single-use refresh tokens.           |
| [`src/users.ts`](src/users.ts)             | Stores users, and hashes and checks passwords.                                          |
| [`src/client.ts`](src/client.ts)           | Serves the front end's production build, including client-side routes such as `/login`. |

## What happens when someone logs in

1. `app.ts` parses the JSON body and passes `/api` requests to `authRoutes.ts`.
2. `loginLimiter` checks that this IP address hasn't failed too often.
3. `checkPassword` in `users.ts` compares the password with the stored hash.
4. `createRefreshToken` in `tokens.ts` creates the refresh token, which goes in the cookie.
5. `signAccessToken` in `tokens.ts` creates the access token, which goes in the response body.

## Where to make a change

| To do this                                | Edit                                                 |
| ----------------------------------------- | ---------------------------------------------------- |
| Add an auth endpoint                      | `src/authRoutes.ts`                                  |
| Add a different group of endpoints        | A new `src/<name>Routes.ts`, mounted in `src/app.ts` |
| Make an endpoint require login            | Put `requireAuth` before its handler, as `/me` does  |
| Change a token lifetime or add a variable | `src/config.ts`                                      |
| Change a rate limit                       | `src/rateLimits.ts`                                  |
| Use a database instead of memory          | The `Map`s in `src/users.ts` and `src/tokens.ts`     |

Mount new routes above the `/api` 404 handler in `src/app.ts`. Anything below it is never reached.

Moving to a database makes the store functions `async`, so the routes must `await` them. It also needs a unique constraint on the username, because the check in `addUser` only prevents duplicate sign-ups while the store is in memory.

## Conventions

- **Only `config.ts` reads `process.env`.** Other files import the values from it.
- **`users.ts` and `tokens.ts` don't use Express.** Requests, responses and cookies are handled in the routes and middleware.
- **`app.ts` doesn't start listening.** Tests can import the app without opening a port.
- **Imports include the `.ts` extension**, for example `./config.ts`. Node needs it to run the files directly.
- **No enums, namespaces or parameter properties.** Node can't strip them, so they are type errors here.

Node doesn't check types when it runs the code. Check them, and lint, with:

```bash
npx nx typecheck api-node
npx nx lint api-node
```

## Compare it with the Java version

[`api-java`](../api-java/README.md) has the same endpoints in Spring Boot. Its README lists which file there matches which file here.
