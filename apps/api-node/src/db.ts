// Opens the SQLite database, which api-java uses too, and creates its tables.
import fs from "fs";
import { DatabaseSync } from "node:sqlite";
import { DB_PATH, DB_SCHEMA } from "./config.ts";

// If another process is writing, wait up to 3 seconds instead of failing at once.
export const db = new DatabaseSync(DB_PATH, { timeout: 3000 });
db.exec(fs.readFileSync(DB_SCHEMA, "utf8"));
