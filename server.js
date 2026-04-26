const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { DatabaseSync } = require("node:sqlite");

const root = __dirname;
const port = Number(process.env.PORT || 3000);
loadEnv(path.join(root, ".env"));
const db = new DatabaseSync(path.join(root, "prompt_gallery.sqlite"));
const sessions = new Map();

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml"
};

const seedPrompts = [
  ["Classic Comic-Style Art", "art", "Carlos", "Create a bold classic comic book panel with dynamic action, halftone shading, energetic perspective, expressive character pose, crisp ink outlines, and saturated retro colors.", gradientImage("#f7ca45", "#e64440", "COMIC"), 1],
  ["Plush Toy Anything", "character", "Carlos", "Transform the subject into a soft collectible plush toy photographed in a clean studio, tiny stitched details, rounded proportions, warm pastel backdrop, premium product lighting.", gradientImage("#f3d56e", "#f8f0bd", "PLUSH"), 1],
  ["Gravity Fashion Editorial", "fashion", "Carlos", "Design an airy high-fashion editorial image with floating fabric, confident model pose, French Riviera styling, glossy magazine composition, annotated garment callouts, soft blue background.", gradientImage("#87d9e8", "#d5f6ff", "MODE"), 1],
  ["Emotion Tag Script Generator", "product", "Alif", "Generate concise emotion tags and a ready-to-read voice script for a product launch, balancing excitement, trust, curiosity, and clear conversion intent.", "", 0],
  ["Glitch Effect Art", "art", "Carlos", "Create a high-impact glitch art composition with fragmented motion trails, cyan and orange digital distortion, clean negative space, and sharp modern poster energy.", gradientImage("#fbfbfb", "#0aa6b0", "GLITCH"), 1],
  ["Minimalist Fashion Studio Photoshoot", "fashion", "Carlos", "Produce a minimalist studio fashion photo with monochrome outfit styling, sculptural chair pose, seamless color backdrop, premium editorial lighting, and clean catalog framing.", gradientImage("#0e71d9", "#84bcff", "STUDIO"), 1]
];

initDb();

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const separator = trimmed.indexOf("=");
    if (separator === -1) continue;

    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^["']|["']$/g, "");
    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function gradientImage(start, end, label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="400" viewBox="0 0 760 400">
    <defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="1"><stop stop-color="${start}"/><stop offset="1" stop-color="${end}"/></linearGradient></defs>
    <rect width="760" height="400" rx="18" fill="url(#g)"/>
    <circle cx="620" cy="72" r="120" fill="rgba(255,255,255,.18)"/>
    <path d="M60 330 L260 64 L352 230 L466 112 L704 330 Z" fill="rgba(10,10,10,.24)"/>
    <text x="50%" y="53%" text-anchor="middle" font-size="76" font-family="Arial" font-weight="800" fill="rgba(255,255,255,.82)">${label}</text>
  </svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function initDb() {
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS prompts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      topic TEXT NOT NULL,
      author TEXT NOT NULL,
      prompt TEXT NOT NULL,
      image TEXT DEFAULT '',
      requires_image INTEGER NOT NULL DEFAULT 0,
      requires_self_image INTEGER NOT NULL DEFAULT 0,
      requires_cloth_image INTEGER NOT NULL DEFAULT 0,
      self_image_title TEXT NOT NULL DEFAULT '',
      cloth_image_title TEXT NOT NULL DEFAULT '',
      reference_image_count INTEGER NOT NULL DEFAULT 0,
      reference_image_titles TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_prompts (
      user_id INTEGER NOT NULL,
      prompt_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, prompt_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (prompt_id) REFERENCES prompts(id) ON DELETE CASCADE
    );
  `);

  const promptColumns = db.prepare("PRAGMA table_info(prompts)").all().map((column) => column.name);
  if (!promptColumns.includes("requires_image")) {
    db.exec("ALTER TABLE prompts ADD COLUMN requires_image INTEGER NOT NULL DEFAULT 0;");
  }
  if (!promptColumns.includes("requires_self_image")) {
    db.exec("ALTER TABLE prompts ADD COLUMN requires_self_image INTEGER NOT NULL DEFAULT 0;");
  }
  if (!promptColumns.includes("requires_cloth_image")) {
    db.exec("ALTER TABLE prompts ADD COLUMN requires_cloth_image INTEGER NOT NULL DEFAULT 0;");
  }
  if (!promptColumns.includes("self_image_title")) {
    db.exec("ALTER TABLE prompts ADD COLUMN self_image_title TEXT NOT NULL DEFAULT '';");
  }
  if (!promptColumns.includes("cloth_image_title")) {
    db.exec("ALTER TABLE prompts ADD COLUMN cloth_image_title TEXT NOT NULL DEFAULT '';");
  }
  if (!promptColumns.includes("reference_image_count")) {
    db.exec("ALTER TABLE prompts ADD COLUMN reference_image_count INTEGER NOT NULL DEFAULT 0;");
  }
  if (!promptColumns.includes("reference_image_titles")) {
    db.exec("ALTER TABLE prompts ADD COLUMN reference_image_titles TEXT NOT NULL DEFAULT '[]';");
  }
  db.exec(`
    UPDATE prompts
    SET requires_self_image = CASE WHEN requires_image = 1 THEN 1 ELSE requires_self_image END
    WHERE requires_image = 1 AND requires_self_image = 0 AND requires_cloth_image = 0;
  `);
  db.exec(`
    UPDATE prompts
    SET self_image_title = 'Your photo'
    WHERE requires_self_image = 1 AND TRIM(COALESCE(self_image_title, '')) = '';
  `);
  db.exec(`
    UPDATE prompts
    SET cloth_image_title = 'Reference image'
    WHERE requires_cloth_image = 1 AND TRIM(COALESCE(cloth_image_title, '')) = '';
  `);
  migrateReferenceTitles();

  const userColumns = db.prepare("PRAGMA table_info(users)").all().map((column) => column.name);
  if (!userColumns.includes("username")) {
    db.exec("ALTER TABLE users ADD COLUMN username TEXT;");
  }
  backfillUsernames();
  db.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique ON users(username);");

  const promptCount = db.prepare("SELECT COUNT(*) AS count FROM prompts").get().count;
  if (promptCount === 0) {
    const insert = db.prepare("INSERT INTO prompts (title, topic, author, prompt, image, requires_image) VALUES (?, ?, ?, ?, ?, ?)");
    for (const item of seedPrompts) insert.run(...item);
  }

  const admin = db.prepare("SELECT id FROM admins WHERE username = ?").get(ADMIN_USERNAME);
  if (!admin) {
    db.prepare("INSERT INTO admins (username, password_hash) VALUES (?, ?)").run(ADMIN_USERNAME, hashPassword(ADMIN_PASSWORD));
  } else {
    db.prepare("UPDATE admins SET password_hash = ? WHERE username = ?").run(hashPassword(ADMIN_PASSWORD), ADMIN_USERNAME);
  }
}

function normalizeUsername(username) {
  return String(username || "").trim().toLowerCase();
}

function validUsername(username) {
  return /^[a-z0-9_]{4,15}$/.test(username);
}

function backfillUsernames() {
  const users = db.prepare("SELECT id, email, username FROM users WHERE username IS NULL OR username = ''").all();
  const update = db.prepare("UPDATE users SET username = ? WHERE id = ?");
  for (const user of users) {
    const base = normalizeUsername(String(user.email).split("@")[0]).replace(/[^a-z0-9_]/g, "").slice(0, 12) || "user";
    let username = base.length >= 4 ? base : `${base}user`.slice(0, 12);
    let suffix = 1;
    while (db.prepare("SELECT id FROM users WHERE username = ? AND id != ?").get(username, user.id)) {
      const tail = String(suffix++);
      username = `${base.slice(0, Math.max(4, 15 - tail.length))}${tail}`.slice(0, 15);
    }
    update.run(username, user.id);
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 32, "sha256").toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expected] = String(stored).split(":");
  if (!salt || !expected) return false;
  const actual = hashPassword(password, salt).split(":")[1];
  return crypto.timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
}

function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || "").split(";").filter(Boolean).map((part) => {
    const [key, ...value] = part.trim().split("=");
    return [key, decodeURIComponent(value.join("="))];
  }));
}

function getSession(req) {
  const sid = parseCookies(req).sid;
  return sid ? sessions.get(sid) : null;
}

function createSession(res, data) {
  const sid = crypto.randomUUID();
  sessions.set(sid, data);
  res.setHeader("Set-Cookie", `sid=${encodeURIComponent(sid)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`);
}

function clearSession(req, res) {
  const sid = parseCookies(req).sid;
  if (sid) sessions.delete(sid);
  res.setHeader("Set-Cookie", "sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 15 * 1024 * 1024) {
        reject(new Error("Request body too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function sendFile(res, filePath) {
  fs.readFile(filePath, (error, data) => {
    if (error) return sendJson(res, 500, { error: "Server error" });
    res.writeHead(200, { "Content-Type": types[path.extname(filePath)] || "application/octet-stream" });
    res.end(data);
  });
}

function normalizeReferenceTitles(value) {
  const list = Array.isArray(value) ? value : [];
  return list
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .slice(0, 6);
}

function parseReferenceTitles(rawValue) {
  try {
    return normalizeReferenceTitles(JSON.parse(String(rawValue || "[]")));
  } catch {
    return [];
  }
}

function migrateReferenceTitles() {
  const rows = db.prepare(`
    SELECT id, requires_cloth_image AS requiresClothImage, cloth_image_title AS clothImageTitle,
      reference_image_count AS referenceImageCount, reference_image_titles AS referenceImageTitles
    FROM prompts
  `).all();
  const update = db.prepare("UPDATE prompts SET reference_image_count = ?, reference_image_titles = ? WHERE id = ?");

  for (const row of rows) {
    const existingTitles = parseReferenceTitles(row.referenceImageTitles);
    const fallbackTitle = String(row.clothImageTitle || "").trim() || "Reference image";
    const normalizedTitles = existingTitles.length
      ? existingTitles
      : row.requiresClothImage
        ? [fallbackTitle]
        : [];
    const count = normalizedTitles.length || (row.requiresClothImage ? Math.max(1, Number(row.referenceImageCount || 0)) : 0);
    const finalTitles = normalizedTitles.length ? normalizedTitles : Array.from({ length: count }, (_, index) => count === 1 ? fallbackTitle : `Reference image ${index + 1}`);
    update.run(finalTitles.length, JSON.stringify(finalTitles), row.id);
  }
}

function promptRows(userId = null) {
  return db.prepare(`
    SELECT p.id, p.title, p.topic, p.author, p.prompt, p.image,
      p.requires_image AS requiresImage,
      p.requires_self_image AS requiresSelfImage,
      p.requires_cloth_image AS requiresClothImage,
      p.reference_image_count AS referenceImageCount,
      p.reference_image_titles AS referenceImageTitles,
      p.created_at AS createdAt,
      CASE WHEN sp.prompt_id IS NULL THEN 0 ELSE 1 END AS saved
    FROM prompts p
    LEFT JOIN saved_prompts sp ON sp.prompt_id = p.id AND sp.user_id = ?
    ORDER BY p.id DESC
  `).all(userId || 0).map((row) => ({
    ...row,
    saved: Boolean(row.saved),
    requiresSelfImage: Boolean(row.requiresSelfImage),
    requiresClothImage: Boolean(row.requiresClothImage),
    referenceImageTitles: parseReferenceTitles(row.referenceImageTitles),
    referenceImageCount: Math.max(Number(row.referenceImageCount || 0), parseReferenceTitles(row.referenceImageTitles).length),
    requiresImage: Boolean(row.requiresSelfImage || row.requiresClothImage || row.requiresImage)
  }));
}

function requireRole(req, res, role) {
  const session = getSession(req);
  if (!session || session.role !== role) {
    sendJson(res, 401, { error: "Unauthorized" });
    return null;
  }
  return session;
}

async function handleApi(req, res, pathname) {
  try {
    if (req.method === "GET" && pathname === "/api/me") {
      const session = getSession(req);
      if (!session) {
        return sendJson(res, 200, { session: null });
      }
      if (session.role === "user" && session.userId) {
        const user = db.prepare("SELECT id, username, email FROM users WHERE id = ?").get(session.userId);
        if (!user) {
          clearSession(req, res);
          return sendJson(res, 200, { session: null });
        }
        const hydrated = { role: "user", userId: user.id, username: user.username, email: user.email };
        sessions.set(parseCookies(req).sid, hydrated);
        return sendJson(res, 200, { session: hydrated });
      }
      if (session.role === "admin" && session.adminId) {
        const admin = db.prepare("SELECT id, username FROM admins WHERE id = ?").get(session.adminId);
        if (!admin) {
          clearSession(req, res);
          return sendJson(res, 200, { session: null });
        }
        const hydrated = { role: "admin", adminId: admin.id, username: admin.username };
        sessions.set(parseCookies(req).sid, hydrated);
        return sendJson(res, 200, { session: hydrated });
      }
      return sendJson(res, 200, { session });
    }

    if (req.method === "POST" && pathname === "/api/logout") {
      clearSession(req, res);
      return sendJson(res, 200, { ok: true });
    }

    if (req.method === "POST" && pathname === "/api/user/register") {
      const body = await readJson(req);
      const email = String(body.email || "").trim().toLowerCase();
      const username = normalizeUsername(body.username);
      const password = String(body.password || "");
      if (!validUsername(username)) {
        return sendJson(res, 400, { error: "Username must be unique, 4-15 characters, and use only letters, numbers, or underscore." });
      }
      if (!email.includes("@") || password.length < 6) {
        return sendJson(res, 400, { error: "Use a valid email and a password with at least 6 characters." });
      }
      if (db.prepare("SELECT id FROM users WHERE username = ?").get(username)) {
        return sendJson(res, 409, { error: "This username is already taken." });
      }
      try {
        const result = db.prepare("INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)").run(username, email, hashPassword(password));
        createSession(res, { role: "user", userId: Number(result.lastInsertRowid), email, username });
        return sendJson(res, 200, { ok: true, email, username });
      } catch {
        return sendJson(res, 409, { error: "This email already has an account." });
      }
    }

    if (req.method === "POST" && pathname === "/api/user/login") {
      const body = await readJson(req);
      const email = String(body.email || "").trim().toLowerCase();
      const user = db.prepare("SELECT id, username, email, password_hash FROM users WHERE email = ?").get(email);
      if (!user || !verifyPassword(String(body.password || ""), user.password_hash)) {
        return sendJson(res, 401, { error: "Wrong email or password." });
      }
      createSession(res, { role: "user", userId: user.id, email: user.email, username: user.username });
      return sendJson(res, 200, { ok: true, email: user.email, username: user.username });
    }

    if (req.method === "POST" && pathname === "/api/admin/login") {
      const body = await readJson(req);
      const username = String(body.username || "").trim();
      const admin = db.prepare("SELECT id, username, password_hash FROM admins WHERE username = ?").get(username);
      if (!admin || !verifyPassword(String(body.password || ""), admin.password_hash)) {
        return sendJson(res, 401, { error: "Wrong username or password." });
      }
      createSession(res, { role: "admin", adminId: admin.id, username: admin.username });
      return sendJson(res, 200, { ok: true, username: admin.username });
    }

    if (req.method === "GET" && pathname === "/api/prompts") {
      const session = getSession(req);
      if (!session || !["user", "admin"].includes(session.role)) {
        return sendJson(res, 401, { error: "Unauthorized" });
      }
      return sendJson(res, 200, { prompts: promptRows(session.role === "user" ? session.userId : null) });
    }

    if (req.method === "POST" && pathname === "/api/prompts") {
      if (!requireRole(req, res, "admin")) return;
      const body = await readJson(req);
      const title = String(body.title || "").trim();
      const topic = String(body.topic || "art").trim();
      const prompt = String(body.prompt || "").trim();
      const image = String(body.image || "");
      const requiresSelfImage = body.requiresSelfImage ? 1 : 0;
      const requiresClothImage = body.requiresClothImage ? 1 : 0;
      const referenceImageCount = requiresClothImage ? Math.min(6, Math.max(1, Number(body.referenceImageCount || 1))) : 0;
      const referenceImageTitles = requiresClothImage
        ? normalizeReferenceTitles(body.referenceImageTitles).slice(0, referenceImageCount)
        : [];
      const requiresImage = requiresSelfImage || requiresClothImage ? 1 : 0;
      if (!title || !prompt) return sendJson(res, 400, { error: "Title and prompt are required." });
      if (requiresClothImage && referenceImageTitles.length !== referenceImageCount) {
        return sendJson(res, 400, { error: "Add a title for each reference image." });
      }
      db.prepare(`
        INSERT INTO prompts (
          title, topic, author, prompt, image, requires_image, requires_self_image, requires_cloth_image, self_image_title, cloth_image_title, reference_image_count, reference_image_titles
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        title,
        topic,
        "Admin",
        prompt,
        image,
        requiresImage,
        requiresSelfImage,
        requiresClothImage,
        "",
        requiresClothImage ? referenceImageTitles[0] || "" : "",
        referenceImageCount,
        JSON.stringify(referenceImageTitles)
      );
      return sendJson(res, 200, { prompts: promptRows() });
    }

    const promptMatch = pathname.match(/^\/api\/prompts\/(\d+)$/);
    if (req.method === "DELETE" && promptMatch) {
      if (!requireRole(req, res, "admin")) return;
      db.prepare("DELETE FROM prompts WHERE id = ?").run(Number(promptMatch[1]));
      return sendJson(res, 200, { prompts: promptRows() });
    }

    const savedMatch = pathname.match(/^\/api\/saved\/(\d+)$/);
    if (savedMatch && (req.method === "POST" || req.method === "DELETE")) {
      const session = requireRole(req, res, "user");
      if (!session) return;
      const promptId = Number(savedMatch[1]);
      if (req.method === "POST") {
        db.prepare("INSERT OR IGNORE INTO saved_prompts (user_id, prompt_id) VALUES (?, ?)").run(session.userId, promptId);
      } else {
        db.prepare("DELETE FROM saved_prompts WHERE user_id = ? AND prompt_id = ?").run(session.userId, promptId);
      }
      return sendJson(res, 200, { prompts: promptRows(session.userId) });
    }

    return sendJson(res, 404, { error: "Not found" });
  } catch (error) {
    return sendJson(res, 500, { error: error.message || "Server error" });
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const cleanPath = url.pathname === "/" ? "/user" : decodeURIComponent(url.pathname);

  if (cleanPath.startsWith("/api/")) {
    handleApi(req, res, cleanPath);
    return;
  }

  if (cleanPath === "/user" || cleanPath === "/admin") {
    sendFile(res, path.join(root, "index.html"));
    return;
  }

  const filePath = path.join(root, cleanPath.replace(/^\/+/, ""));
  if (!filePath.startsWith(root)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.stat(filePath, (error, stats) => {
    if (error || !stats.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Not found");
      return;
    }
    sendFile(res, filePath);
  });
});

server.listen(port, () => {
  console.log(`Image Prompt Gallery running at http://localhost:${port}/user`);
});
