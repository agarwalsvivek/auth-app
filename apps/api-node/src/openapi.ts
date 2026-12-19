// The API's OpenAPI description. Swagger UI shows it at /api/docs.
const json = (schema: object) => ({ "application/json": { schema } });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const error = (description: string) => ({ description, content: json(ref("Error")) });
const tokens = (description: string) => ({ description, content: json(ref("Tokens")) });
const credentials = { required: true, content: json(ref("Credentials")) };

export const openapi = {
  openapi: "3.0.3",
  info: { title: "Auth API", version: "1.0.0" },
  paths: {
    "/api/register": {
      post: {
        requestBody: credentials,
        responses: {
          201: tokens("Account created"),
          400: error("Missing or invalid username or password"),
          409: error("Username already taken"),
          429: error("Too many sign-up attempts"),
        },
      },
    },
    "/api/login": {
      post: {
        requestBody: credentials,
        responses: {
          200: tokens("Logged in"),
          401: error("Invalid username or password"),
          429: error("Too many failed logins"),
        },
      },
    },
    "/api/refresh": {
      post: {
        description: "Uses the refresh_token cookie, which the browser sends by itself.",
        responses: { 200: tokens("New tokens"), 401: error("Not logged in") },
      },
    },
    "/api/logout": { post: { responses: { 200: { description: "Logged out" } } } },
    "/api/me": {
      get: {
        security: [{ bearer: [] }],
        responses: {
          200: {
            description: "The logged-in user",
            content: json({ type: "object", properties: { username: { type: "string" } } }),
          },
          401: error("Not logged in"),
        },
      },
    },
  },
  components: {
    securitySchemes: { bearer: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
    schemas: {
      Credentials: {
        type: "object",
        required: ["username", "password"],
        properties: {
          username: { type: "string" },
          password: { type: "string", minLength: 5 },
        },
      },
      Tokens: {
        type: "object",
        properties: { username: { type: "string" }, accessToken: { type: "string" } },
      },
      Error: { type: "object", properties: { error: { type: "string" } } },
    },
  },
};
