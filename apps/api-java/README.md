# api-java

A Spring Boot version of [`api-node`](../api-node/server.ts), with the same endpoints. This page explains what each file does, for anyone new to Spring. To run it, and to see how it differs from `api-node`, read [Java API](../../README.md#java-api) in the main README.

## What each file does

The code is in [`src/main/java/com/authapp/api/`](src/main/java/com/authapp/api/). `api-node` has the same logic in one file, so comparing the two is a good way to learn.

| File                                                                            | Purpose                                                                         | Same thing in `server.ts`                          |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------- |
| [`ApiJavaApplication`](src/main/java/com/authapp/api/ApiJavaApplication.java)   | Starts the app. Its `main` method launches Spring and the web server.           | `app.listen(...)`                                  |
| [`AuthController`](src/main/java/com/authapp/api/AuthController.java)           | Defines the five endpoints, checks input, and stores users and password hashes. | `app.post("/api/login", ...)` and the other routes |
| [`TokenService`](src/main/java/com/authapp/api/TokenService.java)               | Creates and verifies the 15-minute access tokens (JWTs).                        | `signAccessToken`, `requireAuth`                   |
| [`RefreshTokenService`](src/main/java/com/authapp/api/RefreshTokenService.java) | Creates the 7-day, single-use refresh tokens and remembers which are valid.     | the `refreshTokens` map                            |
| [`RateLimiter`](src/main/java/com/authapp/api/RateLimiter.java)                 | Counts attempts per IP address and returns `429` over the limit.                | the `express-rate-limit` library                   |
| [`RateLimitConfig`](src/main/java/com/authapp/api/RateLimitConfig.java)         | Sets which endpoints are limited, and by how much.                              | `loginLimiter`, `registerLimiter`                  |

## What happens when someone logs in

1. `RateLimiter` checks that this IP address hasn't failed too often.
2. `AuthController.login` compares the password with the stored hash.
3. `RefreshTokenService` creates the refresh token, which goes in the cookie.
4. `TokenService` creates the access token, which goes in the response body.

## How the files get connected

Nothing in the code calls `new AuthController(...)`. At startup, Spring finds classes marked `@RestController`, `@Service` or `@Configuration`, creates them, and passes each one what its constructor asks for. This is called dependency injection.

`RateLimiter` is the exception. It has no such mark, because `RateLimitConfig` creates two of them itself: one for login and one for sign-up.

## Refresh tokens and rate limits compared with `api-node`

Both APIs have these protections, and they behave the same way. In `api-node` they are all in [`server.ts`](../api-node/server.ts).

**Refresh tokens** (`RefreshTokenService`)

| What it does                      | `api-node`                                            | `api-java`    |
| --------------------------------- | ----------------------------------------------------- | ------------- |
| Stores valid tokens by their hash | `refreshTokens` map                                   | `entries` map |
| Creates a 7-day token             | `issueTokens`                                         | `create()`    |
| Allows each token only once       | the `/api/refresh` route looks it up, then deletes it | `consume()`   |
| Cancels it on logout              | the `/api/logout` route deletes it                    | `consume()`   |

**Rate limits** (`RateLimiter` and `RateLimitConfig`)

| What it does                     | `api-node`                                                      | `api-java`                      |
| -------------------------------- | --------------------------------------------------------------- | ------------------------------- |
| Counts attempts per IP address   | the `express-rate-limit` library                                | `RateLimiter`, written by hand  |
| 10 failed logins per 15 minutes  | `loginLimiter`                                                  | `RateLimitConfig`               |
| 10 sign-up attempts per hour     | `registerLimiter`                                               | `RateLimitConfig`               |
| Applies the limit to an endpoint | named in the route: `app.post("/api/login", loginLimiter, ...)` | `addPathPatterns("/api/login")` |

There are two differences:

- **Rate limiter code:** `api-node` uses a ready-made library. Spring Boot has no built-in limit per IP address, so `api-java` has its own small class instead of another dependency.
- **Behind a reverse proxy:** in production, `api-node` reads the real client IP because of its `trust proxy` setting. `api-java` doesn't do that yet, so all users would share one limit. It makes no difference on your own machine.

## Learn more

In a good reading order:

1. [Building a REST service](https://spring.io/guides/gs/rest-service): a short beginner tutorial
2. [@SpringBootApplication](https://docs.spring.io/spring-boot/reference/using/using-the-springbootapplication-annotation.html): for `ApiJavaApplication`
3. [Dependency injection](https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html): how the files get connected
4. [Controllers](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller.html): for `AuthController`
5. [Password storage](https://docs.spring.io/spring-security/reference/features/authentication/password-storage.html): why passwords are hashed with bcrypt
6. [Introduction to JWTs](https://www.jwt.io/introduction): for `TokenService`
7. [Interceptors](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-config/interceptors.html): for `RateLimiter` and `RateLimitConfig`
