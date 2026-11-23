console.log("[Server] server.ts is being executed...");
import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import multer from "multer";
import crypto from "crypto";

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

const dbPath = process.env.DB_PATH || "office_map.db";
const db = new Database(dbPath);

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
    center_x REAL DEFAULT 0,
    center_y REAL DEFAULT 0,
    is_published INTEGER DEFAULT 1,
    last_updated TEXT
  );

  CREATE TABLE IF NOT EXISTS map_elements (
    id TEXT PRIMARY KEY,
    floor_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    data TEXT NOT NULL,
    FOREIGN KEY (floor_id) REFERENCES floors(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS map_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    floor_id INTEGER NOT NULL,
    data TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    FOREIGN KEY (floor_id) REFERENCES floors(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    user_email TEXT,
    action TEXT NOT NULL,
    details TEXT,
    timestamp TEXT NOT NULL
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
    is_editor INTEGER DEFAULT 0,
    last_login TEXT
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER,
    created_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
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
  db.prepare("SELECT center_x FROM floors LIMIT 1").get();
} catch (e) {
  console.log("[DB] Adding center_x and center_y columns to floors table...");
  db.prepare("ALTER TABLE floors ADD COLUMN center_x REAL DEFAULT 0").run();
  db.prepare("ALTER TABLE floors ADD COLUMN center_y REAL DEFAULT 0").run();
}

try {
  db.prepare("SELECT version_name FROM map_history LIMIT 1").get();
} catch (e) {
  console.log("[DB] Adding version_name column to map_history table...");
  db.prepare("ALTER TABLE map_history ADD COLUMN version_name TEXT").run();
}

try {
  db.prepare("SELECT is_published FROM floors LIMIT 1").get();
} catch (e) {
  console.log("[DB] Adding is_published column to floors table...");
  db.prepare("ALTER TABLE floors ADD COLUMN is_published INTEGER DEFAULT 1").run();
}

try {
  db.prepare("SELECT password FROM users LIMIT 1").get();
} catch (e) {
  console.log("[DB] Adding password column to users table...");
  db.prepare("ALTER TABLE users ADD COLUMN password TEXT").run();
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

try {
  db.prepare("SELECT is_editor FROM users LIMIT 1").get();
} catch (e) {
  console.log("[DB] Adding is_editor column to users table...");
  db.prepare("ALTER TABLE users ADD COLUMN is_editor INTEGER DEFAULT 0").run();
}

try {
  db.prepare("SELECT last_updated FROM floors LIMIT 1").get();
} catch (e) {
  console.log("[DB] Adding last_updated column to floors table...");
  db.prepare("ALTER TABLE floors ADD COLUMN last_updated TEXT").run();
}

console.log("[DB] Database initialized successfully");

// Helper for logging
function logAction(userId: number | null, userEmail: string | null, action: string, details: string) {
  try {
    db.prepare("INSERT INTO logs (user_id, user_email, action, details, timestamp) VALUES (?, ?, ?, ?, ?)").run(
      userId, userEmail, action, details, new Date().toISOString()
    );
    // Cleanup logs older than 1 month
    const oneMonthAgo = new Date();
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
    db.prepare("DELETE FROM logs WHERE timestamp < ?").run(oneMonthAgo.toISOString());
  } catch (e) {
    console.error("[Log] Failed to log action:", e);
  }
}

// Default settings initialization
const defaultSettings = {
  system_enabled: "true",
  ip_whitelist_enabled: "false",
  ip_whitelist: "[]",
  ip_blacklist: "[]",
  is_private: "false",
  google_auth_enabled: "true",
  local_login_enabled: "true",
  site_title: "OfficeMap",
  site_subtitle: "Interactive Workspace",
  is_initialized: "false",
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

try {
  const adminPwd = db.prepare("SELECT value FROM settings WHERE key = 'admin_password'").get() as { value: string } | undefined;
  if (adminPwd && adminPwd.value === 'admin') {
    console.log("[DB] Updating default admin password to 'adminadmin'...");
    db.prepare("UPDATE settings SET value = 'adminadmin' WHERE key = 'admin_password'").run();
  }
} catch (e) {
  console.error("[DB] Failed to migrate admin password:", e);
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use((req, res, next) => {
    console.log(`[DEBUG] Server received request: ${req.method} ${req.url}`);
    next();
  });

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
  app.set('trust proxy', true);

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

  // Auth middleware
  const auth = (roles: ('admin' | 'editor')[]) => (req: any, res: express.Response, next: express.NextFunction) => {
    const password = (req.headers['x-admin-password'] as string || "").trim();
    const token = (req.headers['x-auth-token'] as string || "").trim();
    
    // Check DB for password first (Master Admin)
    const dbPasswordRow = db.prepare("SELECT value FROM settings WHERE key = 'admin_password'").get() as { value: string } | undefined;
    const expectedPassword = (dbPasswordRow?.value || "adminadmin").trim();
    
    if (password === expectedPassword) {
      req.user = { id: 0, email: 'masteradmin', isAdmin: true, isEditor: true };
      return next();
    }

    if (token) {
      const session = db.prepare("SELECT * FROM sessions WHERE token = ?").get(token) as any;
      if (session) {
        if (session.user_id === 0 || session.user_id === null) {
          req.user = { id: 0, email: 'masteradmin', isAdmin: true, isEditor: true };
          return next(); // Master Admin
        }
        const user = db.prepare("SELECT * FROM users WHERE id = ?").get(session.user_id) as any;
        if (user) {
          req.user = { 
            id: user.id, 
            email: user.email, 
            isAdmin: user.is_admin === 1, 
            isEditor: user.is_editor === 1 || user.is_admin === 1 
          };
          
          if (roles.includes('admin') && user.is_admin === 1) return next();
          if (roles.includes('editor') && (user.is_editor === 1 || user.is_admin === 1)) return next();
        }
      }
    }

    console.log(`[Auth] Unauthorized attempt for roles ${roles}`);
    res.status(401).json({ error: "Unauthorized" });
  };

  const adminAuth = auth(['admin']);
  const editorAuth = auth(['editor', 'admin']);

  // Backup & Restore
  app.get("/api/backup/export", adminAuth, (req, res) => {
    try {
      const include = (req.query.include as string || "floors,mapElements,objectConfigs,settings,users,history,logs").split(',');
      
      const data: any = {};
      if (include.includes('floors')) data.floors = db.prepare("SELECT * FROM floors").all();
      if (include.includes('mapElements')) data.mapElements = db.prepare("SELECT * FROM map_elements").all();
      if (include.includes('objectConfigs')) data.objectConfigs = db.prepare("SELECT * FROM object_configs").all();
      if (include.includes('settings')) data.settings = db.prepare("SELECT * FROM settings").all();
      if (include.includes('users')) data.users = db.prepare("SELECT * FROM users").all();
      if (include.includes('history')) data.history = db.prepare("SELECT * FROM map_history").all();
      if (include.includes('logs')) data.logs = db.prepare("SELECT * FROM logs").all();

      const backupData = {
        version: "2.0",
        timestamp: new Date().toISOString(),
        data
      };

      res.json(backupData);
    } catch (error) {
      console.error("[Backup] Export failed:", error);
      res.status(500).json({ error: "Export failed" });
    }
  });

  app.post("/api/backup/import", adminAuth, (req, res) => {
    const { data, include } = req.body; // include is an array of keys to restore
    if (!data) return res.status(400).json({ error: "No data provided" });

    const transaction = db.transaction(() => {
      // Restore floors
      if (include.includes('floors') && data.floors) {
        db.prepare("DELETE FROM floors").run();
        const insertFloor = db.prepare("INSERT INTO floors (id, name, sort_order, background_url, background_x, background_y, background_scale, center_x, center_y, is_published, last_updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        data.floors.forEach((f: any) => insertFloor.run(f.id, f.name, f.sort_order, f.background_url, f.background_x, f.background_y, f.background_scale, f.center_x || 0, f.center_y || 0, f.is_published, f.last_updated));
      }

      // Restore map elements
      if (include.includes('mapElements') && data.mapElements) {
        db.prepare("DELETE FROM map_elements").run();
        const insertElement = db.prepare("INSERT INTO map_elements (id, floor_id, type, data) VALUES (?, ?, ?, ?)");
        data.mapElements.forEach((e: any) => insertElement.run(e.id, e.floor_id, e.type, e.data));
      }

      // Restore object configs
      if (include.includes('objectConfigs') && data.objectConfigs) {
        db.prepare("DELETE FROM object_configs").run();
        const insertConfig = db.prepare("INSERT INTO object_configs (id, name, type, enabled, mappings) VALUES (?, ?, ?, ?, ?)");
        data.objectConfigs.forEach((c: any) => insertConfig.run(c.id, c.name, c.type, c.enabled, c.mappings));
      }

      // Restore settings
      if (include.includes('settings') && data.settings) {
        db.prepare("DELETE FROM settings").run();
        const insertSetting = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)");
        data.settings.forEach((s: any) => insertSetting.run(s.key, s.value));
      }

      // Restore users
      if (include.includes('users') && data.users) {
        db.prepare("DELETE FROM users").run();
        const insertUser = db.prepare("INSERT INTO users (id, email, is_admin, is_user, is_editor, last_login, password) VALUES (?, ?, ?, ?, ?, ?, ?)");
        data.users.forEach((u: any) => insertUser.run(u.id, u.email, u.is_admin, u.is_user, u.is_editor, u.last_login, u.password));
      }

      // Restore history
      if (include.includes('history') && data.history) {
        db.prepare("DELETE FROM map_history").run();
        const insertHistory = db.prepare("INSERT INTO map_history (id, floor_id, data, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)");
        data.history.forEach((h: any) => insertHistory.run(h.id, h.floor_id, h.data, h.updated_at, h.updated_by));
      }

      // Restore logs
      if (include.includes('logs') && data.logs) {
        db.prepare("DELETE FROM logs").run();
        const insertLog = db.prepare("INSERT INTO logs (id, user_id, user_email, action, details, timestamp) VALUES (?, ?, ?, ?, ?, ?)");
        data.logs.forEach((l: any) => insertLog.run(l.id, l.user_id, l.user_email, l.action, l.details, l.timestamp));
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

  app.get("/api/logs", adminAuth, (req: any, res) => {
    const limit = parseInt(req.query.limit as string) || 50;
    const page = parseInt(req.query.page as string) || 1;
    const offset = (page - 1) * limit;
    const logs = db.prepare("SELECT * FROM logs ORDER BY timestamp DESC LIMIT ? OFFSET ?").all(limit, offset);
    const total = (db.prepare("SELECT COUNT(*) as count FROM logs").get() as any).count;
    res.json({ logs, total });
  });

  app.get("/api/floors/:id/history", editorAuth, (req, res) => {
    const history = db.prepare("SELECT * FROM map_history WHERE floor_id = ? ORDER BY updated_at DESC LIMIT 50").all(req.params.id);
    res.json(history.map((h: any) => ({ ...h, data: JSON.parse(h.data) })));
  });

  app.post("/api/floors/:id/rollback", editorAuth, (req: any, res) => {
    const { historyId } = req.body;
    const history = db.prepare("SELECT * FROM map_history WHERE id = ?").get(historyId) as any;
    if (!history) return res.status(404).json({ error: "History entry not found" });

    const elements = JSON.parse(history.data);
    const floorId = req.params.id;

    const deleteStmt = db.prepare("DELETE FROM map_elements WHERE floor_id = ?");
    const insertStmt = db.prepare("INSERT INTO map_elements (id, floor_id, type, data) VALUES (?, ?, ?, ?)");
    const updateFloorStmt = db.prepare("UPDATE floors SET last_updated = ? WHERE id = ?");

    const transaction = db.transaction(() => {
      deleteStmt.run(floorId);
      for (const el of elements) {
        insertStmt.run(el.id, floorId, el.type, JSON.stringify(el.data));
      }
      updateFloorStmt.run(new Date().toISOString(), floorId);
    });

    transaction();
    logAction(req.user.id, req.user.email, "Rollback Map", `Rolled back floor ${floorId} to version from ${history.updated_at}`);
    res.json({ success: true, elements: elements });
  });

  app.post("/api/floors", editorAuth, upload.single('background'), (req: any, res) => {
    const { name, is_published, center_x, center_y } = req.body;
    const backgroundUrl = req.file ? `/uploads/${req.file.filename}` : null;
    const published = is_published === 'false' ? 0 : 1;
    const now = new Date().toISOString();
    const result = db.prepare("INSERT INTO floors (name, sort_order, background_url, center_x, center_y, is_published, last_updated) VALUES (?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM floors), ?, ?, ?, ?, ?)").run(name, backgroundUrl, center_x || 0, center_y || 0, published, now);
    logAction(req.user.id, req.user.email, "Add Floor", `Added floor: ${name}`);
    res.json({ id: result.lastInsertRowid, background_url: backgroundUrl, last_updated: now });
  });

  app.put("/api/floors/:id", editorAuth, upload.single('background'), (req: any, res) => {
    const { name, background_x, background_y, background_scale, center_x, center_y, is_published } = req.body;
    const floorId = req.params.id;
    const published = is_published === 'false' ? 0 : 1;
    const now = new Date().toISOString();
    
    if (req.file) {
      const backgroundUrl = `/uploads/${req.file.filename}`;
      db.prepare("UPDATE floors SET name = ?, background_url = ?, background_x = ?, background_y = ?, background_scale = ?, center_x = ?, center_y = ?, is_published = ?, last_updated = ? WHERE id = ?").run(
        name, backgroundUrl, background_x || 0, background_y || 0, background_scale || 1, center_x || 0, center_y || 0, published, now, floorId
      );
      logAction(req.user.id, req.user.email, "Update Floor", `Updated floor ${floorId}: ${name} (with background)`);
      res.json({ success: true, background_url: backgroundUrl, last_updated: now });
    } else {
      db.prepare("UPDATE floors SET name = ?, background_x = ?, background_y = ?, background_scale = ?, center_x = ?, center_y = ?, is_published = ?, last_updated = ? WHERE id = ?").run(
        name, background_x || 0, background_y || 0, background_scale || 1, center_x || 0, center_y || 0, published, now, floorId
      );
      logAction(req.user.id, req.user.email, "Update Floor", `Updated floor ${floorId}: ${name}`);
      res.json({ success: true, last_updated: now });
    }
  });

  app.delete("/api/floors/:id", editorAuth, (req: any, res) => {
    const floor = db.prepare("SELECT name FROM floors WHERE id = ?").get(req.params.id) as any;
    db.prepare("DELETE FROM floors WHERE id = ?").run(req.params.id);
    logAction(req.user.id, req.user.email, "Delete Floor", `Deleted floor ${req.params.id}: ${floor?.name}`);
    res.json({ success: true });
  });

  app.put("/api/floors/reorder", editorAuth, (req: any, res) => {
    const { floorIds } = req.body; // Array of floor IDs in new order
    if (!Array.isArray(floorIds)) return res.status(400).json({ error: "Invalid floorIds" });

    const updateStmt = db.prepare("UPDATE floors SET sort_order = ? WHERE id = ?");
    const transaction = db.transaction((ids: number[]) => {
      ids.forEach((id, index) => {
        updateStmt.run(index, id);
      });
    });

    try {
      transaction(floorIds);
      logAction(req.user.id, req.user.email, "Reorder Floors", `Reordered ${floorIds.length} floors`);
      res.json({ success: true });
    } catch (err) {
      console.error("[Reorder] Failed:", err);
      res.status(500).json({ error: "Reorder failed" });
    }
  });

  app.get("/api/floors/:floorId/elements", (req, res) => {
    const elements = db.prepare("SELECT * FROM map_elements WHERE floor_id = ?").all(req.params.floorId);
    res.json(elements.map((el: any) => ({ ...el, data: JSON.parse(el.data) })));
  });

  // All map objects (PCs etc.) on published floors, used by the map search
  app.get("/api/objects", (req, res) => {
    const rows = db.prepare(
      "SELECT e.id, e.floor_id, e.data FROM map_elements e JOIN floors f ON f.id = e.floor_id WHERE e.type = 'object' AND COALESCE(f.is_published, 1) != 0"
    ).all() as any[];
    res.json(rows.map((el) => {
      let data: any = {};
      try { data = JSON.parse(el.data); } catch { /* ignore malformed */ }
      return {
        id: el.id,
        floor_id: el.floor_id,
        objectId: data.objectId != null ? String(data.objectId) : '',
        publicId: data.publicId != null ? String(data.publicId) : '',
        configId: data.configId ?? null,
      };
    }));
  });

  app.post("/api/floors/:floorId/elements", editorAuth, (req: any, res) => {
    const { elements, versionName } = req.body; // Array of elements
    const floorId = req.params.floorId;
    const now = new Date().toISOString();

    const deleteStmt = db.prepare("DELETE FROM map_elements WHERE floor_id = ?");
    const insertStmt = db.prepare("INSERT INTO map_elements (id, floor_id, type, data) VALUES (?, ?, ?, ?)");
    const updateFloorStmt = db.prepare("UPDATE floors SET last_updated = ? WHERE id = ?");
    const insertHistoryStmt = db.prepare("INSERT INTO map_history (floor_id, data, updated_at, updated_by, version_name) VALUES (?, ?, ?, ?, ?)");

    const transaction = db.transaction((elements: any[]) => {
      deleteStmt.run(floorId);
      for (const el of elements) {
        insertStmt.run(el.id, floorId, el.type, JSON.stringify(el.data));
      }
      updateFloorStmt.run(now, floorId);
      insertHistoryStmt.run(floorId, JSON.stringify(elements), now, req.user.email, versionName || null);
      
      // Keep only last 50 history entries for this floor
      const historyCount = (db.prepare("SELECT COUNT(*) as count FROM map_history WHERE floor_id = ?").get(floorId) as any).count;
      if (historyCount > 50) {
        db.prepare("DELETE FROM map_history WHERE floor_id = ? AND id IN (SELECT id FROM map_history WHERE floor_id = ? ORDER BY updated_at ASC LIMIT ?)").run(floorId, floorId, historyCount - 50);
      }
    });

    transaction(elements);
    logAction(req.user.id, req.user.email, "Edit Map", `Edited elements on floor ${floorId}`);
    res.json({ success: true, last_updated: now });
  });

  app.get("/api/object-configs", (req, res) => {
    const configs = db.prepare("SELECT * FROM object_configs").all();
    res.json(configs.map((c: any) => ({ 
      ...c, 
      enabled: c.enabled !== 0,
      mappings: JSON.parse(c.mappings) 
    })));
  });

  app.post("/api/object-configs", adminAuth, (req: any, res) => {
    const { name, type, enabled, mappings } = req.body;
    const result = db.prepare("INSERT INTO object_configs (name, type, enabled, mappings) VALUES (?, ?, ?, ?)").run(
      name, type, enabled ? 1 : 0, JSON.stringify(mappings)
    );
    logAction(req.user.id, req.user.email, "Add Object Config", `Added object config: ${name}`);
    res.json({ id: result.lastInsertRowid });
  });

  app.put("/api/object-configs/:id", adminAuth, (req: any, res) => {
    const { name, type, enabled, mappings } = req.body;
    db.prepare("UPDATE object_configs SET name = ?, type = ?, enabled = ?, mappings = ? WHERE id = ?").run(
      name, type, enabled ? 1 : 0, JSON.stringify(mappings), req.params.id
    );
    logAction(req.user.id, req.user.email, "Update Object Config", `Updated object config ${req.params.id}: ${name}`);
    res.json({ success: true });
  });

  app.delete("/api/object-configs/:id", adminAuth, (req: any, res) => {
    const config = db.prepare("SELECT name FROM object_configs WHERE id = ?").get(req.params.id) as any;
    db.prepare("DELETE FROM object_configs WHERE id = ?").run(req.params.id);
    logAction(req.user.id, req.user.email, "Delete Object Config", `Deleted object config ${req.params.id}: ${config?.name}`);
    res.json({ success: true });
  });

  app.post("/api/upload", adminAuth, upload.single('file'), (req: any, res) => {
    if (!req.file) return res.status(400).json({ error: "No file uploaded" });
    res.json({ url: `/uploads/${req.file.filename}` });
  });

  // Proxy for Google Sheets (to avoid CORS and hide API key)
  app.get("/api/sheets-data", async (req, res) => {
    // Prevent browser caching of this endpoint
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');

    console.log("[Sheets Proxy] Incoming request:", req.url);
    const { spreadsheetId, range } = req.query;
    console.log("[Sheets Proxy] Params:", { spreadsheetId, range });

    if (!spreadsheetId || !range) {
      console.error("[Sheets Proxy] Missing params");
      return res.status(400).json({ error: "Missing spreadsheetId or range" });
    }
    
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
          return res.status(data.error.code || 500).json(data);
        }
        return res.json(data);
      } catch (error) {
        console.error("[Sheets Proxy] Fetch error:", error);
        return res.status(500).json({ error: `Failed to fetch sheets data: ${error instanceof Error ? error.message : String(error)}` });
      }
    }

    // Fallback to API key if no OAuth
    const dbApiKeyRow = db.prepare("SELECT value FROM settings WHERE key = 'google_api_key'").get() as { value: string } | undefined;
    const apiKey = dbApiKeyRow?.value;

    if (!apiKey) {
      console.error("[Sheets Proxy] Google API Key or OAuth not configured");
      return res.status(500).json({ error: "Google API Key or OAuth not configured" });
    }

    // Helper function for retry logic
    async function fetchWithRetry(url: string, retries = 3, backoff = 1000): Promise<Response> {
      try {
        return await fetch(url);
      } catch (error) {
        if (retries > 0) {
          console.log(`[Sheets Proxy] Fetch failed, retrying in ${backoff}ms... (${retries} attempts left)`);
          await new Promise(resolve => setTimeout(resolve, backoff));
          return fetchWithRetry(url, retries - 1, backoff * 2);
        }
        throw error;
      }
    }

    try {
      const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?key=${apiKey}`;
      console.log(`[Sheets Proxy] Fetching with API Key: ${url.replace(apiKey, 'REDACTED')}`);
      const response = await fetchWithRetry(url);
      const data = await response.json();
      if (data.error) {
        console.error("[Sheets Proxy] API Error:", data.error);
        return res.status(data.error.code || 500).json(data);
      }
      res.json(data);
    } catch (error) {
      console.error("[Sheets Proxy] Fetch error:", error);
      res.status(500).json({ error: `Failed to fetch sheets data: ${error instanceof Error ? error.message : String(error)}` });
    }
  });

  app.post("/api/verify-password", (req, res) => {
    const login = (req.body.login || "").trim();
    const password = (req.body.password || "").trim();
    
    // Master Admin Login
    if (login === 'masteradmin') {
      const dbPasswordRow = db.prepare("SELECT value FROM settings WHERE key = 'admin_password'").get() as { value: string } | undefined;
      const expectedPassword = (dbPasswordRow?.value || "adminadmin").trim();
      
      if (password === expectedPassword) {
        const token = crypto.randomUUID();
        db.prepare("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)").run(token, null, new Date().toISOString());
        return res.json({ success: true, token, isAdmin: true, isUser: true, email: 'masteradmin' });
      } else {
        console.log(`[Auth] Master Admin login failed.`);
        return res.status(401).json({ success: false, error: "Invalid credentials" });
      }
    }

    // Local User Login
    const localLoginEnabledRow = db.prepare("SELECT value FROM settings WHERE key = 'local_login_enabled'").get() as { value: string } | undefined;
    const localLoginEnabled = localLoginEnabledRow?.value !== 'false';

    if (!localLoginEnabled) {
      return res.status(401).json({ success: false, error: "Local login is disabled" });
    }

    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(login) as any;
    if (user && user.password && user.password === password) {
      const token = crypto.randomUUID();
      db.prepare("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)").run(token, user.id, new Date().toISOString());
      return res.json({ 
        success: true, 
        token,
        isAdmin: user.is_admin === 1, 
        isUser: user.is_user === 1,
        email: user.email
      });
    }

    return res.status(401).json({ success: false, error: "Invalid credentials" });
  });

  app.post("/api/change-password", (req: any, res) => {
    const { oldPassword, newPassword } = req.body;
    const token = req.headers['x-auth-token'] as string;
    
    if (!token) return res.status(401).json({ error: "Unauthorized" });
    
    const session = db.prepare("SELECT * FROM sessions WHERE token = ?").get(token) as any;
    if (!session) return res.status(401).json({ error: "Invalid session" });
    
    if (session.user_id === 0 || session.user_id === null) {
      // Master admin
      const dbPasswordRow = db.prepare("SELECT value FROM settings WHERE key = 'admin_password'").get() as { value: string } | undefined;
      const currentPw = (dbPasswordRow?.value || "admin").trim();
      if (oldPassword !== currentPw) return res.status(400).json({ error: "Incorrect old password" });
      
      db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('admin_password', ?)").run(newPassword);
      logAction(0, 'masteradmin', "Change Password", "Master admin changed password");
      return res.json({ success: true });
    } else {
      // Local user
      const user = db.prepare("SELECT * FROM users WHERE id = ?").get(session.user_id) as any;
      if (!user) return res.status(404).json({ error: "User not found" });
      
      if (user.password !== oldPassword) return res.status(400).json({ error: "Incorrect old password" });
      
      db.prepare("UPDATE users SET password = ? WHERE id = ?").run(newPassword, user.id);
      logAction(user.id, user.email, "Change Password", `User ${user.email} changed password`);
      return res.json({ success: true });
    }
  });

  // User Management Routes
  app.get("/api/users", adminAuth, (req, res) => {
    const users = db.prepare("SELECT * FROM users").all();
    res.json(users.map((u: any) => ({
      ...u,
      isAdmin: u.is_admin === 1,
      isUser: u.is_user === 1,
      isEditor: u.is_editor === 1,
      lastLogin: u.last_login
    })));
  });

  app.post("/api/users", adminAuth, (req: any, res) => {
    const { email, isAdmin, isUser, isEditor, password } = req.body;
    try {
      const result = db.prepare("INSERT INTO users (email, is_admin, is_user, is_editor, password) VALUES (?, ?, ?, ?, ?)").run(
        email, isAdmin ? 1 : 0, isUser ? 1 : 0, isEditor ? 1 : 0, password || null
      );
      logAction(req.user.id, req.user.email, "Add User", `Added user: ${email} (Admin: ${isAdmin}, User: ${isUser}, Editor: ${isEditor})`);
      res.json({ id: result.lastInsertRowid });
    } catch (e) {
      res.status(400).json({ error: "User already exists" });
    }
  });

  app.put("/api/users/:id", adminAuth, (req: any, res) => {
    const { email, isAdmin, isUser, isEditor, password } = req.body;
    if (password) {
      db.prepare("UPDATE users SET email = ?, is_admin = ?, is_user = ?, is_editor = ?, password = ? WHERE id = ?").run(
        email, isAdmin ? 1 : 0, isUser ? 1 : 0, isEditor ? 1 : 0, password, req.params.id
      );
    } else {
      db.prepare("UPDATE users SET email = ?, is_admin = ?, is_user = ?, is_editor = ? WHERE id = ?").run(
        email, isAdmin ? 1 : 0, isUser ? 1 : 0, isEditor ? 1 : 0, req.params.id
      );
    }
    logAction(req.user.id, req.user.email, "Update User", `Updated user ${req.params.id}: ${email}`);
    res.json({ success: true });
  });

  app.delete("/api/users/:id", adminAuth, (req: any, res) => {
    const user = db.prepare("SELECT email FROM users WHERE id = ?").get(req.params.id) as any;
    db.prepare("DELETE FROM users WHERE id = ?").run(req.params.id);
    logAction(req.user.id, req.user.email, "Delete User", `Deleted user ${req.params.id}: ${user?.email}`);
    res.json({ success: true });
  });

  // Public Settings Route
  app.get("/api/settings/public", (req, res) => {
    const keys = [
      'system_enabled', 'is_private', 'site_title', 'site_subtitle', 
      'theme_colors', 'logo_url', 'google_oauth_client_id',
      'google_auth_enabled', 'local_login_enabled', 'is_initialized'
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
          // Do not send tokens to frontend
          result.google_auth_connected = !!s.value;
          if (s.value) {
             const adminUser = db.prepare("SELECT email FROM users WHERE is_admin = 1 ORDER BY id ASC LIMIT 1").get() as any;
             if (adminUser) result.google_auth_email = adminUser.email;
          }
        } else {
          result[s.key] = s.value;
        }
      }
    });
    res.json(result);
  });

  app.post("/api/settings", adminAuth, (req: any, res) => {
    const { key, value } = req.body;
    db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(key, value);
    logAction(req.user.id, req.user.email, "Update Setting", `Updated setting: ${key}`);
    res.json({ success: true });
  });

  // Google OAuth2 Routes
  const getRedirectUri = (req: express.Request) => {
    // Check for app_url setting first
    const appUrlRow = db.prepare("SELECT value FROM settings WHERE key = 'app_url'").get() as { value: string } | undefined;
    if (appUrlRow?.value) {
      // Ensure no trailing slash
      const baseUrl = appUrlRow.value.replace(/\/$/, '');
      return `${baseUrl}/api/auth/google/callback`;
    }

    // If client sends specific redirect_uri, use it
    if (req.query.redirect_uri) {
      return req.query.redirect_uri as string;
    }
    if (req.query.origin) {
      return `${req.query.origin}/api/auth/google/callback`;
    }
    
    // Fallback to server-side construction
    const host = req.get('host');
    const protocol = req.protocol === 'http' && host?.includes('localhost') ? 'http' : 'https';
    return `${protocol}://${host}/api/auth/google/callback`;
  };

  app.get("/api/auth/google/url", (req, res) => {
    const googleAuthEnabledRow = db.prepare("SELECT value FROM settings WHERE key = 'google_auth_enabled'").get() as { value: string } | undefined;
    if (googleAuthEnabledRow?.value === 'false') {
      return res.status(403).json({ error: "Google Auth is disabled" });
    }

    const clientIdRow = db.prepare("SELECT value FROM settings WHERE key = 'google_oauth_client_id'").get() as { value: string } | undefined;
    const clientId = clientIdRow?.value;

    if (!clientId) {
      return res.status(400).json({ error: "Google OAuth Client ID not configured" });
    }

    const redirectUri = getRedirectUri(req);
    console.log("[OAuth] Generating URL with redirect_uri:", redirectUri);

    // Encode redirectUri in state to preserve it across the callback
    const state = Buffer.from(JSON.stringify({ redirectUri })).toString('base64');

    const scope = [
      'https://www.googleapis.com/auth/spreadsheets.readonly',
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/userinfo.profile'
    ].join(' ');

    const url = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent(scope)}&access_type=offline&prompt=consent&state=${state}`;
    
    res.json({ url });
  });

  app.get("/api/auth/google/callback", async (req, res) => {
    const googleAuthEnabledRow = db.prepare("SELECT value FROM settings WHERE key = 'google_auth_enabled'").get() as { value: string } | undefined;
    if (googleAuthEnabledRow?.value === 'false') {
      return res.status(403).send("Google Auth is disabled");
    }

    const { code, state } = req.query;
    if (!code) return res.status(400).send("No code provided");

    try {
      let redirectUri = getRedirectUri(req);
      
      // Try to recover redirectUri from state
      if (state) {
        try {
          const stateData = JSON.parse(Buffer.from(state as string, 'base64').toString());
          if (stateData.redirectUri) {
            redirectUri = stateData.redirectUri;
            console.log("[OAuth] Recovered redirect_uri from state:", redirectUri);
          }
        } catch (e) {
          console.error("[OAuth] Failed to parse state:", e);
        }
      } else {
        console.log("[OAuth] No state provided, using fallback redirect_uri:", redirectUri);
      }

      const clientIdRow = db.prepare("SELECT value FROM settings WHERE key = 'google_oauth_client_id'").get() as { value: string } | undefined;
      const clientSecretRow = db.prepare("SELECT value FROM settings WHERE key = 'google_oauth_client_secret'").get() as { value: string } | undefined;
      
      const clientId = clientIdRow?.value;
      const clientSecret = clientSecretRow?.value;

      if (!clientId || !clientSecret) {
        return res.status(500).send("Missing OAuth credentials configuration");
      }

      // Exchange code for tokens
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: code as string,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code'
        })
      });

      const tokens = await tokenResponse.json();
      
      if (tokens.error) {
        console.error("Token exchange error:", tokens);
        return res.status(400).send(`Authentication failed: ${tokens.error_description || tokens.error}. Redirect URI used: ${redirectUri}`);
      }

      // Get user info
      const userResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` }
      });
      const userData = await userResponse.json();

      // Store tokens
      db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run('google_oauth_tokens', JSON.stringify(tokens));
      
      // Check if user exists, if not create/update
      // Logic: If this is the FIRST user, make them admin. 
      // Or if they match an existing admin email, log them in.
      // For now, we just want to store the tokens for the SYSTEM to use for sheets.
      // BUT, we also want to log the user in.

      let user = db.prepare("SELECT * FROM users WHERE email = ?").get(userData.email) as any;
      let isAdmin = false;

      if (!user) {
        // Check if any users exist
        const userCount = (db.prepare("SELECT COUNT(*) as count FROM users").get() as any).count;
        isAdmin = userCount === 0; // First user is admin
        
        const result = db.prepare("INSERT INTO users (email, is_admin, is_user, last_login) VALUES (?, ?, ?, ?)").run(
          userData.email, isAdmin ? 1 : 0, 1, new Date().toISOString()
        );
        user = { id: result.lastInsertRowid, email: userData.email, is_admin: isAdmin ? 1 : 0, is_user: 1 };
      } else {
        isAdmin = user.is_admin === 1;
        db.prepare("UPDATE users SET last_login = ? WHERE id = ?").run(new Date().toISOString(), user.id);
      }

      // Create session
      const token = Math.random().toString(36).substring(2) + Math.random().toString(36).substring(2);
      db.prepare("INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)").run(token, user.id, new Date().toISOString());

      // Send success message to window opener
      const responseData = {
        type: 'OAUTH_AUTH_SUCCESS',
        user: {
          email: user.email,
          isAdmin: !!user.is_admin,
          isUser: !!user.is_user
        },
        token
      };

      res.send(`
        <html>
          <body>
            <script>
              if (window.opener) {
                window.opener.postMessage(${JSON.stringify(responseData)}, '*');
                window.close();
              } else {
                document.write('Authentication successful. You can close this window.');
              }
            </script>
          </body>
        </html>
      `);

    } catch (error) {
      console.error("OAuth callback error:", error);
      res.status(500).send("Authentication failed");
    }
  });

  app.post("/api/test-integration", adminAuth, async (req, res) => {
    const { type } = req.body; // 'oauth' or 'apikey'
    
    try {
      if (type === 'oauth') {
        const tokensRow = db.prepare("SELECT value FROM settings WHERE key = 'google_oauth_tokens'").get() as { value: string } | undefined;
        if (!tokensRow?.value) {
          return res.json({ success: false, message: "OAuth tokens missing. Please connect Google Account first." });
        }
        const tokens = JSON.parse(tokensRow.value);
        
        // Test token validity by fetching user info
        const userResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${tokens.access_token}` }
        });
        
        if (!userResponse.ok) {
           // Try refresh? For test, just report failure
           return res.json({ success: false, message: "OAuth token invalid or expired. Please reconnect." });
        }
        
        const userData = await userResponse.json();
        return res.json({ success: true, message: `OAuth Valid. Connected as ${userData.email}` });
      } 
      
      if (type === 'apikey') {
        const apiKeyRow = db.prepare("SELECT value FROM settings WHERE key = 'google_api_key'").get() as { value: string } | undefined;
        const apiKey = apiKeyRow?.value;
        
        if (!apiKey) {
          return res.json({ success: false, message: "API Key missing." });
        }

        // Test API key with a dummy request (e.g. get a public sheet info, or just any public API)
        // Since we don't have a sheet ID, we can't fully test sheets access, but we can test the key validity?
        // Actually, without a sheet ID, it's hard to test the Sheets API specifically.
        // We'll just return success if it's present for now, or try to list something generic if possible.
        // Better: Just check if it's not empty.
        return res.json({ success: true, message: "API Key is configured." });
      }

      return res.status(400).json({ error: "Invalid test type" });

    } catch (error: any) {
      console.error("Integration test error:", error);
      res.json({ success: false, message: error.message });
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
