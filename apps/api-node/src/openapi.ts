// The API's OpenAPI description. Swagger UI shows it at /api/docs.
import { ROLES } from "./roles.ts";

const json = (schema: object) => ({ "application/json": { schema } });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const error = (description: string) => ({ description, content: json(ref("Error")) });
const tokens = (description: string) => ({ description, content: json(ref("Tokens")) });
const user = (description: string) => ({ description, content: json(ref("User")) });
const idParameter = { name: "id", in: "path", required: true, schema: { type: "integer" } };
const bearer = [{ bearer: [] }];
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
        security: bearer,
        responses: {
          200: {
            description: "The logged-in user",
            content: json({
              type: "object",
              properties: {
                username: { type: "string" },
                role: ref("Role"),
                permissions: ref("Permissions"),
              },
            }),
          },
          401: error("Not logged in"),
        },
      },
    },
    "/api/roles": {
      get: {
        description: "Needs the permission users:change-role.",
        security: bearer,
        responses: {
          200: {
            description: "The roles that a user can be given",
            content: json({ type: "array", items: ref("Role") }),
          },
          401: error("Not logged in"),
          403: error("Not allowed"),
        },
      },
    },
    "/api/users": {
      get: {
        description: "Needs the permission users:list.",
        security: bearer,
        responses: {
          200: {
            description: "All users, by username",
            content: json({ type: "array", items: ref("User") }),
          },
          401: error("Not logged in"),
          403: error("Not allowed"),
        },
      },
    },
    "/api/users/{id}": {
      parameters: [idParameter],
      patch: {
        description: "Changes a user's role. Needs the permission users:change-role.",
        security: bearer,
        requestBody: {
          required: true,
          content: json({ type: "object", required: ["role"], properties: { role: ref("Role") } }),
        },
        responses: {
          200: user("The changed user"),
          400: error("Missing or unknown role"),
          401: error("Not logged in"),
          403: error("Not allowed"),
          404: error("User not found"),
          409: error("This is the last admin"),
        },
      },
      delete: {
        description: "Needs the permission users:delete.",
        security: bearer,
        responses: {
          200: { description: "User deleted" },
          401: error("Not logged in"),
          403: error("Not allowed"),
          404: error("User not found"),
          409: error("This is the last admin"),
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
        properties: {
          username: { type: "string" },
          role: ref("Role"),
          permissions: ref("Permissions"),
          accessToken: { type: "string" },
        },
      },
      Role: { type: "string", enum: ROLES },
      Permissions: { type: "array", items: { type: "string" }, example: ["users:list"] },
      User: {
        type: "object",
        properties: {
          id: { type: "integer" },
          username: { type: "string" },
          role: ref("Role"),
          createdAt: { type: "string", format: "date-time" },
        },
      },
      Error: { type: "object", properties: { error: { type: "string" } } },
    },
  },
};
