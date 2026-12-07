import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import dedicationData from "./dedication-data.js";

const { ID_PATTERN, LIMITS, nameKey, validateDedication } = dedicationData;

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
const staticTypes = new Map([
  ["index.html", "text/html; charset=utf-8"],
  ["songs.html", "text/html; charset=utf-8"],
  ["style.css", "text/css; charset=utf-8"],
  ["songs.js", "text/javascript; charset=utf-8"],
  ["dedication-data.js", "text/javascript; charset=utf-8"],
  ["favicon.svg", "image/svg+xml"],
  ["favicon-32.png", "image/png"],
  ["apple-touch-icon.png", "image/png"],
  ["og-image.png", "image/png"],
]);

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

async function save(request, response) {
  if (request.headers["content-type"]?.split(";")[0] !== "application/json") {
    return json(response, 415, { error: "Send a JSON dedication." });
  }
  const chunks = [];
  let size = 0;
  let input;
  try {
    for await (const chunk of request.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > 12_000) {
        request.resume();
        return json(response, 413, { error: "This dedication is too large." });
      }
      chunks.push(chunk);
    }
    input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return json(response, 400, { error: "The dedication could not be read." });
  }
  const { value, error } = validateDedication(input);
  if (error) return json(response, 400, { error });

  const { name, title, artist, note, trackId } = value;
  if (input.id !== undefined && (typeof input.id !== "string" || !ID_PATTERN.test(input.id))) {
    return json(response, 400, { error: "The note identifier is invalid." });
  }
  const id = input.id ?? randomBytes(16).toString("hex");
  const sentAt = new Date().toISOString();
  const result = insert.run(id, name, nameKey(name), title, artist, note, trackId, sentAt);
  if (!result.changes) {
    const existing = byId.get(id);
    const matches = Object.entries(value).every(([key, field]) => existing[key] === field);
    return matches
      ? json(response, 200, { id })
      : json(response, 409, { error: "This note identifier is already in use." });
  }
  return json(response, 201, { id });
}

async function handle(request, response) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  const url = new URL(request.url, "http://localhost");
  const { pathname, searchParams } = url;
  if (pathname === "/api/dedications") {
    if (request.method === "POST") return save(request, response);
    if (request.method !== "GET") {
      response.setHeader("Allow", "GET, POST");
      return json(response, 405, { error: "Method not allowed." });
    }
    const id = searchParams.get("id");
    if (id !== null) {
      const letter = ID_PATTERN.test(id) && byId.get(id);
      return letter ? json(response, 200, letter) : json(response, 404, { error: "This song note could not be found." });
    }
    const name = nameKey(searchParams.get("name") ?? "");
    const notes = name && name.length <= LIMITS.name * 3 ? byName.all(name) : [];
    return json(response, 200, { notes });
  }

  const file = pathname === "/" ? "index.html" : pathname.slice(1);
  if (!staticTypes.has(file)) return json(response, 404, { error: "Page not found." });
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.setHeader("Allow", "GET, HEAD");
    return json(response, 405, { error: "Method not allowed." });
  }
  const body = await readFile(new URL(file, import.meta.url));
  response.writeHead(200, { "Content-Type": staticTypes.get(file), "Content-Length": body.length });
  response.end(request.method === "HEAD" ? undefined : body);
}

const server = createServer((request, response) => {
  handle(request, response).catch((error) => {
    console.error(error);
    if (!response.headersSent) json(response, 500, { error: "The song note service is unavailable. Try again shortly." });
    else response.destroy();
  });
});
server.listen(Number(process.env.PORT ?? 3000), process.env.HOST || "127.0.0.1", () => {
  const { address, port, family } = server.address();
  console.log(`Ramen is running at http://${family === "IPv6" ? `[${address}]` : address}:${port}`);
});
