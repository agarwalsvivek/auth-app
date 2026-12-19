// Stops dev:java and dev:node if the API port is taken. Without this, Nx would
// attach to an API that is already running instead of reporting an error.
import fs from "node:fs";
import net from "node:net";

// Nx loads the root .env for the APIs, so a PORT set there counts here too.
if (fs.existsSync(".env")) process.loadEnvFile(".env");
const port = process.env.PORT || 3000;

const server = net.createServer();
server.once("error", (err) => {
  console.error(`\nError: ${err.message}`);
  if (err.code === "EADDRINUSE") {
    console.error(
      `An API (Java or Node) is probably already running on port ${port}. Stop it, then run this again.\n`,
    );
  }
  process.exit(1);
});
server.listen(port, () => server.close());
