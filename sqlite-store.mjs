import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import dedicationData from "./dedication-data.js";

const { nameKey } = dedicationData;
const databasePath = resolve(process.env.RAMEN_DB_PATH || fileURLToPath(new URL("./data/dedications.sqlite", import.meta.url)));
await mkdir(dirname(databasePath), { recursive: true });
const db = new DatabaseSync(databasePath);
db.exec(`
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS dedications (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    note TEXT NOT NULL,
    trackId TEXT NOT NULL,
    sentAt TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS dedications_by_name ON dedications (name_key, sentAt);
`);

const insert = db.prepare(`INSERT INTO dedications (id, name, name_key, title, artist, note, trackId, sentAt)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`);
const byId = db.prepare("SELECT id, name, title, artist, note, trackId, sentAt FROM dedications WHERE id = ?");
const byName = db.prepare(`
  SELECT id, name, title, artist, substr(note, 1, 181) AS note, trackId, sentAt
  FROM dedications WHERE name_key = ? ORDER BY sentAt DESC, id DESC
`);
export default {
  firstRecipient: () => db.prepare("SELECT name FROM dedications ORDER BY sentAt, id LIMIT 1").get(),
  byId: id => byId.get(id),
  byName: name => byName.all(name),
  insert({ id, name, title, artist, note, trackId, sentAt }) {
    return insert.run(id, name, nameKey(name), title, artist, note, trackId, sentAt).changes;
  }
};
