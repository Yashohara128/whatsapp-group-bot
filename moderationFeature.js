
const __botAdminCache = new Map();
async function isBotGroupAdminGuard(sock, chatId) {
  const __c = __botAdminCache.get(chatId);
  if (__c && Date.now() - __c.at < 5 * 60 * 1000) return __c.val;
  try {
    if (!sock || typeof sock.groupMetadata !== "function") return false;
    const meta = await sock.groupMetadata(chatId);
    const normDigits = (v) => String(v || "").split("@")[0].split(":")[0].replace(/\D/g, "");
    const botIds = new Set();
    const botNums = new Set();
    const addCandidate = (v) => {
      if (!v) return;
      const s = String(v).trim();
      if (!s) return;
      botIds.add(s);
      const d = normDigits(s);
      if (d) botNums.add(d);
    };
    addCandidate(sock?.user?.id);
    addCandidate(sock?.user?.lid);
    const lidMap = sock?.signalRepository?.lidMapping;
    if (lidMap) {
      for (const raw of [sock?.user?.id, sock?.user?.lid]) {
        if (!raw) continue;
        try {
          if (String(raw).endsWith("@lid") && typeof lidMap.getPNForLID === "function") {
            addCandidate(await lidMap.getPNForLID(raw));
          } else if (typeof lidMap.getLIDForPN === "function") {
            addCandidate(await lidMap.getLIDForPN(raw));
          }
        } catch (_) {}
      }
    }
    const participants = Array.isArray(meta?.participants) ? meta.participants : [];
    const me = participants.find((pt) => {
      const role = pt?.admin ?? pt?.isAdmin ?? pt?.isSuperAdmin;
      const isAdm = role === "admin" || role === "superadmin" || role === true;
      if (!isAdm) return false;
      const fields = [pt?.id, pt?.jid, pt?.lid, pt?.phoneNumber];
      return fields.some((f) => {
        if (!f) return false;
        const s = String(f).trim();
        if (botIds.has(s)) return true;
        const d = normDigits(s);
        return d && botNums.has(d);
      });
    });
    const __val = Boolean(me); __botAdminCache.set(chatId, { at: Date.now(), val: __val }); return __val;
  } catch (_) {
    return false;
  }
}

const fs = require("fs");
const path = require("path");
const { getContentType, jidNormalizedUser } = require("@whiskeysockets/baileys");

const TARGET_GROUP_IDS = [
    "120363427144307038@g.us",
    "120363428845309010@g.us",
    "120363431402119738@g.us",
    "120363432175899527@g.us",
    "120363432480567113@g.us"
];

const EXTRA_ADMINS = [
    "94722268122",
    "94762068122",
    "94761200261",
    "94773751413",
    "94710875268",
    "94760630712",
    "94765990540",
    "94785325717",
    "94751132588",
    "94779483956",
    "94760580735",
    "94740868458",
    "94771248970",
    "94786215746",
    "94764466939",
    "185126747156564",
    "168182413316185",
    "94711046155"
];

// Test karana kota false thiyala warnings/logs/delete/broadcast balanna;
// hari giyama true karala 24h auto-remove enable karanna.
const ENABLE_AUTO_REMOVE = true;
const SPAM_WINDOW_MS = 10 * 1000;
const SPAM_LIMIT = 6;
const BAN_DURATION_MS = 24 * 60 * 60 * 1000;
const BAD_WORDS = ["hutto", "uba", "thopi", "pakyala", "palayan", "pnnyo"];

const BLACKLIST_FILE = path.join(__dirname, "blacklist.json");
let blacklistedUsers = {};

if (fs.existsSync(BLACKLIST_FILE)) {
    try {
        blacklistedUsers = JSON.parse(fs.readFileSync(BLACKLIST_FILE, "utf-8"));
    } catch (_) {
        blacklistedUsers = {};
    }
}

function saveBlacklist() {
    try {
        fs.writeFileSync(BLACKLIST_FILE, JSON.stringify(blacklistedUsers, null, 2));
    } catch (e) {
        console.error("[moderation] Failed to save blacklist:", e.message);
    }
}

function cleanExpiredBans() {
    const now = Date.now();
    let updated = false;
    for (const userId of Object.keys(blacklistedUsers)) {
        if (blacklistedUsers[userId] && now > blacklistedUsers[userId]) {
            delete blacklistedUsers[userId];
            updated = true;
        }
    }
    if (updated) saveBlacklist();
}

const stickerWarnings = new Map();
const linkWarningTracker = new Map();
const badWordWarningTracker = new Map();
const spamTracker = new Map();
const floodWarningTracker = new Map();
const groupMetaCache = new Map();

function digitsOnly(val) {
    return String(val || "").replace(/\D/g, "");
}

function getSenderJid(msg) {
    return msg.key?.participant || msg.key?.remoteJid || "";
}

function isSriLankanNumber(num) {
    if (!num) return true;
    return String(num).startsWith("94");
}

function isStickerOrGifMessage(msg) {
    const m = msg.message;
    if (!m) return false;
    const type = getContentType(m);
    if (type === "stickerMessage") return true;
    if (type === "videoMessage" && m.videoMessage?.gifPlayback) return true;
    return false;
}

async function getGroupParticipantIds(sock, groupId) {
    const now = Date.now();
    const cached = groupMetaCache.get(groupId);
    if (cached && now - cached.ts < 60 * 1000) {
        return cached.adminIds;
    }

    const adminIds = new Set();
    try {
        const meta = await sock.groupMetadata(groupId);
        for (const p of meta?.participants || []) {
            if (p.admin === "admin" || p.admin === "superadmin") {
                if (p.id) adminIds.add(jidNormalizedUser(p.id));
                if (p.jid) adminIds.add(jidNormalizedUser(p.jid));
                if (p.lid) adminIds.add(jidNormalizedUser(p.lid));
            }
        }
        groupMetaCache.set(groupId, { ts: now, adminIds });
    } catch (_) {}
    return adminIds;
}

async function isGroupAdmin(sock, groupId, senderJid) {
    const senderDigits = digitsOnly(senderJid);
    if (senderDigits && EXTRA_ADMINS.includes(senderDigits)) {
        return true;
    }

    const adminIds = await getGroupParticipantIds(sock, groupId);
    const normSender = senderJid ? jidNormalizedUser(senderJid) : "";
    if (normSender && adminIds.has(normSender)) {
        return true;
    }

    for (const aid of adminIds) {
        if (senderDigits && digitsOnly(aid) === senderDigits) {
            return true;
        }
    }
    return false;
}

async function banAndMaybeRemove(sock, groupId, senderJid, reasonText) {
    const num = digitsOnly(senderJid) || "member";
    const normJid = senderJid ? jidNormalizedUser(senderJid) : "";

    blacklistedUsers[senderJid] = Date.now() + BAN_DURATION_MS;
    if (normJid) blacklistedUsers[normJid] = Date.now() + BAN_DURATION_MS;
    saveBlacklist();

    if (ENABLE_AUTO_REMOVE && senderJid) {
        try {
            await sock.groupParticipantsUpdate(groupId, [senderJid], "remove");
            await sock.sendMessage(groupId, {
                text: `🚫 @${num} ${reasonText} (24h ban).`,
                mentions: [senderJid]
            });
            return true;
        } catch (err) {
            console.error("[moderation] Remove failed:", err.message);
        }
    }

    if (process.env.MODERATION_SAFE_TEST_NOTIFY === "true") {
    await sock.sendMessage(groupId, {
      text: `🛡️ *[SAFE TEST MODE]* @${num} flagged for: ${reasonText} (Auto-remove is OFF).`,
      mentions: senderJid ? [senderJid] : []
    });
  }
    return false;
}

async function tryDeleteMessage(sock, groupId, msg) {
    try {
        await sock.sendMessage(groupId, { delete: msg.key });
    } catch (_) {}
}

async function handleBroadcastCommand(sock, chatId, senderJid, text, replyText) {
    const lower = String(text || "").trim().toLowerCase();
    if (!lower.startsWith("/broadcast") && !lower.startsWith("/boradcast")) {
        return false;
    }

    const senderDigits = digitsOnly(senderJid);
    const authorized = EXTRA_ADMINS.includes(senderDigits);
    if (!authorized) {
        console.log(`❌ [BROADCAST DENIED] Sender: ${senderJid} (${senderDigits})`);
        return true;
    }

    const customBody = text.replace(/^\/(broadcast|boradcast)\s*/i, "").trim();
    const defaultFeaturesMsg = [
        "📣 *IFSLS Bot — අලුත් Updates & Features!* 🎓✨",
        "",
        "ළමයෝ, දැන් bot එක තවත් ලේසියෙන් සහ වේගයෙන් පාවිච්චි කරන්න පුළුවන් විදිහට update කරලා තියෙනවා 😊❤️",
        "",
        "🔹 *Quick Menu (`/`):* `/menu` හෝ `/help` විතරක් නෙවෙයි, නිකන් `/` ගැහුවත් commands list එක බලාගන්න පුළුවන්.",
        "🔹 *Typo Suggestions:* Command එකක අකුරු පොඩ්ඩක් වැරදුණොත් හෝ ළඟින් ගියොත්, ඔයා අදහස් කරපු command එක bot එකෙන්ම suggest කරනවා.",
        "🔹 *Keyword Search (`/search`):* Command එකේ නම මතක නැත්නම් `/search birth`, `/search stipend`, `/search jp`, `/search sliit` වගේ word එකකින් search කරන්න පුළුවන්.",
        "🔹 *Online Certificates (`/onlinecertificate`):* `/onlinecertificate` command එකත් update කරලා තියෙනවා — O/L & A/L exam certificates සහ online birth certificate විස්තර/links එතනින් බලාගන්න පුළුවන්.",
        "",
        "ඕනෑම වෙලාවක `/` ගහලා commands ටික බලන්න 😼👍"
    ].join("\n");

    const textToSend = customBody || defaultFeaturesMsg;

    let sentCount = 0;
    for (const gid of TARGET_GROUP_IDS) {
        try {
            await sock.sendMessage(gid, { text: textToSend });
            sentCount++;
            await new Promise((r) => setTimeout(r, 2000));
        } catch (err) {
            console.error(`❌ [BROADCAST ERROR] ${gid}:`, err.message);
        }
    }

    await replyText(`✅ *Broadcast Complete!* Sent to ${sentCount}/${TARGET_GROUP_IDS.length} target groups.`);
    return true;
}

function isForwardedOrVCardMessage(msg) {
    const m = msg && msg.message;
    if (!m) return false;
    const type = Object.keys(m)[0];
    if (type === "contactMessage" || type === "contactsArrayMessage") return true;
    const inner =
        (type && m[type]) ||
        m.extendedTextMessage ||
        m.imageMessage ||
        m.videoMessage ||
        m.documentMessage ||
        m.audioMessage ||
        m.stickerMessage ||
        null;
    const ctx = inner && inner.contextInfo;
    if (ctx && (ctx.isForwarded || Number(ctx.forwardingScore || 0) > 0)) {
        return true;
    }
    return false;
}


function hasSensitiveData(text) {
    const t = String(text || "");
    if (!t.trim()) return null;
    if (/\b(?:0\d{9}|94\d{9}|\+94\d{9})\b/.test(t)) return "Phone Number";
    if (/\b(?:\d{9}[VvXx]|\d{12})\b/.test(t)) return "ID/NIC";
    if (/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(t)) return "Email";
    if (/(?:password|pass|pwd|username|user\s*name|login)\s*[:=]\s*\S+/i.test(t)) return "Credentials";
    return null;
}

async function moderateGroupMessage(sock, msg, groupId, text, replyText) {
  const extraGroups = String(process.env.MODERATION_EXTRA_GROUPS || "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  const allowedGroups = new Set([...TARGET_GROUP_IDS, ...extraGroups]);
  if (!groupId || !groupId.endsWith("@g.us") || !allowedGroups.has(groupId)) {
    return { action: "none", skipped: "not-target-group" };
  }
  const botIsAdmin = await isBotGroupAdminGuard(sock, groupId);
  if (!botIsAdmin) {
    console.log("[MOD_BOT_ADMIN_WARN]", { groupId, botId: sock?.user?.id, botLid: sock?.user?.lid });
  }
    cleanExpiredBans();

    const senderJid = getSenderJid(msg);
    const senderNum = digitsOnly(senderJid) || "member";
    const isAdmin = await isGroupAdmin(sock, groupId, senderJid);

    if (await handleBroadcastCommand(sock, groupId, senderJid, text, replyText)) {
        return true;
    }

    if (isAdmin) {
        return false;
    }

    const trimmedCmd = String(text || "").trim();
    if (trimmedCmd.startsWith("/")) {
        return false;
    }

    // 0. Forwarded messages & vCard (Contact share) blocker
    if (isForwardedOrVCardMessage(msg)) {
        await tryDeleteMessage(sock, groupId, msg);
        await sock.sendMessage(groupId, {
            text: `⚠️ @${senderNum}, මෙම සමූහය තුළ Forwarded messages හෝ Contact Cards (vCard) යැවීම තහනම්!`,
            mentions: senderJid ? [senderJid] : []
        });
        return true;
    }

    // 0.1 Sensitive data auto-delete & warn (Phone, ID/NIC, Email, Username/Password)
    const sensitiveType = hasSensitiveData(text);
    if (sensitiveType) {
        await tryDeleteMessage(sock, groupId, msg);
        await sock.sendMessage(groupId, {
            text: `⚠️ @${senderNum}, Privacy ආරක්ෂාව සඳහා Phone Number, ID (NIC), Email, Username හෝ Password වැනි පෞද්ගලික තොරතුරු (${sensitiveType}) Group එකේ දාන්න එපා!`,
            mentions: senderJid ? [senderJid] : []
        });
        return true;
    }

    // 0.2 Anti-flood protection (6+ messages within 6 seconds + 90s per-user cooldown)
    const hasRealPayload = Boolean(
        (text && String(text).trim().length > 0) ||
        (msg && msg.message && (
            msg.message.imageMessage ||
            msg.message.videoMessage ||
            msg.message.audioMessage ||
            msg.message.documentMessage ||
            msg.message.stickerMessage ||
            msg.message.extendedTextMessage ||
            msg.message.conversation
        ))
    );
    if (hasRealPayload) {
        const floodNow = Date.now();
        const floodKey = `${groupId}_${senderJid}`;
        const recentFlood = (floodWarningTracker.get(floodKey) || []).filter((ts) => floodNow - ts < 6000);
        recentFlood.push(floodNow);
        floodWarningTracker.set(floodKey, recentFlood);
        if (recentFlood.length >= 6) {
            floodWarningTracker.set(floodKey, []);
            global.__ifslsFloodWarnCd = global.__ifslsFloodWarnCd || new Map();
            const lastWarnAt = global.__ifslsFloodWarnCd.get(floodKey) || 0;
            if (floodNow - lastWarnAt >= 90000) {
                global.__ifslsFloodWarnCd.set(floodKey, floodNow);
                await tryDeleteMessage(sock, groupId, msg);
                await sock.sendMessage(groupId, {
                    text: `⚠️ @${senderNum}, එකදිගට messages Flood කරන්න එපා! කරුණාකර සෙමින් message කරන්න.`,
                    mentions: senderJid ? [senderJid] : []
                });
            }
            return true;
        }
    }
    // 1. Sticker / GIF warning
    if (isStickerOrGifMessage(msg)) {
        const key = `${groupId}_${senderJid}`;
        const prev = stickerWarnings.get(key) || 0;
        if (prev === 0) {
            stickerWarnings.set(key, 1);
            await sock.sendMessage(groupId, {
                text:
                    `⚠️ @${senderNum}, මෙම සමූහය තුළ සාමාජිකයන් සදහා කරදරකාරී වන Stickers හෝ GIFs භාවිතය සිමා කර ඇත!\n\n` +
                    `📌 මෙය ඔබගේ *පළමු සහ අවසන් අනතුරු ඇඟවීමයි*. නැවත වතාවක් යොමු කලහොත් 24h ban/remove ක්‍රියාත්මක වේ.`,
                mentions: senderJid ? [senderJid] : []
            });
        } else {
            stickerWarnings.delete(key);
            await banAndMaybeRemove(sock, groupId, senderJid, "Repeated Stickers/GIFs after warning");
        }
        return true;
    }

    const __rawText = String(text || msg?.message?.conversation || msg?.message?.extendedTextMessage?.text || msg?.message?.ephemeralMessage?.message?.extendedTextMessage?.text || "").trim();
    const textLower = __rawText.toLowerCase();
    if (!textLower) return false;

    // 2. Status mention check
    if (
        textLower.includes("mentioned this group") ||
        textLower.includes("in a status") ||
        textLower.includes("තත්වයක් තුළ මෙම සමූහය")
    ) {
        await tryDeleteMessage(sock, groupId, msg);
        await banAndMaybeRemove(sock, groupId, senderJid, "Mentioning group in status");
        return true;
    }

    // 3. Bad words filter
    if (BAD_WORDS.some((w) => textLower.includes(w.toLowerCase()))) {
        await tryDeleteMessage(sock, groupId, msg);
        const warnings = (badWordWarningTracker.get(senderJid) || 0) + 1;
        badWordWarningTracker.set(senderJid, warnings);

        if (warnings === 1) {
            await sock.sendMessage(groupId, {
                text: `⚠️ @${senderNum}, මෙම කණ්ඩායම තුළ අපහාසාත්මක හෝ තහනම් වචන භාවිතය තහනම්! මෙය ඔබගේ *පළමු අවවාදයයි*. 🤬`,
                mentions: senderJid ? [senderJid] : []
            });
        } else {
            await banAndMaybeRemove(sock, groupId, senderJid, "Repeated prohibited/bad words");
        }
        return true;
    }

    // 4. Unauthorized / scam / Telegram / WhatsApp group link filter
    const strictLinkRegex =
        /(https?:\/\/[^\s]+|www\.[^\s]+|[a-zA-Z0-9-]+\.(com|lk|org|net|gov|edu|io|me|info|co|biz|xyz|app|dev)(\/[^\s]*)?|chat\.whatsapp\.com\/[^\s]+)/i;
    if (strictLinkRegex.test(text) || /chat\.whatsapp\.com\/|whatsapp\.com\/channel\/|t\.me\//i.test(text)) {
        const isTelegramLink = textLower.includes("t.me/") || textLower.includes("telegram.me/");
        const isWhatsAppGroupLink = textLower.includes("chat.whatsapp.com");
        const isAllowedEdu =
            textLower.includes("youtube.com") ||
            textLower.includes("youtu.be") ||
            textLower.includes("drive.google.com") ||
            textLower.includes("zoom.us") ||
            textLower.includes("teams.microsoft.com") ||
            textLower.includes("docs.google.com") ||
            textLower.includes("forms.gle") ||
            textLower.includes("classroom.google.com") ||
            textLower.includes("studentloans.mohe.gov.lk") ||
            textLower.includes("mohe.gov.lk") ||
            textLower.includes("facebook.com") ||
            textLower.includes("fb.watch") ||
            textLower.includes("fb.me");

        const scamKeywords = [
            "earn money", "crypto", "forex", "business", "job opportunity",
            "free cash", "marketing", "signals", "trading", "invest",
            "lottery", "win cash", "fast money", "income"
        ];
        const hasScam = scamKeywords.some((k) => textLower.includes(k));

        if (isTelegramLink || isWhatsAppGroupLink || hasScam || !isAllowedEdu) {
            await tryDeleteMessage(sock, groupId, msg);
            const warnings = (linkWarningTracker.get(senderJid) || 0) + 1;
            linkWarningTracker.set(senderJid, warnings);

            if (warnings === 1) {
                await sock.sendMessage(groupId, {
                    text:
                        `⚠️ @${senderNum}\n` +
                        `මෙම කණ්ඩායම තුළ වෙනත් WhatsApp Group ලින්ක්, ටෙලිග්‍රෑම් ලින්ක් හෝ ව්‍යාපාරික දේවල් Share කිරීම තහනම්! ඔයාට group link share කරගන්න අවශ්‍යනම් group admin කෙනෙක් හරහා යොමු කරන්න 🤠.\n\n` +
                        `මෙය ඔබගේ *පළමු අවවාදයයි*. නැවත දැමුවහොත් ගෲප් එකෙන් ඉවත් කරනු ලැබේ කරුණාකර link එක group එකෙන් ඉවත් කරගන්න. 🚫\n\n` +
                        `ඔබට මෙම සමූහය සඳහා අවසර ඇති links වනුයේ පහත සඳහන් links පමණී:\n` +
                        `• studentloans.mohe.gov.lk\n` +
                        `• youtube.com\n` +
                        `• drive.google.com\n` +
                        `• zoom.us\n` +
                        `• teams.microsoft.com\n` +
                        `• docs.google.com\n` +
                        `• forms.gle\n` +
                        `• classroom.google.com\n` +
                        `• facebook.com`,
                    mentions: senderJid ? [senderJid] : []
                });
                        } else {
                await banAndMaybeRemove(sock, groupId, senderJid, "Repeated unauthorized/prohibited links");
            }
            return true;
        }
    }

    // 5. Spam burst detection (6 messages in 10s)
    const now = Date.now();
    const recent = (spamTracker.get(senderJid) || []).filter((ts) => now - ts < SPAM_WINDOW_MS);
    recent.push(now);
    spamTracker.set(senderJid, recent);

    if (recent.length >= SPAM_LIMIT) {
        spamTracker.set(senderJid, []);
        await banAndMaybeRemove(sock, groupId, senderJid, "Spamming (6+ messages in 10s)");
        return true;
    }

    return false;
}
module.exports = {
    banAndMaybeRemove,
    moderateGroupMessage,
    blacklistedUsers,
    EXTRA_ADMINS
};
