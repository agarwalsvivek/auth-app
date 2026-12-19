// Starts the server. The app itself is in src/app.ts.
import fs from "fs";
import https from "https";
import { app } from "./src/app.ts";
import { HTTPS_CERT, HTTPS_KEY, PORT } from "./src/config.ts";

// Local HTTPS: use mkcert-generated certs if present (see README). In production,
// TLS is expected to be terminated by the host/reverse proxy instead.
if (fs.existsSync(HTTPS_KEY) && fs.existsSync(HTTPS_CERT)) {
  https
    .createServer({ key: fs.readFileSync(HTTPS_KEY), cert: fs.readFileSync(HTTPS_CERT) }, app)
    .listen(PORT, () => console.log(`Listening on https://localhost:${PORT}`));
} else {
  app.listen(PORT, () => console.log(`Listening on http://localhost:${PORT}`));
}
