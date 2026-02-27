console.log("[Server] server.ts is being executed...");
import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import multer from "multer";

dotenv.config();

const uploadDir = path.resolve("uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({ storage });

const db = new Database("office_map.db");

// Initialize database
db.exec(`
  CREATE TABLE IF NOT EXISTS floors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    sort_order INTEGER DEFAULT 0,
    background_url TEXT,
    background_x REAL DEFAULT 0,
    background_y REAL DEFAULT 0,
    background_scale REAL DEFAULT 1,
    is_published INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS map_elements (
    id TEXT PRIMARY KEY,
    floor_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    data TEXT NOT NULL,
    FOREIGN KEY (floor_id) REFERENCES floors(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS object_configs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'sheet',
    enabled INTEGER DEFAULT 1,
    mappings TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    is_admin INTEGER DEFAULT 0,
    is_user INTEGER DEFAULT 0,
    last_login TEXT
  );
`);

// Migration: Add background transformation columns to floors if they don't exist
try {
  db.prepare("SELECT background_x FROM floors LIMIT 1").get();
} catch (e) {
  console.log("[DB] Adding background transformation columns to floors table...");
  db.prepare("ALTER TABLE floors ADD COLUMN background_x REAL DEFAULT 0").run();
  db.prepare("ALTER TABLE floors ADD COLUMN background_y REAL DEFAULT 0").run();
  db.prepare("ALTER TABLE floors ADD COLUMN background_scale REAL DEFAULT 1").run();
}

try {
  db.prepare("SELECT is_published FROM floors LIMIT 1").get();
} catch (e) {
  console.log("[DB] Adding is_published column to floors table...");
  db.prepare("ALTER TABLE floors ADD COLUMN is_published INTEGER DEFAULT 1").run();
}

try {
  db.prepare("SELECT type FROM object_configs LIMIT 1").get();
} catch (e) {
  console.log("[DB] Migrating object_configs table...");
  db.exec(`
    CREATE TABLE IF NOT EXISTS object_configs_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'sheet',
      enabled INTEGER DEFAULT 1,
      mappings TEXT NOT NULL
    );
    INSERT INTO object_configs_new (id, name, type, enabled, mappings)
    SELECT id, name, 'sheet', 1, '[]' FROM object_configs;
    DROP TABLE object_configs;
    ALTER TABLE object_configs_new RENAME TO object_configs;
  `);
}

console.log("[DB] Database initialized successfully");

// Default settings initialization
const defaultSettings = {
  system_enabled: "true",
  ip_whitelist_enabled: "false",
  ip_whitelist: "[]",
  ip_blacklist: "[]",
  is_private: "false",
  site_title: "OfficeMap",
  site_subtitle: "Interactive Workspace",
  theme_colors: JSON.stringify({
    primary: "#10b981",
    text: "#1c1917",
    secondaryText: "#78716c",
    icon: "#78716c",
    background: "#f5f5f4",
    menuItem: "#ffffff"
  })
};

Object.entries(defaultSettings).forEach(([key, value]) => {
  const exists = db.prepare("SELECT 1 FROM settings WHERE key = ?").get(key);
  if (!exists) {
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(key, value);
  }
});

async function startServer() {
  const app = express();
  const PORT = 3000;

  console.log(`[Server] Environment: ${process.env.NODE_ENV || 'development'}`);
  
  // Test DB connection
  try {
    const test = db.prepare("SELECT 1").get();
    console.log("[Server] Database connection test successful");
  } catch (e) {
    console.error("[Server] Database connection test failed:", e);
  }

  app.use(express.json());
  app.use("/uploads", express.static("uploads"));

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // IP Filter Middleware
  app.use((req, res, next) => {
    // Skip IP check for static files and health check
    if (req.path.startsWith('/uploads') || req.path === '/api/health') return next();

    const clientIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    const ip = Array.isArray(clientIp) ? clientIp[0] : clientIp?.split(',')[0].trim();

    // Get settings
    const whitelistEnabled = db.prepare("SELECT value FROM settings WHERE key = 'ip_whitelist_enabled'").get() as { value: string } | undefined;
    const whitelist = db.prepare("SELECT value FROM settings WHERE key = 'ip_whitelist'").get() as { value: string } | undefined;
    const blacklist = db.prepare("SELECT value FROM settings WHERE key = 'ip_blacklist'").get() as { value: string } | undefined;
    const systemEnabled = db.prepare("SELECT value FROM settings WHERE key = 'system_enabled'").get() as { value: string } | undefined;
    const isPrivate = db.prepare("SELECT value FROM settings WHERE key = 'is_private'").get() as { value: string } | undefined;

    const blacklistedIps = JSON.parse(blacklist?.value || "[]");
    const whitelistedIps = JSON.parse(whitelist?.value || "[]");

    // Helper to check if IP matches
    const isIpMatch = (ip: string, pattern: string) => {
      if (pattern.includes('*')) {
        const regex = new RegExp('^' + pattern.replace(/\./g, '\\.').replace(/\*/g, '.*') + '$');
        return regex.test(ip);
      }
      return ip === pattern;
    };

    if (ip) {
      if (blacklistedIps.some((p: string) => isIpMatch(ip, p))) {
        return res.status(403).send("Access Denied (Blacklisted)");
      }

      if (whitelistEnabled?.value === 'true' && whitelistedIps.length > 0) {
        if (!whitelistedIps.some((p: string) => isIpMatch(ip, p))) {
          return res.status(403).send("Access Denied (Not Whitelisted)");
        }
      }
    }

    // Check system status for non-admin routes
    // We allow /api/settings/public, /api/verify-password, and auth routes
    const isPublicRoute = req.path === '/api/settings/public' || 
                         req.path === '/api/verify-password' || 
                         req.path.startsWith('/api/auth');
    
    // We check if the request has admin password header
    const isAdmin = (req.headers['x-admin-password'] as string || "").trim() !== "";

    if (!isPublicRoute && !isAdmin) {
      if (systemEnabled?.value === 'false') {
        return res.status(503).json({ error: "System Disabled" });
      }
      // Note: isPrivate is mostly handled on frontend, but we could enforce it here too
      // if we had a session/token system. For now, systemEnabled is the main one.
    }

    next();
  });

  // Auth middleware for admin routes
  const adminAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const password = (req.headers['x-admin-password'] as string || "").trim();
    
    // Check DB for password first
    const dbPasswordRow = db.prepare("SELECT value FROM settings WHERE key = 'admin_password'").get() as { value: string } | undefined;
    const expectedPassword = (dbPasswordRow?.value || process.env.ADMIN_PASSWORD || "admin").trim();
    
    if (password === expectedPassword) {
      next();
    } else {
      console.log(`[Auth] Unauthorized attempt with password: "${password}"`);
      res.status(401).json({ error: "Unauthorized" });
    }
  };

  // Backup & Restore
  app.get("/api/backup/export", adminAuth, (req, res) => {
    try {
      const floors = db.prepare("SELECT * FROM floors").all();
      const mapElements = db.prepare("SELECT * FROM map_elements").all();
      const objectConfigs = db.prepare("SELECT * FROM object_configs").all();
      const settings = db.prepare("SELECT * FROM settings").all();
      const users = db.prepare("SELECT * FROM users").all();

      const backupData = {
        version: "1.0",
        timestamp: new Date().toISOString(),
        data: {
          floors,
          mapElements,
          objectConfigs,
          settings,
          users
        }
      };

      res.json(backupData);
    } catch (error) {
      console.error("[Backup] Export failed:", error);
      res.status(500).json({ error: "Export failed" });
    }
  });

  app.post("/api/backup/import", adminAuth, (req, res) => {
    const { data } = req.body;
    if (!data) return res.status(400).json({ error: "No data provided" });

    const transaction = db.transaction(() => {
      // Clear existing data
      db.prepare("DELETE FROM map_elements").run();
      db.prepare("DELETE FROM floors").run();
      db.prepare("DELETE FROM object_configs").run();
      db.prepare("DELETE FROM settings").run();
      db.prepare("DELETE FROM users").run();

      // Restore floors
      if (data.floors) {
        const insertFloor = db.prepare("INSERT INTO floors (id, name, sort_order, background_url, background_x, background_y, background_scale, is_published) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
        data.floors.forEach((f: any) => insertFloor.run(f.id, f.name, f.sort_order, f.background_url, f.background_x, f.background_y, f.background_scale, f.is_published));
      }

      // Restore map elements
      if (data.mapElements) {
        const insertElement = db.prepare("INSERT INTO map_elements (id, floor_id, type, data) VALUES (?, ?, ?, ?)");
        data.mapElements.forEach((e: any) => insertElement.run(e.id, e.floor_id, e.type, e.data));
      }

      // Restore object configs
      if (data.objectConfigs) {
        const insertConfig = db.prepare("INSERT INTO object_configs (id, name, type, enabled, mappings) VALUES (?, ?, ?, ?, ?)");
        data.objectConfigs.forEach((c: any) => insertConfig.run(c.id, c.name, c.type, c.enabled, c.mappings));
      }

      // Restore settings
      if (data.settings) {
        const insertSetting = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)");
        data.settings.forEach((s: any) => insertSetting.run(s.key, s.value));
      }

      // Restore users
      if (data.users) {
        const insertUser = db.prepare("INSERT INTO users (id, email, is_admin, is_user, last_login) VALUES (?, ?, ?, ?, ?)");
        data.users.forEach((u: any) => insertUser.run(u.id, u.email, u.is_admin, u.is_user, u.last_login));
      }
    });

    try {
      transaction();
      res.json({ status: "ok" });
    } catch (error) {
      console.error("[Backup] Import failed:", error);
      res.status(500).json({ error: "Import failed" });
    }
  });

  // API Routes
  app.get("/api/floors", (req, res) => {
    const floors = db.prepare("SELECT * FROM floors ORDER BY sort_order ASC").all();
    res.json(floors);
  });

  app.post("/api/floors", adminAuth, upload.single('background'), (req: any, res) => {
    const { name, is_published } = req.body;
    const backgroundUrl = req.file ? `/uploads/${req.file.filename}` : null;
    const published = is_published === 'false' ? 0 : 1;
    const result = db.prepare("INSERT INTO floors (name, sort_order, background_url, is_published) VALUES (?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM floors), ?, ?)").run(name, backgroundUrl, published);
    res.json({ id: result.lastInsertRowid, background_url: backgroundUrl });
  });

  app.put("/api/floors/:id", adminAuth, upload.single('background'), (req: any, res) => {
    const { name, background_x, background_y, background_scale, is_published } = req.body;
    const floorId = req.params.id;
    const published = is_published === 'false' ? 0 : 1;
    
    if (req.file) {
      const backgroundUrl = `/uploads/${req.file.filename}`;
      db.prepare("UPDATE floors SET name = ?, background_url = ?, background_x = ?, background_y = ?, background_scale = ?, is_published = ? WHERE id = ?").run(
        name, backgroundUrl, background_x || 0, background_y || 0, background_scale || 1, published, floorId
      );
      res.json({ success: true, background_url: backgroundUrl });
    } else {
      db.prepare("UPDATE floors SET name = ?, background_x = ?, background_y = ?, background_scale = ?, is_published = ? WHERE id = ?").run(
        name, background_x || 0, background_y || 0, background_scale || 1, published, floorId
      );
      res.json({ success: true });
    }
  });

  app.delete("/api/floors/:id", adminAuth, (req, res) => {
    db.prepare("DELETE FROM floors WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.get("/api/floors/:floorId/elements", (req, res) => {
    const elements = db.prepare("SELECT * FROM map_elements WHERE floor_id = ?").all(req.params.floorId);
    res.json(elements.map((el: any) => ({ ...el, data: JSON.parse(el.data) })));
  });

  app.post("/api/floors/:floorId/elements", adminAuth, (req, res) => {
    const { elements } = req.body; // Array of elements
    const floorId = req.params.floorId;

    const deleteStmt = db.prepare("DELETE FROM map_elements WHERE floor_id = ?");
    const insertStmt = db.prepare("INSERT INTO map_elements (id, floor_id, type, data) VALUES (?, ?, ?, ?)");

    const transaction = db.transaction((elements: any[]) => {
      deleteStmt.run(floorId);
      for (const el of elements) {
        insertStmt.run(el.id, floorId, el.type, JSON.stringify(el.data));
      }
    });

    transaction(elements);
    res.json({ success: true });
  });

  app.get("/api/object-configs", (req, res) => {
    const configs = db.prepare("SELECT * FROM object_configs").all();
    res.json(configs.map((c: any) => ({ 
      ...c, 
      enabled: c.enabled !== 0,
      mappings: JSON.parse(c.mappings) 
    })));
  });

  app.post("/api/object-configs", adminAuth, (req, res) => {
    const { name, type, enabled, mappings } = req.body;
    const result = db.prepare("INSERT INTO object_configs (name, type, enabled, mappings) VALUES (?, ?, ?, ?)").run(
      name, type, enabled ? 1 : 0, JSON.stringify(mappings)
    );
    res.json({ id: result.lastInsertRowid });
  });

  app.put("/api/object-configs/:id", adminAuth, (req, res) => {
    const { name, type, enabled, mappings } = req.body;
    db.prepare("UPDATE object_configs SET name = ?, type = ?, enabled = ?, mappings = ? WHERE id = ?").run(
      name, type, enabled ? 1 : 0, JSON.stringify(mappings), req.params.id
    );
    res.json({ success: true });
  });

  app.delete("/api/object-configs/:id", adminAuth, (req, res) => {
    db.prepare("DELETE FROM object_configs WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.post("/api/upload", adminAuth, upload.single('file'), (req: any, res) => {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    res.json({ url: `/uploads/${req.file.filename}` });
  });

  // Proxy for Google Sheets (to avoid CORS and hide API key)
  app.get("/api/sheets-data", async (req, res) => {
    const { spreadsheetId, range } = req.query;
    
    // Check for OAuth tokens first
    const dbTokensRow = db.prepare("SELECT value FROM settings WHERE key = 'google_oauth_tokens'").get() as { value: string } | undefined;
    let tokens = dbTokensRow ? JSON.parse(dbTokensRow.value) : null;

    if (tokens && tokens.access_token) {
      try {
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}`;
        console.log(`[Sheets Proxy] Fetching with OAuth: ${url}`);
        
        let response = await fetch(url, {
          headers: { 'Authorization': `Bearer ${tokens.access_token}` }
        });

        // If unauthorized, try to refresh
        if (response.status === 401 && tokens.refresh_token) {
          console.log("[Sheets Proxy] Token expired, attempting refresh...");
          const clientIdRow = db.prepare("SELECT value FROM settings WHERE key = 'google_oauth_client_id'").get() as { value: string } | undefined;
          const clientSecretRow = db.prepare("SELECT value FROM settings WHERE key = 'google_oauth_client_secret'").get() as { value: string } | undefined;
          
          if (clientIdRow && clientSecretRow) {
            const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                client_id: clientIdRow.value,
                client_secret: clientSecretRow.value,
                refresh_token: tokens.refresh_token,
                grant_type: 'refresh_token',
              }),
            });
            
            const newTokens = await refreshRes.json();
            if (newTokens.access_token) {
              tokens = { ...tokens, ...newTokens };
              db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run('google_oauth_tokens', JSON.stringify(tokens));
              
              // Retry with new token
              response = await fetch(url, {
                headers: { 'Authorization': `Bearer ${tokens.access_token}` }
              });
            }
          }
        }

        const data = await response.json();
        if (data.error) {
          console.error("[Sheets Proxy] API Error:", data.error);
        }
        return res.json(data);
      } catch (error) {
        console.error("[Sheets Proxy] Fetch error:", error);
        return res.status(500).json({ error: "Failed to fetch sheets data" });
      }
    }

    // Fallback to API key if no OAuth
    const dbApiKeyRow = db.prepare("SELECT value FROM settings WHERE key = 'google_api_key'").get() as { value: string } | undefined;
    const apiKey = dbApiKeyRow?.value || process.env.GOOGLE_API_KEY;

    if (!apiKey) {
      console.error("[Sheets Proxy] Google API Key or OAuth not configured");
      return res.status(500).json({ error: "Google API Key or OAuth not configured" });
    }

    try {
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?key=${apiKey}`;
      console.log(`[Sheets Proxy] Fetching with API Key: ${url.replace(apiKey, 'REDACTED')}`);
      const response = await fetch(url);
      const data = await response.json();
      if (data.error) {
        console.error("[Sheets Proxy] API Error:", data.error);
      }
      res.json(data);
    } catch (error) {
      console.error("[Sheets Proxy] Fetch error:", error);
      res.status(500).json({ error: "Failed to fetch sheets data" });
    }
  });

  app.post("/api/verify-password", (req, res) => {
    const password = (req.body.password || "").trim();
    const dbPasswordRow = db.prepare("SELECT value FROM settings WHERE key = 'admin_password'").get() as { value: string } | undefined;
    const expectedPassword = (dbPasswordRow?.value || process.env.ADMIN_PASSWORD || "admin").trim();
    
    if (password === expectedPassword) {
      res.json({ success: true, isAdmin: true, isUser: true });
    } else {
      console.log(`[Auth] Password verification failed. Expected: "${expectedPassword}", Got: "${password}"`);
      res.status(401).json({ success: false });
    }
  });

  // User Management Routes
  app.get("/api/users", adminAuth, (req, res) => {
    const users = db.prepare("SELECT * FROM users").all();
    res.json(users.map((u: any) => ({
      ...u,
      isAdmin: u.is_admin === 1,
      isUser: u.is_user === 1,
      lastLogin: u.last_login
    })));
  });

  app.post("/api/users", adminAuth, (req, res) => {
    const { email, isAdmin, isUser } = req.body;
    try {
      const result = db.prepare("INSERT INTO users (email, is_admin, is_user) VALUES (?, ?, ?)").run(
        email, isAdmin ? 1 : 0, isUser ? 1 : 0
      );
      res.json({ id: result.lastInsertRowid });
    } catch (e) {
      res.status(400).json({ error: "User already exists" });
    }
  });

  app.put("/api/users/:id", adminAuth, (req, res) => {
    const { email, isAdmin, isUser } = req.body;
    db.prepare("UPDATE users SET email = ?, is_admin = ?, is_user = ? WHERE id = ?").run(
      email, isAdmin ? 1 : 0, isUser ? 1 : 0, req.params.id
    );
    res.json({ success: true });
  });

  app.delete("/api/users/:id", adminAuth, (req, res) => {
    db.prepare("DELETE FROM users WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Public Settings Route
  app.get("/api/settings/public", (req, res) => {
    const keys = [
      'system_enabled', 'is_private', 'site_title', 'site_subtitle', 
      'theme_colors', 'logo_url', 'google_oauth_client_id'
    ];
    const settings = db.prepare(`SELECT * FROM settings WHERE key IN (${keys.map(() => '?').join(',')})`).all(...keys) as { key: string, value: string }[];
    const result: Record<string, any> = {};
    settings.forEach(s => {
      result[s.key] = s.value;
    });
    res.json(result);
  });

  // Settings Routes
  app.get("/api/settings", adminAuth, (req, res) => {
    const settings = db.prepare("SELECT * FROM settings").all() as { key: string, value: string }[];
    const result: Record<string, any> = {};
    settings.forEach(s => {
      // Don't send password back
      if (s.key !== 'admin_password') {
        if (s.key === 'google_oauth_tokens') {
          result[s.key] = s.value ? JSON.parse(s.value) : null;
        } else {
          result[s.key] = s.value;
        }
      }
    });
    res.json(result);
  });

  app.post("/api/settings", adminAuth, (req, res) => {
    const { key, value } = req.body;
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(key, value);
    res.json({ success: true });
  });

  // Google OAuth2 Routes
  const getRedirectUri = (req: express.Request) => {
    const host = req.get('host');
    const protocol = host?.includes('localhost') ? 'http' : 'https';
    return `${protocol}://${host}/api/auth/google/callback`;
  };

  app.get("/api/auth/google/url", (req, res) => {
    const clientIdRow = db.prepare("SELECT value FROM settings WHERE key = 'google_oauth_client_id'").get() as { value: string } | undefined;
    if (!clientIdRow) {
      return res.status(400).json({ error: "Google Client ID not configured" });
    }

    const redirectUri = getRedirectUri(req);
    const params = new URLSearchParams({
      client_id: clientIdRow.value,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile',
      access_type: 'offline',
      prompt: 'consent',
    });

    res.json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${params}` });
  });

  app.get("/api/auth/google/callback", async (req, res) => {
    const { code } = req.query;
    if (!code) return res.status(400).send("No code provided");

    const clientIdRow = db.prepare("SELECT value FROM settings WHERE key = 'google_oauth_client_id'").get() as { value: string } | undefined;
    const clientSecretRow = db.prepare("SELECT value FROM settings WHERE key = 'google_oauth_client_secret'").get() as { value: string } | undefined;

    if (!clientIdRow || !clientSecretRow) {
      return res.status(500).send("OAuth not configured");
    }

    const redirectUri = getRedirectUri(req);

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: code as string,
          client_id: clientIdRow.value,
          client_secret: clientSecretRow.value,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });

      const tokens = await tokenRes.json();
      if (tokens.error) {
        return res.status(500).send(`Token exchange error: ${tokens.error_description || tokens.error}`);
      }

      // Get user info from Google
      const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { 'Authorization': `Bearer ${tokens.access_token}` }
      });
      const googleUser = await userRes.json();
      const email = googleUser.email;

      // Check if user exists in our DB
      const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
      
      if (!user) {
        return res.status(401).send(`
          <html>
            <body>
              <script>
                if (window.opener) {
                  window.opener.postMessage({ type: 'OAUTH_AUTH_ERROR', error: 'User not found in authorized list' }, '*');
                  window.close();
                } else {
                  window.location.href = '/?error=unauthorized';
                }
              </script>
              <p>Unauthorized. Your email ${email} is not in the authorized list.</p>
            </body>
          </html>
        `);
      }

      // Update last login
      db.prepare("UPDATE users SET last_login = ? WHERE id = ?").run(new Date().toISOString(), user.id);
      db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run('google_oauth_tokens', JSON.stringify(tokens));

      res.send(`
        <html>
          <body>
            <script>
              if (window.opener) {
                window.opener.postMessage({ 
                  type: 'OAUTH_AUTH_SUCCESS', 
                  user: { 
                    email: '${email}', 
                    isAdmin: ${user.is_admin === 1}, 
                    isUser: ${user.is_user === 1} 
                  } 
                }, '*');
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>Authentication successful. This window should close automatically.</p>
          </body>
        </html>
      `);
    } catch (error) {
      console.error("OAuth callback error:", error);
      res.status(500).send("Internal Server Error");
    }
  });

  // Vite middleware for development
  const isProd = process.env.NODE_ENV === "production" || fs.existsSync(path.resolve("dist"));
  
  if (!isProd) {
    console.log("[Server] Using Vite middleware (Development mode)");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("[Server] Serving static files from dist (Production mode)");
    app.use(express.static("dist"));
    app.get("*", (req, res) => {
      const indexPath = path.resolve("dist/index.html");
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send("Production build not found. Please run build.");
      }
    });
  }

  console.log(`[Server] Starting on port ${PORT}...`);
  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Server] Running on http://localhost:${PORT}`);
  }).on('error', (err: any) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[Server] Port ${PORT} is already in use. Please wait or restart.`);
    } else {
      console.error("[Server] Listen error:", err);
    }
  });
}

console.log("[Server] Initializing...");
startServer().catch(err => {
  console.error("[Server] Failed to start:", err);
});
