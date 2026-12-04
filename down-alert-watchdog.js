const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");
const makeWASocket = require("@whiskeysockets/baileys").default;
const { useMultiFileAuthState, fetchLatestBaileysVersion } = require("@whiskeysockets/baileys");
const pino = require("pino");

const BOT_DIR = "/home/ubuntu/whatsapp-baileys-bot";
const AUTH_DIR = path.join(BOT_DIR, "auth_info");
const GROUPS_FILE = path.join(BOT_DIR, "active_groups.json");
const TARGET_PROC = "whatsapp-baileys";
const DOWN_GRACE_MS = 60 * 1000;
const POLL_MS = 10 * 1000;

const DOWN_MSG =
  "⚠️ *Bot Down Notice*\n\nතාක්ෂණික දෝෂයක් හේතුවෙන් bot සේවාව තාවකාලිකව නතර වී ඇත. ඉක්මනින් යථා තත්ත්වයට පත් කරන්නම් ළමයෝ 😊❤️";

const RECOVERY_MSG =
  "✅ *Bot Back Online*\n\nBot සේවාව නැවත යථා තත්ත්වයට පත් කර ඇත. දැන් commands භාවිතා කළ හැක ළමයෝ 😊❤️";

let downSince = null;
let downAlertSent = false;
let lastKnownRestarts = null;
let lastRestartBumpAt = 0;

function getPm2ProcessInfo() {
  return new Promise((resolve) => {
    execFile("pm2", ["jlist"], { timeout: 8000 }, (err, stdout) => {
      if (err || !stdout) return resolve(null);
      try {
        const list = JSON.parse(stdout);
        const proc = list.find((p) => p && p.name === TARGET_PROC);
        resolve(proc || null);
      } catch (_) {
        resolve(null);
      }
    });
  });
}

function loadGroupIds() {
  try {
    if (!fs.existsSync(GROUPS_FILE)) return [];
    const data = JSON.parse(fs.readFileSync(GROUPS_FILE, "utf8"));
    return Array.isArray(data.groups)
      ? data.groups.filter((id) => typeof id === "string" && id.endsWith("@g.us"))
      : [];
  } catch (_) {
    return [];
  }
}

async function broadcastToGroups(messageText) {
  const groups = loadGroupIds();
  if (groups.length === 0) {
    console.log("⚠️ [DOWN-ALERT] No cached groups found in active_groups.json");
    return;
  }
  if (!fs.existsSync(AUTH_DIR)) {
    console.log("⚠️ [DOWN-ALERT] auth_info directory missing");
    return;
  }

  let sock = null;
  try {
    const { state } = await useMultiFileAuthState(AUTH_DIR);
    let version;
    try {
      const vRes = await fetchLatestBaileysVersion();
      version = vRes && vRes.version;
    } catch (_) {}

    sock = makeWASocket({
      auth: state,
      ...(version ? { version } : {}),
      logger: pino({ level: "silent" }),
      printQRInTerminal: false,
      browser: ["Ubuntu", "Chrome", "120.0.0"]
    });

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Socket open timeout")), 20000);
      sock.ev.on("connection.update", (update) => {
        if (update.connection === "open") {
          clearTimeout(timer);
          resolve();
        } else if (update.connection === "close") {
          clearTimeout(timer);
          reject(new Error("Socket closed before open"));
        }
      });
    });

    for (const gid of groups) {
      try {
        await sock.sendMessage(gid, { text: messageText });
        await new Promise((r) => setTimeout(r, 600));
      } catch (e) {
        console.error(`⚠️ [DOWN-ALERT] Failed sending to ${gid}:`, e.message || e);
      }
    }
    console.log(`✅ [DOWN-ALERT] Broadcasted message to ${groups.length} groups.`);
  } catch (err) {
    console.error("❌ [DOWN-ALERT] Broadcast error:", err.message || err);
  } finally {
    try {
      if (sock && sock.ws && typeof sock.ws.close === "function") sock.ws.close();
    } catch (_) {}
  }
}

async function tick() {
  const proc = await getPm2ProcessInfo();
  const now = Date.now();

  if (!proc || !proc.pm2_env) {
    if (!downSince) downSince = now;
    if (!downAlertSent && now - downSince >= DOWN_GRACE_MS) {
      downAlertSent = true;
      await broadcastToGroups(DOWN_MSG);
    }
    return;
  }

  const status = proc.pm2_env.status;
  const restarts = Number(proc.pm2_env.restart_time || 0);

  if (lastKnownRestarts === null) {
    lastKnownRestarts = restarts;
  } else if (restarts > lastKnownRestarts) {
    lastKnownRestarts = restarts;
    lastRestartBumpAt = now;
  }

  const isHealthy = status === "online" && (now - lastRestartBumpAt > 25000);

  if (!isHealthy) {
    if (!downSince) downSince = now;
    if (!downAlertSent && now - downSince >= DOWN_GRACE_MS) {
      downAlertSent = true;
      await broadcastToGroups(DOWN_MSG);
    }
  } else {
    if (downAlertSent) {
      downAlertSent = false;
      downSince = null;
      await broadcastToGroups(RECOVERY_MSG);
    } else {
      downSince = null;
    }
  }
}

console.log("🛡️ Starting whatsapp-down-alert watchdog...");
tick();
setInterval(tick, POLL_MS);
