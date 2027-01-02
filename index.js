function randomBetweenMs(minMs, maxMs) {
  return Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
}

function getRandomWelcomeJoinDelayMs() {
  return randomBetweenMs(3 * 60 * 1000, 5 * 60 * 1000);
}
function getRandomWelcomeRestGapMs() {
  return randomBetweenMs(3 * 60 * 1000, 5 * 60 * 1000);
}

const fs = require("fs");
const { handleDmFaq } = require("./dmAutoReply");
const { getVerifiedSpecsContext, getSpecsContextWithWebFallback } = require("./laptopSpecsDb");
const path = require("path");

// GITHUB_94_BAILEYS_ENFORCED
function isSriLankan(number) {
    if (!number) return false;
    return String(number).replace(/\D/g, "").startsWith("94");
}

async function resolveJoinPhoneNumber(sock, groupId, part) {
    const candidates = [];
    if (part && typeof part === "object") {
        if (part.phoneNumber) candidates.push(String(part.phoneNumber));
        if (part.pn) candidates.push(String(part.pn));
        if (part.jid) candidates.push(String(part.jid));
        if (part.id) candidates.push(String(part.id));
    } else if (typeof part === "string") {
        candidates.push(part);
    }

    for (const c of candidates) {
        if (c.includes("@s.whatsapp.net")) {
            const digits = c.split("@")[0].replace(/\D/g, "");
            if (digits.length >= 7 && digits.length <= 15) return digits;
        }
    }

    const rawId = typeof part === "string" ? part : (part?.id || part?.jid || "");
    if (rawId.endsWith("@lid") && sock?.signalRepository?.lidMapping?.getPNForLID) {
        try {
            const pn = await sock.signalRepository.lidMapping.getPNForLID(rawId);
            if (pn) {
                const digits = String(pn).split("@")[0].replace(/\D/g, "");
                if (digits.length >= 7 && digits.length <= 15) return digits;
            }
        } catch (_) {}
    }

    if (groupId && sock?.groupMetadata) {
        try {
            const meta = await Promise.race([sock.groupMetadata(groupId), new Promise((_, rej) => setTimeout(() => rej(new Error("META_TIMEOUT")), 2500))]);
            const found = (meta?.participants || []).find((m) => m.id === rawId || m.lid === rawId);
            if (found?.phoneNumber) {
                const digits = String(found.phoneNumber).split("@")[0].replace(/\D/g, "");
                if (digits.length >= 7 && digits.length <= 15) return digits;
            }
            if (found?.id && found.id.endsWith("@s.whatsapp.net")) {
                const digits = found.id.split("@")[0].replace(/\D/g, "");
                if (digits.length >= 7 && digits.length <= 15) return digits;
            }
        } catch (_) {}
    }

    return null;
}

async function handleNonSriLankanOnGroupAdd(sock, groupId, participants) {
    const kickedSet = new Set();
    for (const part of participants || []) {
        const userId = typeof part === "string" ? part : (part?.id || part?.jid);
        if (!userId) continue;

        const actualNumber = await resolveJoinPhoneNumber(sock, groupId, part);
        if (actualNumber && !isSriLankan(actualNumber)) {
            const name = (typeof part === "object" && (part.notify || part.name || part.pushName)) || userId.split("@")[0];
            kickedSet.add(userId);
            try {
                await sock.sendMessage(groupId, {
                    text: `@${userId.split("@")[0]} (*${name}*), අනේ sorry ළමයෝ 🥺❤️ මේ group එකට +94 (Sri Lanka) numbers විතරයි join වෙන්න පුළුවන්, ඒකයි ඔයාව remove කරන්න වුණේ 🥹❤️ හොඳ ළමයා වගේ තේරුම් ගන්න 🌚❤️`,
                    mentions: [userId]
                });
            } catch (msgErr) {
                console.error("⚠️ [NON-94 MSG FAILED]:", msgErr.message);
            }
            try {
                await sock.groupParticipantsUpdate(groupId, [userId], "remove");
                console.log("🚫 [NON-94 REMOVED]:", userId, "| Number:", actualNumber, "| Group:", groupId);
            } catch (remErr) {
                console.error("⚠️ [NON-94 REMOVE FAILED]:", userId, remErr.message);
            }
        }
    }
    return kickedSet;
}

function buildWelcomeForUser(displayLabel, useAtPrefix = true, groupId = "") {
    const cleanLabel = String(displayLabel || "student").trim();
    const greetingTarget = useAtPrefix ? ("@" + cleanLabel.replace(/^@+/, "")) : ("*" + cleanLabel + "*");
    if (groupId === "120363414040150306@g.us") { const __tpl="📣 *Welcome to IFSLS Appeal Group* 📣\n\n👋 ආයුබෝවන් {name},\n\nමේ group එක Appeal සම්බන්ධ updates සහ සාකච්ඡා සඳහා විතරයි.\n\n🗓️ *Appeal Open:* 01.01.2027\n⏰ *Appeal Deadline:* 31.01.2027\n\n📧 Appeal procedure එක ඔයාගේ *personal mail* එකට එනවා. ඒක ගැන අවධානයෙන් ඉන්න, mail එක miss කරගන්න එපා. Spam / Junk folder එකත් check කරන්න.\n\n📝 *Results Analyse Form එකත් fill කරන්න*\nඔයාගේ result එකයි Z-score එකයි දාලා මේ form එක fill කරොත්, campus අනුව cutoff analyse එක හරියටම හදාගන්න අපිට ලේසි වෙනවා. ඒක appeal එකේදී degree තෝරගන්න ඔයාලටම තමයි උදව් වෙන්නේ 😊\n👉 https://forms.gle/e9orFT7T9BW1FFyb7\n\nදැනටම fill කරලා නම් ආයෙ fill කරන්න ඕනේ නෑ හොඳේ.\n\n📊 මේ group එකේ bot ගෙන් වැඩ කරන්නේ මේ commands විතරයි:\n- */cutoff* - campus එකක cutoff බලන්න\n  උදා: /cutoff sliit\n- */cutoff* Z-score එකත් එක්ක\n  උදා: /cutoff sliit 1.2\n- */zcheck* - ඔයාගේ Z-score එක check කරන්න\n\n⚠️ කරුණාකර group එකේ spam, අනවශ්‍ය links දාන්න එපා.\nප්‍රශ්නයක් තියනවා නම් admins ලට කියන්න.\n\n🤖 _System Generated Message. Please do not reply._"; return { firstMsg: __tpl.replace("{name}", greetingTarget), secondMsg: "" }; }
    if (groupId === "120363432480567113@g.us" || groupId === "120363432175899527@g.us") { const __tpl12="🎓✨ *WELCOME TO IFSLS* ✨🎓\n*12th INTAKE MAIN GROUP*\n\n👋 Hello / ආයුබෝවන් {name}\n\nPlease follow these guidelines to maintain a good learning environment.\nකරුණාකර සමූහයේ යහපැවැත්ම උදෙසා පහත නීති පිළිපදින්න.\n\n━━━━━━━━━━━━━━━\n📌 *GROUP RULES / නීති මාලාව*\n━━━━━━━━━━━━━━━\n1️⃣ Be respectful to everyone.\nසියලුම සාමාජිකයින්ට ගෞරවයෙන් සලකන්න.\n\n2️⃣ 🚫 No spamming or flooding.\nඅනවශ්‍ය පණිවිඩ යැවීමෙන් වළකින්න.\n\n3️⃣ 🚫 No unauthorized links.\nවෙනත් WhatsApp / Telegram / business links තහනම්. අධ්‍යාපනික links වලට විතරක් අවසරයි.\n\n4️⃣ 🚫 Stickers සහ GIFs දාන්න එපා.\nNo stickers or GIFs allowed in the group.\n\n5️⃣ 👤 එක number එකකින් ඉන්න පුළුවන් එක group එකක විතරයි.\nඒ number එක අනිත් group එකකත් හිටියොත් system එකෙන් auto remove වෙනවා.\n\n6️⃣ 🇱🇰 +94 numbers විතරයි allow කරන්නේ.\nවෙනත් රටවල numbers system එකෙන් auto remove වෙනවා.\n\n7️⃣ 🎓 ප්‍රශ්න තියනවා නම් admins ලව සම්බන්ධ කරගන්න.\n\n⚠️ Rules කැඩුවොත් system එකෙන් auto permanent ban වෙනවා.\n\n━━━━━━━━━━━━━━━\n🤖 *SMART BOT COMMANDS*\n━━━━━━━━━━━━━━━\nGroup එක ඇතුළේ command එක type කරලා send කරන්න.\n⚠️ මේ number එකට direct message එවන්න එපා.\n\n📚 *තොරතුරු*\n▸ */menu* - සියලුම commands\n▸ */about* - IFSLS ගැන\n▸ */faq-si* | */faq-en* - නිතර අසන ප්‍රශ්න\n▸ */eligibility* - සුදුසුකම්\n▸ */stipend* - ශිෂ්‍යාධාර දීමනා\n▸ */conditions* - පිළිපැදිය යුතු නීති\n\n📝 *අයදුම් කිරීම*\n▸ */applysteps* - අයදුම් කරන පියවර\n▸ */afterapplysteps* - අයදුම් කිරීමෙන් පසු\n▸ */applycenters* - අයදුම් මධ්‍යස්ථාන\n▸ */ministrycontact* - Ministry contact\n▸ */ugccancel* - UGC registration cancel\n\n🎓 *Campus සහ Z-Score*\n▸ */cutoff* - Z-score අනුව campus තෝරගන්න\n▸ */campusesweb* - official campus websites\n▸ Campus එකේ නමට කලින් / දාන්න\n  උදා: */sliit* */nsbm* */cinec*\n\n💻 *අමතර*\n▸ */laptopguide* - AI laptop guide\n▸ */jobs* - internships සහ jobs\n▸ */boarding* - බෝඩිම් / accommodation\n\n📄 *Guide Books*\n🇱🇰 */guidepdf-si*  🌍 */guidepdf-ta*  🇬🇧 */guidepdf-en*\n\n💡 දැන්ම group එකට ගිහින් */menu* කියලා type කරලා බලන්න 😎\n\n━━━━━━━━━━━━━━━\n📞 *ADMINS & CONTACTS*\n━━━━━━━━━━━━━━━\n🛠️ *AI Agent Programmer*\n▸ Yasho — 076 206 8122\n\n🎓 *SLIIT Campus*\n▸ Chathuranga — 076 120 0261\n▸ Yasiru — 071 087 5268\n▸ Vidushi — 078 621 5746\n▸ Manuja — 078 532 5617\n▸ Rusindu — 075 113 2588\n\n🎓 *Horizon Campus*\n▸ Yasho — 076 206 8122\n▸ Lahiru — 077 375 1413\n\n🎓 *CINEC Campus*\n▸ Isuru — 076 063 0712\n\n🎓 *SLTC Campus*\n▸ Suwani — 071 197 2394\n\n🎓 *NSBM Campus*\n▸ Maleesha Amashan — 071 104 6155\n\nThank you! / ස්තූතියි! 🙏\n🤖 _System Generated Message. Please do not reply._"; return { firstMsg: __tpl12.replace("{name}", greetingTarget), secondMsg: "" }; }
    const firstMsg =
        "🎓 *Welcome to IFSLS 11th INTAKE MAIN GROUP* 🎓\n\n" +
        "👋 Hello / ආයුබෝවන් " + greetingTarget + ",\n\n" +
        "Please follow these group guidelines to maintain a good learning environment.\n" +
        "කරුණාකර සමූහයේ යහපැවැත්ම උදෙසා පහත නීති මාලාව පිළිපදින්න.\n\n" +
        "*GROUP RULES / නීති මාලාව:*\n" +
        "1️⃣ Be respectful to everyone.\n(සියලුම සාමාජිකයින්ට ගෞරවයෙන් සලකන්න.)\n\n" +
        "2️⃣ 🚫 No Spamming or flooding messages.\n(අනවශ්‍ය පණිවිඩ යැවීමෙන් වළකින්න.)\n\n" +
        "3️⃣ 🚫 No unauthorized links (Other WhatsApp groups, Telegram, Scam/Business links). Only educational links are allowed.\n(වෙනත් WhatsApp Group, Telegram හෝ ව්‍යාපාරික ලින්ක් දැමීම සපුරා තහනම්. අවසරලත් අධ්‍යාපනික ලින්ක් සඳහා පමණක් අවසර ඇත.)\n\n" +
        "4️⃣ 🎓 For further questions regarding student loans, please contact the group admins. Please watch the YouTube playlist below for more information.\n(ශිෂ්‍ය ණය පිළිබඳ වැඩිදුර ප්‍රශ්න සඳහා සමූහයේ Admin වරුන් සම්බන්ධ කරගන්න. ණය පිළිබඳ සියලුම තොරතුරු දැනගැනීමට පහත YouTube Playlist එක අනිවාර්යයෙන්ම නරඹන්න.)\n" +
        "📺 *YouTube Playlist:* https://youtube.com/playlist?list=PL-ZbzAh0pKykpa-odcUrDEg94PBbTQp9M&si=F9L3Spy-pLZJq31n\n\n" +
        "⚠️ *Note:* Breaking these rules will result in an automatic permanent ban by the system.\n(මෙම නීති කඩකරන අයව පද්ධතිය මගින් ස්වයංක්‍රීයව සමූහයෙන් ඉවත් කරනු ලැබේ.)\n\n" +
        "Thank you! / ස්තූතියි!\n" +
        "🤖 _System Generated Message. Please do not reply._";

    const secondMsg =
        "🤖 *Smart Bot Commands IFSLS Group Only Don't Send Direct Message to this Number (ස්වයංක්‍රීය සහය)* 🤖\n\n" +
        "ළමයි ඔයාලට ශිෂ්‍ය ණය ගැන අවශ්‍ය මූලික තොරතුරු ක්ෂණිකව Bot හරහා දැන් ලබාගන්න පුළුවන්. ඒ සඳහා *Group එක ඇතුළට ගොස්* / type කරලා පහත Commands ටයිප් කරලා send කරන්න.\n\n" +
        "📌 */faq-si* - නිතර අසනු ලබන ප්‍රශ්න (සිංහල)\n" +
        "📌 */faq-en* - නිතර අසනු ලබන ප්‍රශ්න (English)\n" +
        "📊 */cutoff* - Z-Score based campus selection (previous intake students Z-Score අනුව, official cutoff පමණක් නොවේ)\n" +
        "📌 */menu* - සියලුම විස්තර සහ Commands බලාගැනීමට.\n" +
        "📌 */about* - IFSLS ගැන විස්තර.\n" +
        "📌 */eligibility* - ණය ලබාගැනීමේ සුදුසුකම්.\n" +
        "📌 */stipend* - ශිෂ්‍යාධාර දීමනා පිළිබඳව.\n" +
        "📌 */conditions* - Degree හදාරන කාලය තුලදි පිලිපැදිය යුතු නීති.\n" +
        "📌 */applycenters* - Apply කීරිමේ මධ්‍යස්ථාන පිළිබඳ විස්තර.\n" +
"💻 */laptopguide* - AI Laptop Guide (recommend / compare / buyingguide / fullguide)\n" +
"🌐 */campusesweb* (or */webcampus*) - Verified Official Campus Website Links\n" +
        "📌 */applysteps* - අයදුම් කිරීමේ පියවර.\n" +
        "📌 */afterapplysteps* - අයදුම් කිරීමෙන් පසු පියවර.\n" +
        "📌 */ministrycontact* - Ministry Department එක contact කර ගැනීම සදහා\n\n" +
        "📌 */ugccancel* - UGC Registration Cancel කිරීම සදහා\n" +
        "💻 */laptopguide* - AI Laptop Guide (recommend / compare / buyingguide / fullguide)\n🌐 */campusesweb* (or */webcampus*) - Verified Official Campus Website Links\n" +
        "📌 */jobs* - Internships සහ Jobs විස්තර\n" +
        "📌 */boarding* - බෝඩිම් / Accommodation Web & Video\n\n" +
        "📄 *Guide Books (භාෂා 3):*\n" +
        "🇱🇰 */guidepdf-si* (සිංහල මාර්ගෝපදේශකය)\n" +
        "🌍 */guidepdf-ta* (දෙමළ මාර්ගෝපදේශකය)\n" +
        "🇬🇧 */guidepdf-en* (ඉංග්‍රීසි මාර්ගෝපදේශකය)\n\n" +
        "🏫 *කැම්පස් වල ඔයාලට දෙන Degrees වලට අදාල විස්තර බලාගන්න අවශ්‍යනම් කැම්පස් එකේ නමට කලින් / දාලා campus නම ගෲප් එකට සෙන්ඩ් කරන්න.*\n" +
        "(උදාහරණ: */sliit*, */nsbm*, */cinec*, */saegis*)\n\n" +
        "💡 *දැන්ම Group එකට ගිහින් /menu කියලා Type කරලා බලන්නකො ළමයි!* 😎";

    return { firstMsg, secondMsg };
}

async function resolveWelcomeIdentity(sock, u, targetJid) {
    const rawDigits = String((u && u.digits) || targetJid.split("@")[0] || "").split(":")[0].replace(/\D/g, "");
    let phoneJid = targetJid.endsWith("@s.whatsapp.net") ? targetJid : "";
    let phoneDigits = phoneJid ? rawDigits : "";
    let mentionJid = targetJid;
    let userName = "";

    const isUsableName = (val) => {
        if (!val) return false;
        const s = String(val).trim();
        if (!s || s === "." || s === "~") return false;
        if (/^[+\d\s()-]+$/.test(s)) return false;
        return true;
    };

    const directNames = [u?.name, u?.pushName, u?.notify, u?.verifiedName];
    for (const n of directNames) {
        if (isUsableName(n)) { userName = String(n).trim(); break; }
    }

    if (!phoneJid && targetJid.endsWith("@lid")) {
        try {
            const mappedPn = await sock?.signalRepository?.lidMapping?.getPNForLID?.(targetJid);
            if (mappedPn) {
                const pnStr = String(mappedPn).includes("@") ? String(mappedPn) : (String(mappedPn).replace(/\D/g, "") + "@s.whatsapp.net");
                const pnDigits = pnStr.split("@")[0].split(":")[0].replace(/\D/g, "");
                if (pnDigits) {
                    phoneJid = pnDigits + "@s.whatsapp.net";
                    phoneDigits = pnDigits;
                }
            }
        } catch (_) {}
    }

    if (u && u.groupId) {
        try {
            const meta = await sock.groupMetadata(u.groupId);
            for (const p of meta?.participants || []) {
                const pIds = [p?.id, p?.jid, p?.lid, p?.phoneNumber].filter(Boolean).map(String);
                const matches = pIds.some((id) => {
                    if (id === targetJid || (phoneJid && id === phoneJid)) return true;
                    const d = id.split("@")[0].split(":")[0].replace(/\D/g, "");
                    return d && ((rawDigits && d === rawDigits) || (phoneDigits && d === phoneDigits));
                });
                if (!matches) continue;

                for (const id of pIds) {
                    if (id.endsWith("@s.whatsapp.net")) {
                        const d = id.split("@")[0].split(":")[0].replace(/\D/g, "");
                        if (d) { phoneJid = d + "@s.whatsapp.net"; phoneDigits = d; }
                    }
                }
                if (!userName) {
                    for (const n of [p?.notify, p?.name, p?.verifiedName]) {
                        if (isUsableName(n)) { userName = String(n).trim(); break; }
                    }
                }
                break;
            }
        } catch (_) {}
    }

    if (!userName) {
        const stores = [sock?.contacts, sock?.store?.contacts].filter((s) => s && typeof s === "object");
        const lookupKeys = [targetJid, phoneJid].filter(Boolean);
        for (const st of stores) {
            for (const k of lookupKeys) {
                const c = st[k];
                if (c) {
                    for (const n of [c?.notify, c?.name, c?.verifiedName]) {
                        if (isUsableName(n)) { userName = String(n).trim(); break; }
                    }
                }
                if (userName) break;
            }
            if (userName) break;
        }
    }

    if (phoneJid) mentionJid = phoneJid;
    const fallbackDigits = phoneDigits || rawDigits || "student";
    return { userName, phoneDigits, fallbackDigits, mentionJid };
}


function extractPhoneDigitsFromWelcome(u, identity, targetJid) {
  const candidates = [
    identity && identity.phoneDigits,
    identity && identity.fallbackDigits,
    identity && identity.mentionJid,
    identity && identity.phoneJid,
    u && u.phoneNumber,
    u && u.phoneDigits,
    u && u.digits,
    u && u.pn,
    u && u.jid,
    targetJid
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const str = String(raw);
    if (str.endsWith("@lid")) continue;
    const head = str.split("@")[0].split(":")[0];
    let d = head.replace(/\D/g, "");
    if (!d) continue;
    if (d.length === 10 && d.startsWith("0")) {
      d = "94" + d.slice(1);
    }
    if (d.length >= 9 && d.length <= 15) {
      return d;
    }
  }
  return null;
}


function isVoiceStickerMessage(msg) {
  if (!msg || !msg.message) return false;
  const unwrap = (obj) => {
    let cur = obj;
    for (let i = 0; i < 5 && cur; i++) {
      if (cur.ephemeralMessage && cur.ephemeralMessage.message) cur = cur.ephemeralMessage.message;
      else if (cur.viewOnceMessage && cur.viewOnceMessage.message) cur = cur.viewOnceMessage.message;
      else if (cur.viewOnceMessageV2 && cur.viewOnceMessageV2.message) cur = cur.viewOnceMessageV2.message;
      else if (cur.viewOnceMessageV2Extension && cur.viewOnceMessageV2Extension.message) cur = cur.viewOnceMessageV2Extension.message;
      else break;
    }
    return cur || {};
  };
  const m = unwrap(msg.message);
  const sm = m.stickerMessage;
  if (sm) {
    try { console.log("🔎 [STICKER_KEYS]", Object.keys(sm).join(","), "mime=" + (sm.mimetype || "")); } catch (_) {}
    if (sm.isVoice || sm.voice || sm.hasAudio || sm.audio || sm.ptt) return true;
    const mime = String(sm.mimetype || "").toLowerCase();
    if (mime.includes("audio") || mime.includes("ogg") || mime.includes("opus") || mime.includes("mp4") || mime.includes("webm")) return true;
    const ctx = sm.contextInfo || m.messageContextInfo;
    if (/voice|audio|ptt|opus|ogg/i.test(JSON.stringify(sm))) return true;
    if (ctx && /voice|audio|ptt/i.test(JSON.stringify(ctx))) return true;
  }
  const am = m.audioMessage;
  if (am && (am.isSticker || am.sticker || am.stickerSent)) return true;

  // Check if messageContextInfo itself carries voice sticker metadata without top-level stickerMessage
  const mci = m.messageContextInfo || (msg.message && msg.message.messageContextInfo);
  if (mci) {
    const mciStr = JSON.stringify(mci);
    if (/voiceSticker|isVoiceSticker|voice_sticker/i.test(mciStr)) return true;
  }
  return false;
}


global.__botAdminCache = global.__botAdminCache || new Map();
async function __isBotGroupAdmin(sock, groupId) {
  try {
    if (!groupId || !String(groupId).endsWith("@g.us")) return false;
    const now = Date.now();
    const cached = global.__botAdminCache.get(groupId);
    if (cached && now - cached.ts < 120000) return cached.isAdmin;
    const meta = await sock.groupMetadata(groupId);
    const botId = String(sock?.user?.id || "").split("@")[0].split(":")[0].replace(/\D/g, "");
    const botLid = String(sock?.user?.lid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
    let isAdmin = false;
    for (const pt of (meta?.participants || [])) {
      const role = pt?.admin;
      if (role !== "admin" && role !== "superadmin") continue;
      for (const c of [pt?.id, pt?.jid, pt?.lid].filter(Boolean)) {
        const d = String(c).split("@")[0].split(":")[0].replace(/\D/g, "");
        if ((botId && d === botId) || (botLid && d === botLid)) {
          isAdmin = true;
          break;
        }
      }
      if (isAdmin) break;
    }
    global.__botAdminCache.set(groupId, { ts: now, isAdmin });
    return isAdmin;
  } catch (_) {
    return false;
  }
}

async function sendWelcomeInboxToUsers(sock, list, checkBlacklistFn) {
    sock = global.__welcomeSock || sock;
    const wsState = sock && sock.ws ? sock.ws.readyState : undefined;
    if (!sock || !sock.user || (typeof wsState === "number" && wsState !== 1)) {
        return;
    }
    if (list.length > 10) {
        for (let i = 0; i < list.length; i += 10) {
            await sendWelcomeInboxToUsers(sock, list.slice(i, i + 10), checkBlacklistFn);
            if (i + 10 < list.length) await new Promise((r) => setTimeout(r, 60000 + Math.floor(Math.random() * 30000)));
        }
        return;
    }
    if (list.length > 1 && list[0] && list[0].groupId && list.every((x) => x.groupId === list[0].groupId)) {
        const gid = list[0].groupId;
        const tags = []; const mentions = [];
        for (const u of list) {
            if (checkBlacklistFn && checkBlacklistFn(u.jid)) continue;
            const tj = u && u.jid ? String(u.jid) : (u && u.digits ? String(u.digits) + "@lid" : null);
            if (!tj) continue;
            const idn = await resolveWelcomeIdentity(sock, u, tj);
            const digs = String(idn.fallbackDigits || "").replace(/\D/g, "");
            if (digs) tags.push("@" + digs);
            if (idn.mentionJid) mentions.push(idn.mentionJid);
        }
        if (tags.length) {
            const w = buildWelcomeForUser(tags.join(", "), false, gid);
            const text = w.firstMsg + (w.secondMsg ? String.fromCharCode(10,10) + w.secondMsg : "");
            await sock.sendMessage(gid, { text, mentions });
            console.log("👋 [WELCOME GROUP BATCH SENT] Group:", gid, "| Count:", tags.length);
        }
        return;
    }
    for (const u of list) {
        if (checkBlacklistFn && checkBlacklistFn(u.jid)) continue;
        const targetJid = u && u.jid ? String(u.jid) : (u && u.digits ? String(u.digits) + "@lid" : null);
        if (!targetJid) continue;

        const { userName, fallbackDigits, mentionJid } = await resolveWelcomeIdentity(sock, u, targetJid);
        const dmLabel = userName || fallbackDigits;
        const { firstMsg, secondMsg } = buildWelcomeForUser(dmLabel, !userName, u.groupId);

        let delivered = false;
        try {
            throw new Error("DM_DISABLED_GROUP_ONLY");
            await sock.sendMessage(targetJid, { text: firstMsg });
            await new Promise((r) => setTimeout(r, 2500));
            if (secondMsg) await sock.sendMessage(targetJid, { text: secondMsg });
            console.log("📩 [WELCOME DM SENT] To:", targetJid, "| Name:", userName || "(none)", "| Fallback:", fallbackDigits);
            delivered = true;
        } catch (err) { // WELCOME_WS_CLOSED_BREAK
 const msg=String(err&&err.message||err||'');
 console.error('⚠️ [WELCOME DM FAILED] To:',targetJid,':',msg);
 if(/connection closed|ws not open|closed/i.test(msg))break;
 }
        if (!delivered && u && u.groupId) {
            try {
                const { firstMsg: grpFirst, secondMsg: grpSecond } = buildWelcomeForUser(fallbackDigits, true, u.groupId);
                const mentionText = grpFirst + (grpSecond ? String.fromCharCode(10,10) + grpSecond : "");
                await sock.sendMessage(u.groupId, { text: mentionText, mentions: [mentionJid] });
                console.log("👋 [WELCOME GROUP FALLBACK SENT] Group:", u.groupId, "| Mention:", mentionJid, "| Name:", userName || "(none)");
            } catch (gErr) {
                console.error("❌ [WELCOME FALLBACK ERROR]:", gErr.message);
            }
        }
        await new Promise((r) => setTimeout(r, 45000 + Math.floor(Math.random() * 45000)));
    }
}


function __safeIsUserBlacklisted(jid) {
    if (typeof isUserBlacklisted === "function" && isUserBlacklisted !== __safeIsUserBlacklisted) {
        return global.isUserBlacklisted(jid);
    }
    if (!jid || typeof blacklistedUsers !== "object" || !blacklistedUsers) return false;
    const now = Date.now();
    const digits = String(jid).split("@")[0].split(":")[0].replace(/\D/g, "");
    for (const [k, exp] of Object.entries(blacklistedUsers)) {
        if (!exp || now > exp) continue;
        const kDigits = String(k).split("@")[0].split(":")[0].replace(/\D/g, "");
        if (k === jid || (digits && kDigits === digits)) return true;
    }
    return false;
}
global.isUserBlacklisted = __safeIsUserBlacklisted;


function getParticipantJid(p) {
    if (!p) return "";
    if (typeof p === "string") return p;
    return p.jid || p.id || p.lid || "";
}
global.getParticipantJid = getParticipantJid;

if (typeof startWelcomeBatchScheduler === "function") {
    global.startWelcomeBatchScheduler = startWelcomeBatchScheduler;
}


const WELCOME_JOIN_DELAY_MS = getRandomWelcomeJoinDelayMs();
const WELCOME_REST_GAP_MS = getRandomWelcomeRestGapMs();
const WELCOME_CHECK_INTERVAL_MS = 30 * 1000;
global.pendingWelcomeByGroup = global.pendingWelcomeByGroup || new Map();
const pendingWelcomeByGroup = global.pendingWelcomeByGroup;
global.__welcomeBatchTimerStarted = global.__welcomeBatchTimerStarted || false;
global.__lastWelcomeSentAt = global.__lastWelcomeSentAt || 0;

function __getParticipantJid(p) {
    if (!p) return "";
    if (typeof p === "string") return p;
    return p.jid || p.id || p.lid || "";
}

function __getUserDigits(jid) {
    return String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function __isUserBlacklisted(jid) {
    if (!jid || typeof blacklistedUsers !== "object") return false;
    const now = Date.now();
    const digits = __getUserDigits(jid);
    for (const [k, exp] of Object.entries(blacklistedUsers)) {
        if (!exp || now > exp) continue;
        if (k === jid || (digits && __getUserDigits(k) === digits)) return true;
    }
    return false;
}

async function flushWelcomeBatches(sock) {
    sock = global.__welcomeSock || sock;
    const wsState = sock && sock.ws ? sock.ws.readyState : undefined;
    if (!sock || !sock.user || (typeof wsState === "number" && wsState !== 1)) {
        return;
    }
    const now = Date.now();
    if (now - (global.__lastWelcomeSentAt || 0) < getRandomWelcomeRestGapMs()) {
        return;
    }

    const blFn = typeof __isUserBlacklisted === "function"
        ? __isUserBlacklisted
        : (typeof global.isUserBlacklisted === "function" ? global.isUserBlacklisted : () => false);

    for (const [groupId, usersMap] of pendingWelcomeByGroup.entries()) {
        if (!usersMap || usersMap.size === 0) continue;

        const readyUsers = [];
        for (const [userKey, userObj] of Array.from(usersMap.entries())) {
            const joinedAt = (userObj && typeof userObj.joinedAt === "number")
                ? userObj.joinedAt
                : (now - getRandomWelcomeJoinDelayMs());

            if (now - joinedAt < getRandomWelcomeJoinDelayMs()) {
                continue;
            }

            if (readyUsers.length >= 10) break;
            readyUsers.push(userObj);
            usersMap.delete(userKey);
        }
        if (usersMap.size === 0) pendingWelcomeByGroup.delete(groupId);
        const filtered = readyUsers.filter((u) => !(blFn && blFn(u?.jid)));
        if (filtered.length) {
            await sendWelcomeInboxToUsers(sock, filtered, blFn);
            global.__lastWelcomeSentAt = Date.now();
            return;
        }
        if (readyUsers.length) return;
        if (false) {
        }
    }
}

function startWelcomeBatchScheduler(sock) {
    if (sock) global.__welcomeSock = sock;
    if (global.__welcomeBatchTimerStarted) return;
    global.__welcomeBatchTimerStarted = true;
    setInterval(() => {
        flushWelcomeBatches(sock).catch((e) => console.error("[welcome-timer]", e.message));
    }, WELCOME_CHECK_INTERVAL_MS);
}
global.flushWelcomeBatches = flushWelcomeBatches;
global.startWelcomeBatchScheduler = startWelcomeBatchScheduler;

const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    getContentType
} = require("@whiskeysockets/baileys");
const pino = require("pino");
const qrcode = require("qrcode-terminal");
const Groq = require("groq-sdk");

const {
    handleCalculatorCommand,
    handleCommonQuestionAutoReply,
    buildBotStatusReport
} = require("./features");
const { handleCutoffFeature } = require("./cutoffFeature");
const { moderateGroupMessage, blacklistedUsers, EXTRA_ADMINS, banAndMaybeRemove } = require("./moderationFeature");

// === INTAKE 12 SINGLE-GROUP RULE (NON-ADMIN ONLY) ===
const INTAKE_12_GROUP_IDS = [
  "120363432175899527@g.us",
  "120363432480567113@g.us"
];

function __extractDigitsList(ids) {
    const out = new Set();
    for (const raw of ids) {
        if (!raw) continue;
        const s = String(raw);
        out.add(s);
        const d = s.split("@")[0].split(":")[0].replace(/\D/g, "");
        if (d) out.add(d);
    }
    return out;
}

async function __enforceIntake12SingleGroup(sock, update) {
    try {
        if (!update || update.action !== "add") return;
        const groupId = update.id;
        if (!groupId || !INTAKE_12_GROUP_IDS.includes(groupId)) return;

        const targetMeta = await sock.groupMetadata(groupId);
        const targetAdmins = new Set();
        for (const p of targetMeta?.participants || []) {
            if (p?.admin === "admin" || p?.admin === "superadmin") {
                for (const id of [p?.jid, p?.phoneNumber, p?.id, p?.lid]) {
                    if (id) {
                        targetAdmins.add(String(id));
                        const d = String(id).split("@")[0].split(":")[0].replace(/\D/g, "");
                        if (d) targetAdmins.add(d);
                    }
                }
            }
        }

        const otherIntake12Ids = INTAKE_12_GROUP_IDS.filter((id) => id !== groupId);
        if (otherIntake12Ids.length === 0) return;

        const otherSnapshots = [];
        for (const ogid of otherIntake12Ids) {
            try {
                const ometa = await sock.groupMetadata(ogid);
                const memberTokens = new Set();
                for (const op of ometa?.participants || []) {
                    for (const id of [op?.jid, op?.phoneNumber, op?.id, op?.lid]) {
                        if (id) {
                            memberTokens.add(String(id));
                            const d = String(id).split("@")[0].split(":")[0].replace(/\D/g, "");
                            if (d) memberTokens.add(d);
                        }
                    }
                }
                otherSnapshots.push({ ogid, subject: ometa?.subject || ogid, memberTokens });
            } catch (_) {}
        }

        for (const participant of update.participants || []) {
            const pStr = String(participant);
            const pDigits = pStr.split("@")[0].split(":")[0].replace(/\D/g, "");
            const tokens = __extractDigitsList([pStr, pDigits]);

            let isAdmin = false;
            for (const t of tokens) {
                if (targetAdmins.has(t)) {
                    isAdmin = true;
                    break;
                }
            }
            if (isAdmin) continue;

            let matchedGroup = null;
            for (const snap of otherSnapshots) {
                for (const t of tokens) {
                    if (snap.memberTokens.has(t)) {
                        matchedGroup = snap.subject;
                        break;
                    }
                }
                if (matchedGroup) break;
            }

            if (matchedGroup) {
                const tag = pDigits ? `@${pDigits}` : `@${pStr.split("@")[0]}`;
                await sock.sendMessage(groupId, {
                    text: `⚠️ ${tag} — ඔබ දැනටමත් *${matchedGroup}* (Intake 12) group එකේ සිටින බැවින්, Non-admin සාමාජිකයෙකුට එක Intake 12 group එකකට පමණක් සිටිය හැක.`,
                    mentions: [pStr]
                });
                try {
                    await sock.groupParticipantsUpdate(groupId, [pStr], "remove");
                } catch (_) {}
            }
        }
    } catch (_) {}
}

if (typeof fs === "undefined") { global.fs = require("fs"); }
if (typeof path === "undefined") { global.path = require("path"); }


const __knownNamesFile = path.join(__dirname, "known_usernames.json");
const __dupKnownNames = global.__ifslsKnownNames || new Map();
global.__ifslsKnownNames = __dupKnownNames;

try {
    if (fs.existsSync(__knownNamesFile)) {
        const rawJson = JSON.parse(fs.readFileSync(__knownNamesFile, "utf8"));
        if (rawJson && typeof rawJson === "object") {
            for (const [k, v] of Object.entries(rawJson)) {
                if (k && v) __dupKnownNames.set(String(k), String(v));
            }
        }
    }
} catch (_) {}

let __saveTimer = null;
function __scheduleSaveKnownNames() {
    if (__saveTimer) return;
    __saveTimer = setTimeout(() => {
        __saveTimer = null;
        try {
            const obj = Object.fromEntries(__dupKnownNames.entries());
            fs.writeFileSync(__knownNamesFile, JSON.stringify(obj, null, 2), "utf8");
        } catch (_) {}
    }, 1500);
}

function __recordKnownName(jidLike, nameVal) {
    const cleanName = String(nameVal || "").trim();
    if (!cleanName || cleanName === "Unknown User") return;
    let changed = false;
    for (const raw of (Array.isArray(jidLike) ? jidLike : [jidLike])) {
        if (!raw) continue;
        const s = String(raw);
        const d = s.split("@")[0].split(":")[0].replace(/\D/g, "");
        if (d && __dupKnownNames.get(d) !== cleanName) {
            __dupKnownNames.set(d, cleanName);
            changed = true;
        }
    }
    if (changed) __scheduleSaveKnownNames();
}

function __lookupKnownName(phoneDigits, lidDigits, fallbackMetaName) {
    const metaClean = String(fallbackMetaName || "").trim();
    if (metaClean && metaClean !== "Unknown User") {
        return metaClean;
    }
    if (phoneDigits && __dupKnownNames.has(phoneDigits)) return __dupKnownNames.get(phoneDigits);
    if (lidDigits && __dupKnownNames.has(lidDigits)) return __dupKnownNames.get(lidDigits);
    return "";
}


async function askPollinationsAI(messages) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch("https://text.pollinations.ai/openai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "openai",
        messages
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      throw new Error(`Pollinations HTTP ${res.status}`);
    }
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || "";
  } finally {
    clearTimeout(timeout);
  }
}

async function askOpenRouterAI(messages) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error("OPENROUTER_API_KEY missing");
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey.trim()}`,
        "HTTP-Referer": "https://github.com/Yashohara128/whatsapp-baileys-bot",
        "X-Title": "IFSLS WhatsApp Bot"
      },
      body: JSON.stringify({
        model: "openrouter/free",
        messages
      }),
      signal: controller.signal
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(`OpenRouter HTTP ${res.status}: ${body.slice(0, 200)}`);
    }
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || "";
  } finally {
    clearTimeout(timeout);
  }
}

const groqApiKey = process.env.GROQ_API_KEY;
if (!groqApiKey) {
    console.warn("⚠️ [WARN] GROQ_API_KEY environment variable is not set!");
}
const groq = new Groq({ apiKey: groqApiKey || "" });

const pmRepliedUsers = new Map();
const pmCooldownTimestamps = new Map();
const PM_COOLDOWN_MS = 24 * 60 * 60 * 1000;

let englishGuide = "";
let sinhalaGuide = "";

function loadGuides() {
    try {
        const enPath = path.join(__dirname, "ifsls-guide-en.txt");
        if (fs.existsSync(enPath)) {
            englishGuide = fs.readFileSync(enPath, "utf8");
            console.log("✅ English Guide Text File Loaded Successfully!");
        } else {
            console.log("⚠️ English Guide Text File not found!");
        }
    } catch (e) {
        console.log("❌ Error loading English Text File:", e);
    }

    try {
        const siPath = path.join(__dirname, "ifsls-guide-si.txt");
        if (fs.existsSync(siPath)) {
            sinhalaGuide = fs.readFileSync(siPath, "utf8");
            console.log("✅ Sinhala Guide Text File Loaded Successfully!");
        } else {
            console.log("⚠️ Sinhala Guide Text File not found!");
        }
    } catch (e) {
        console.log("❌ Error loading Sinhala Text File:", e);
    }
}

const TARGET_GROUP_IDS = [
    "120363427144307038@g.us",
    "120363428845309010@g.us",
    "120363431402119738@g.us",
    "120363432175899527@g.us",
    "120363432480567113@g.us",
    "120363414040150306@g.us",
];

const ifslsAnswers = {
    "/faq-en": "📚 *IFSLS FREQUENTLY ASKED QUESTIONS (ENGLISH)* 📚\n\n*1️⃣ What is IFSLS?*\nIFSLS stands for the *Interest Free Student Loans Scheme*, implemented by the Ministry of Education, Higher Education and Vocational Education.\n• Main objective: Increase higher education opportunities in collaboration with Non-State Higher Education Institutes (NSHEIs), addressing the fact that state universities accommodate only ~25% of A/L qualified students.\n• The government provides an *interest-free loan* for market-oriented degree programs and bears the interest for the entire *12-year* loan period.\n\n*2️⃣ Who are eligible to submit an application to the IFSLS?*\nFor the academic year *2026/27 (11th Intake)*:\n• Passed G.C.E (A/L) in *2023, 2024, or 2025* and qualified for university entrance.\n• Minimum of simple *(S)* passes for all three subjects in one attempt (maximum 3 sittings in total).\n• Minimum of *30 marks* for the Common General Test (CGT) at any sitting (within 3 sittings), obtained at the time of interviews.\n• Minimum of a simple *(S)* pass for General English at G.C.E (A/L) OR English Language at G.C.E (O/L).\n• Age must be *25 years or below* by *September 27th, 2026*.\n\n*3️⃣ Why should I apply for IFSLS?*\n• Bridges the higher education gap with government financial support.\n• 100% interest-free loan for high-demand degree programs (government bears interest for 12 years).\n• Optional interest-free *stipend loan* up to *Rs. 300,000/-* for a 4-year program to cover living/additional expenses.\n\n*4️⃣ What are the available subject streams under IFSLS?*\n• Engineering & Technology\n• Information and Communication Technology (ICT)\n• Science\n• Management and Commerce\n• Humanities and Social Sciences\n\n*5️⃣ Does the Government/Bank pay the loan amount directly to me?*\n• *Course Fee:* No. Semester fees are paid by the bank directly to the respective NSHEI at the beginning of each semester.\n• *Stipend Loan:* Yes, if opted, it is paid directly to students quarterly at *Rs. 18,750/-* (Rs. 6,250/- per month) upon signing a bank voucher.\n\n*6️⃣ Do I have to bear the rest of the course fee on my own?*\n• No. NSHEIs have agreed to offer listed programs at the exact maximum course fee stated in the student guidebook without extra course fee charges.\n\n*7️⃣ Do I have to bear any other costs during my studies?*\nYes, in the following cases:\n• *Repeat Examinations:* Fees for repeating any failed compulsory subject.\n• *Bridging Course Fee:* Mandatory bridging course fees if applying for an ICT degree (without Physical Science stream or A/L ICT 'S' pass) or a Management degree (without Commerce stream or A/L Econ 'S' pass). Fees vary by NSHEI.\n\n*8️⃣ How do I apply for the Stipend loan?*\n• Selected students can opt for the stipend loan (added to the course fee loan) when signing the bank loan agreement.\n• Paid quarterly at *Rs. 18,750/-* (Rs. 6,250/- per month) by signing a bank slip upon Ministry recommendation.\n\n*9️⃣ What is the repayment procedure of the loan?*\n• Total loan period: *12 years*.\n• *Grace Period:* 1 year after completing the degree program before repayment starts.\n• *Repayment Duration:*\n  - 4-year degrees: *7 years* (84 equal installments).\n  - 3-year degrees: *8 years* (96 equal installments).\n\n*🔟 Do I have to pay back the interest of the loan?*\n• Generally *no*—the government bears the interest.\n• *Exception:* If you drop out/fail to complete studies midway, you must repay the outstanding capital (Semester fees + Stipend) *along with the interest* borne by the government up to settlement.\n\n*1️⃣1️⃣ What are my commitments during the study period under IFSLS?*\n• Sign agreements with both the Ministry of Education and the Bank.\n• Provide two guarantors: Mother/Father or close relative (1st guarantor) and a close relative/known person (2nd guarantor).\n• Obtain at least a *'C' pass* for every compulsory subject and maintain *80% attendance*.\n• Repeat any failed compulsory subject at your own cost and complete the degree within the 3 or 4-year timeframe.\n\n*1️⃣2️⃣ When will applications open for the 11th Intake?*\n• From *17.08.2026 to 12:00 midnight of 27.09.2026* (based on 2023, 2024, and 2025 A/L results).\n\n*1️⃣3️⃣ How do I apply?*\n• Apply online via *www.studentloans.mohe.gov.lk*.\n• Read the student handbook, register with NIC and A/L index number (password sent via email), arrange degree preferences in priority order, confirm accuracy, and click *\"Finalize\"* before the deadline.\n• Free/assisted access is also available at NODES, Provincial/Zonal ICT Centers, or Nanasala Centers (processing fee may apply).\n\n*1️⃣4️⃣ What documents are required?*\n*(Scanned originals prior to online interview; originals at physical registration)*\n• Signed printed copy of the online application.\n• Certification: Principal/authorized teacher (school candidates) OR Justice of the Peace/Commissioner for Oaths (private candidates).\n• Original NIC or Passport & Original Birth Certificate.\n• Original G.C.E (A/L) and G.C.E (O/L) certificates (plus relevant A/L certificate if CGT was passed in another year).\n• Original School Leaving Certificate & Grama Niladari Certificate.\n• Bridging course result sheet (if applicable).\n\n*1️⃣5️⃣ What happens after I submit an application?*\n• Merit-based selection using Z-score, preferences, and NSHEI capacity.\n• Online interview notifications sent via email within ~1 month after closing (list also published on the Ministry website).\n• Selected candidates receive an email with degree/NSHEI details and registration dates.\n\n*1️⃣6️⃣ When can I commence my degree under the 11th Intake?*\n• Registration takes place during *January–February 2027*, followed by enrollment according to each NSHEI's academic calendar.\n\n*1️⃣7️⃣ What makes me ineligible to apply?*\n• Sat G.C.E (A/L) on more than three (03) occasions.\n• Already selected/registered as an internal student for a state university degree (UGC), other state higher educational institute under an Act of Parliament, College of Education, full-time HND (SLIATE) / NDES (NAITA) of 3+ years, or 3-year diploma at a University College (UNIVOTEC).\n• Selected/registered for any other publicly funded degree or Ministry foreign scholarship degree.\n• Already registered for a full-time degree at an IFSLS-associated NSHEI, engaged in *full-time employment*, or already holding a Bachelor's degree/equivalent qualification.\n• Submitting *false information or forged documents* (results in immediate dismissal).",
    "/faq-si": "📚 *IFSLS නිතර අසනු ලබන ප්‍රශ්න සහ පිළිතුරු (සිංහල)* 📚\n\n*1️⃣ IFSLS යනු කුමක්ද?*\nIFSLS යනු අධ්‍යාපන, උසස් අධ්‍යාපන සහ වෘත්තීය අධ්‍යාපන අමාත්‍යාංශය මඟින් ක්‍රියාත්මක කරන *පොලී රහිත ශිෂ්‍ය ණය යෝජනා ක්‍රමයයි (Interest Free Student Loans Scheme)*.\n• අරමුණ: රජයේ විශ්වවිද්‍යාල සඳහා ඇතුළත් කරගත හැක්කේ සුදුසුකම් ලබන සිසුන්ගෙන් ~25% ක් පමණක් වන බැවින්, රාජ්‍ය නොවන උසස් අධ්‍යාපන ආයතන (NSHEIs) සමඟ එක්ව සිසුන්ට උසස් අධ්‍යාපන අවස්ථා පුළුල් කිරීම.\n• රැකියා වෙළඳපොළේ ඉහළ ඉල්ලුමක් ඇති උපාධි හැදෑරීමට *100% පොලී රහිත ණයක්* ලබා දෙන අතර, සම්පූර්ණ *වසර 12ක* ණය කාලය තුළ පොලිය රජය විසින් දරයි.\n\n*2️⃣ IFSLS සඳහා අයදුම් කිරීමට සුදුසුකම් මොනවාද?*\n*2026/27 (11th Intake)* අධ්‍යයන වර්ෂය සඳහා:\n• *2023, 2024, හෝ 2025* වර්ෂවල අ.පො.ස (උ/පෙළ) විභාගයට පෙනී සිට විශ්වවිද්‍යාල ප්‍රවේශයට සුදුසුකම් ලබා තිබීම.\n• උපරිම වාර 3ක් ඇතුළත, එක් වරකදී විෂයයන් 3ටම අවම *'S'* සාමාර්ථ ලබා තිබීම.\n• ඕනෑම වාරයකදී (වාර 3 ඇතුළත) සාමාන්‍ය පොදු පරීක්ෂණයට (CGT) අවම *ලකුණු 30ක්* ලබා තිබීම (සම්මුඛ පරීක්ෂණ වන විට ප්‍රතිඵල නිකුත් වී තිබිය යුතුය).\n• උ/පෙළ සාමාන්‍ය ඉංග්‍රීසි (General English) හෝ සා/පෙළ ඉංග්‍රීසි විෂයට අවම *'S'* සාමාර්ථයක් තිබීම.\n• *2026 සැප්තැම්බර් 27* දිනට වයස *අවුරුදු 25 හෝ ඊට අඩු* වීම.\n\n*3️⃣ IFSLS සඳහා අයදුම් කළ යුත්තේ ඇයි?*\n• රජයේ කැම්පස් නොලැබුණු හෝ පෞද්ගලික විශ්වවිද්‍යාල ගාස්තු දැරීමට අපහසු සිසුන්ට රජයේ මූල්‍ය සහය ඇතිව උපාධියක් ලබා ගැනීමට.\n• වසර 12ක සම්පූර්ණ ණය කාලය සඳහාම පොලිය රජය විසින් ගෙවීම.\n• අමතර වියදම් සඳහා වසර 4ක උපාධියකට *රු. 300,000/-* දක්වා පොලී රහිත *ශිෂ්‍යාධාර ණයක් (Stipend)* ලබා ගැනීමේ හැකියාව.\n\n*4️⃣ IFSLS යටතේ හැදෑරිය හැකි විෂය ධාරාවන් මොනවාද?*\n• ඉංජිනේරු සහ තාක්ෂණවේදය (Engineering & Technology)\n• තොරතුරු හා සන්නිවේදන තාක්ෂණය (ICT)\n• විද්‍යා (Science)\n• කළමනාකරණය සහ වාණිජ (Management and Commerce)\n• මානව ශාස්ත්‍ර හා සමාජ විද්‍යා (Humanities and Social Sciences)\n\n*5️⃣ රජය/බැංකුව ණය මුදල කෙළින්ම මගේ අතට ගෙවනවාද?*\n• *පාඨමාලා ගාස්තුව:* නැත. එක් එක් සෙමෙස්ටරය ආරම්භයේදී බැංකුව විසින් අදාළ ආයතනයට (NSHEI) කෙළින්ම ගෙවනු ලැබේ.\n• *ශිෂ්‍යාධාර දීමනාව (Stipend):* ඔබ එය ඉල්ලුම් කර ඇත්නම්, බැංකු වවුචරයකට අත්සන් කිරීමෙන් පසු ත්‍රෛමාසිකව (මාස 3කට වරක්) *රු. 18,750/-* බැගින් (මාසිකව රු. 6,250/-) කෙළින්ම ඔබට ගෙවනු ලැබේ.\n\n*6️⃣ පාඨමාලා ගාස්තුවේ ඉතිරි කොටසක් මට අතින් ගෙවන්න සිදුවෙනවාද?*\n• නැත. ශිෂ්‍ය අත්පොතේ (Guidebook) සඳහන් උපරිම පාඨමාලා ගාස්තුවටම අදාළ උපාධිය ලබා දීමට NSHEI ආයතන එකඟ වී ඇති බැවින් අමතර පාඨමාලා ගාස්තු ගෙවීමට අවශ්‍ය නොවේ.\n\n*7️⃣ අධ්‍යයන කාලය තුළ වෙනත් වියදම් දැරීමට සිදුවෙනවාද?*\nඔව්, පහත අවස්ථාවලදී ඔබ විසින් ගෙවිය යුතුය:\n• *නැවත විභාග ගාස්තු (Repeat Exams):* අනිවාර්ය විෂයයක් අසමත් වුවහොත් නැවත විභාගයට පෙනී සිටීමේ ගාස්තු.\n• *ඈඳුනු පාඨමාලා ගාස්තු (Bridging Course):* උ/පෙළ භෞතික විද්‍යා හෝ ICT ('S') නොමැතිව ICT උපාධියකට අයදුම් කරන්නේ නම් හෝ වාණිජ විෂය ධාරාව / ආර්ථික විද්‍යාව ('S') නොමැතිව Management උපාධියකට අයදුම් කරන්නේ නම් අනිවාර්ය Bridging පාඨමාලාවේ ගාස්තුව (ආයතනය අනුව ගාස්තු වෙනස් වේ).\n\n*8️⃣ ශිෂ්‍යාධාර ණය (Stipend loan) සඳහා අයදුම් කරන්නේ කෙසේද?*\n• තේරී පත් වූ සිසුන් බැංකුව සමඟ ණය ගිවිසුම අත්සන් කරන විට තම කැමැත්ත පරිදි මෙය එකතු කරගත හැක.\n• අමාත්‍යාංශ නිර්දේශය මත බැංකු පත්‍රිකාවකට අත්සන් කර මාස 3කට වරක් *රු. 18,750/-* බැගින් ලබාගත හැක.\n\n*9️⃣ ණය ආපසු ගෙවීමේ ක්‍රියාවලිය කුමක්ද?*\n• සම්පූර්ණ ණය කාලය: *වසර 12කි*.\n• *සහන කාලය (Grace Period):* උපාධිය අවසන් වූ පසු *වසර 1ක* සහන කාලයක් ලැබේ.\n• *ආපසු ගෙවන කාලය:*\n  - වසර 4 උපාධි සඳහා: *වසර 7ක්* (සමාන වාරික 84ක්).\n  - වසර 3 උපාධි සඳහා: *වසර 8ක්* (සමාන වාරික 96ක්).\n\n*🔟 ණය මුදලේ පොලිය මට ගෙවන්න සිදුවෙනවාද?*\n• සාමාන්‍යයෙන් *නැත*—පොලිය රජය විසින් දරයි.\n• *විශේෂ අවස්ථාව:* යම් හේතුවක් මත පාඨමාලාව අතරමගදී අතහැරියහොත්, ඒ වන විට ගෙවා ඇති මුළු මුදල (සෙමෙස්ටර් ගාස්තු + ශිෂ්‍යාධාර) *සහ රජය විසින් දැරූ පොලියද* බැංකුවට ගෙවිය යුතුය.\n\n*1️⃣1️⃣ අධ්‍යයන කාලය තුළ මගේ වගකීම් (Commitments) මොනවාද?*\n• අමාත්‍යාංශය සමඟ ගිවිසුමක් සහ බැංකුව සමඟ වෙනම ණය ගිවිසුමක් අත්සන් කිරීම.\n• ඇපකරුවන් දෙදෙනෙකු ඉදිරිපත් කිරීම: මව/පියා හෝ සමීප ඥාතියෙකු (පළමු ඇපකරු) සහ සමීප ඥාතියෙකු/හඳුනන අයෙකු (දෙවන ඇපකරු).\n• සෑම අනිවාර්ය විෂයයකටම අවම *'C' සාමාර්ථයක්* ලබා ගැනීම සහ *80% පැමිණීම* පවත්වා ගැනීම.\n• විෂයයක් අසමත් වුවහොත් තම වියදමින් නැවත සමත් වී නියමිත වසර 3 හෝ 4 ඇතුළත උපාධිය සම්පූර්ණ කිරීම.\n\n*1️⃣2️⃣ 11th Intake සඳහා අයදුම්පත් භාරගන්නේ කවදාද?*\n• *2026.08.17 දින සිට 2026.09.27 මධ්‍යම රාත්‍රී 12:00 දක්වා* (2023, 2024, සහ 2025 උ/පෙළ ප්‍රතිඵල මත).\n\n*1️⃣3️⃣ අයදුම් කරන්නේ කෙසේද?*\n• *www.studentloans.mohe.gov.lk* වෙබ් අඩවිය හරහා Online අයදුම් කළ යුතුය.\n• ශිෂ්‍ය අත්පොත කියවා, NIC සහ උ/පෙළ විභාග අංකයෙන් Register වී (මුරපදය Email මඟින් ලැබේ), කැමැත්තේ අනුපිළිවෙලට උපාධි තෝරා, තොරතුරු තහවුරු කර *\"Finalize\"* click කරන්න.\n• අන්තර්ජාල පහසුකම් නොමැති නම් NODES, පළාත්/කලාපීය ICT මධ්‍යස්ථාන හෝ නැණසල මධ්‍යස්ථාන හරහා අයදුම් කළ හැක (සේවා ගාස්තුවක් අය විය හැක).\n\n*1️⃣4️⃣ අවශ්‍ය ලියකියවිලි මොනවාද?*\n*(Online සම්මුඛ පරීක්ෂණයට පෙර Scan පිටපත් ද, Physical ලියාපදිංචියේදී මුල් පිටපත් ද ඉදිරිපත් කළ යුතුය)*\n• අත්සන් කළ Online අයදුම්පතේ මුද්‍රිත පිටපත.\n• පාසල් අයදුම්කරුවෙකු නම් විදුහල්පති/බලයලත් ගුරුවරයෙකු සහතික කළ සහතිකය; පෞද්ගලික අයදුම්කරුවෙකු නම් සාම විනිසුරු (JP) / දිවුරුම් කොමසාරිස් සහතිකය.\n• ජාතික හැඳුනුම්පත (NIC) හෝ විදේශ ගමන් බලපත්‍රය (මුල් පිටපත) සහ මුල් උප්පැන්න සහතිකය.\n• අ.පො.ස (උ/පෙළ) සහ (සා/පෙළ) මුල් සහතික (CGT වෙනත් වර්ෂයක සමත් වී ඇත්නම් එම වර්ෂයේ උ/පෙළ සහතිකයද).\n• මුල් පාසල් හැරයාමේ සහතිකය සහ ග්‍රාම නිලධාරී සහතිකය.\n• Bridging පාඨමාලා ප්‍රතිඵල ලේඛනය (අදාළ නම්).\n\n*1️⃣5️⃣ අයදුම්පත යොමු කළ පසු කුමක් සිදුවේද?*\n• Z-ලකුණු, කැමැත්තේ අනුපිළිවෙල සහ ආයතනවල පුරප්පාඩු මත තෝරා ගැනීම සිදු කෙරේ.\n• අයදුම්පත් භාරගැනීම අවසන් වී මාසයක් පමණ ඇතුළත Online සම්මුඛ පරීක්ෂණ සඳහා Email මඟින් කැඳවනු ලැබේ (නාමලේඛනය වෙබ් අඩවියේද පළ කෙරේ).\n• තේරී පත් වූ සිසුන්ට උපාධිය, ආයතනය සහ ලියාපදිංචි දිනයන් Email මඟින් දැනුම් දෙනු ඇත.\n\n*1️⃣6️⃣ 11th Intake උපාධි පාඨමාලා ආරම්භ වන්නේ කවදාද?*\n• *2027 ජනවාරි - පෙබරවාරි* කාලය තුළ අදාළ NSHEI ආයතනවල ලියාපදිංචි වී, එම ආයතනවල අධ්‍යයන දින දර්ශනයට අනුව අධ්‍යයන කටයුතු ආරම්භ කෙරේ.\n\n*1️⃣7️⃣ අයදුම් කිරීමට නුසුදුසු (Ineligible) වන්නේ කවුද?*\n• අ.පො.ස (උ/පෙළ) විභාගයට තුන් වතාවකට (03) වඩා පෙනී සිට ඇති අය.\n• රජයේ විශ්වවිද්‍යාලයක (UGC), වෙනත් පාර්ලිමේන්තු පනතකින් ස්ථාපිත රාජ්‍ය උසස් අධ්‍යාපන ආයතනයක, විද්‍යාපීඨයක, වසර 3+ පූර්ණ කාලීන HND (SLIATE) / NDES (NAITA), හෝ විශ්වවිද්‍යාල විද්‍යාලයක (UNIVOTEC) වසර 3 ඩිප්ලෝමාවක අභ්‍යන්තර ශිෂ්‍යයෙකු ලෙස තේරී/ලියාපදිංචි වී ඇති අය.\n• රාජ්‍ය අරමුදල් යටතේ ක්‍රියාත්මක වෙනත් උපාධියකට හෝ අමාත්‍යාංශ විදේශ ශිෂ්‍යත්ව උපාධියකට තේරී/ලියාපදිංචි වී ඇති අය.\n• IFSLS හා සම්බන්ධ NSHEI ආයතනයක පූර්ණ කාලීන උපාධියකට දැනටමත් ලියාපදිංචි වී ඇති, *පූර්ණ කාලීන රැකියාවක* නියුතු, හෝ දැනටමත් උපාධියක්/සමාන සුදුසුකමක් ලබා ඇති අය.\n• *අසත්‍ය තොරතුරු හෝ ව්‍යාජ ලේඛන* ඉදිරිපත් කරන අය (එවැනි අය IFSLS සහ ආයතනයෙන් නෙරපා හරිනු ලැබේ).",
    "/about": "🎓 *IFSLS යනු කුමක්ද?*\nමෙය ශ්‍රී ලංකා රජය මගින් රාජ්‍ය නොවන විශ්වවිද්‍යාල වල උපාධියක් හැදෑරීම සඳහා සිසුන්ට ලබාදෙන 100% ක් පොලී රහිත ශිෂ්‍ය ණය යෝජනා ක්‍රමයකි.",
    "/ministrycontact": "🏛️ *MINISTRY OF HIGHER EDUCATION - CONTACT DETAILS* 🇱🇰\n\n🏢 *Non-State Higher Education Division (Ethul Kotte Office):*\n\n• *Address:* No. 980/4A, Wickramasinghe Place, Ethul Kotte, Sri Lanka\n\n• *Director (Student Loans):* +94 11 287 9724\n\n• *Student Loans Division:* +94 11 287 9727\n\n• *Assistant Director (Student Loans):* +94 11 287 9718\n\n• *Assistant Director (Admin):* +94 11 287 9723\n\n• *Subject Officers:* +94 70 355 5971 to +94 70 355 5979\n\n• *Fax:* +94 11 287 9719\n\n• *Whatsapp Messages Only:* +94703555974\n\n• *Email:* dsls@mohe.gov.lk / adsls@mohe.gov.lk\n\n• *Official Portal:* https://studentloans.mohe.gov.lk/loan_application/\n\n🏛️ *Main Ministry Office (Colombo 07):*\n\n• *Address:* No. 18, Ward Place, Colombo 07, Sri Lanka\n\n• *General Numbers:* +94 11 269 4486 / +94 11 269 7133 / +94 11 269 7721 / +94 11 269 1378\n\n• *Government Information Center:* 1919",
    "/eligibility": "✅ *මූලික සුදුසුකම්:*\n1️⃣ A/L වර්ෂ: 2023, 2024 හෝ 2025\n2️⃣ ප්‍රතිඵල: විෂයයන් 3ම එකවර සමත් වීම (අවම 'S' 3ක්).\n3️⃣ CGT ලකුණු: අවම 30ක්.\n4️⃣ ඉංග්‍රීසි: O/L හෝ A/L ඉංග්‍රීසි විෂයට අවම 'S' සාමාර්ථයක්.\n5️⃣ වයස: 2026 සැප්තැම්බර් 27 දිනට වයස 25 ට අඩු වීම.",
    "/loan": "💰 *ණය මුදල සහ අමතර වියදම්:*\nඋපාධිය සඳහා උපරිම රු. 1,500,000 දක්වා ණය මුදලක් ගෙවනු ලැබේ. මීට අමතරව, ඔබේ දෛනික වියදම් සඳහා (Stipend) වසරකට රු. 75,000 බැගින් (වසර 4ට ලක්ෂ 3ක්) වෙනම මුදලක් ලබාගත හැක. සම්පූර්ණ පොලිය රජය විසින් දරයි.",
    "/maxloan": "💰 *උපරිම ණය මුදල (Maximum Loan Amounts):*\n\n" +
                "🎓 *වසර 4ක උපාධි සඳහා:*\n" +
                "• මානව ශාස්ත්‍ර හා සමාජ විද්‍යා - රු. 800,000\n" +
                "• කළමනාකරණය සහ වාණිජ - රු. 900,000\n" +
                "• විද්‍යා (රසායනික/ජීව/කෘෂි) - රු. 1,200,000\n" +
                "• විද්‍යා (භෞතික) - රු. 1,000,000\n" +
                "• ඉංජිනේරු - රු. 1,500,000\n" +
                "• ජෛව / ඉංජිනේරු තාක්ෂණය - රු. 1,000,000\n" +
                "• IT (පරිගණකවේදී) - රු. 800,000\n" +
                "• IT (විද්‍යාවේදී) - රු. 1,000,000\n\n" +
                "🎓 *වසර 3ක උපාධි සඳහා:*\n" +
                "• මානව ශාස්ත්‍ර / සමාජ විද්‍යා / වාණිජ - රු. 600,000\n" +
                "• ඉංජිනේරු තාක්ෂණය - රු. 800,000\n" +
                "• IT (පරිගණකවේදී) - රු. 600,000\n" +
                "• IT (විද්‍යාවේදී) - රු. 800,000",
    "/repayment": "⏳ *ණය ආපසු ගෙවීම:*\nඋපාධිය අවසන් වී වසරක (1 year) සහන කාලයක් හිමි වේ. ඉන්පසු වසර 7කින් හෝ 8කින් සමාන වාරික වශයෙන් ණය මුදල ගෙවා නිම කළ යුතුය. (සම්පූර්ණ ණය කාලය වසර 12කි).",
    "/disqualified": "❌ *අයදුම් කළ නොහැක්කේ කාටද?*\nරජයේ කැම්පස් (UGC) සඳහා තේරී පත්වී ඇති/ලියාපදිංචි වී ඇති සිසුන්, විද්‍යාපීඨ (College of Education), HND වැනි වසර 2කට වැඩි රජයේ ඩිප්ලෝමා සඳහා තේරී ඇති සිසුන්ට අයදුම් කළ නොහැක.",
    "/guarantors": "✍️ *IFSLS ඇපකරුවන්*\n*Guarantors*\n━━━━━━━━━━━━━━━━━━\n\n🇱🇰 *සිංහල*\n\n👥 ඇපකරුවන් *දෙන්නෙක්* අවශ්‍යයි\n\n1️⃣ *1st Guarantor*\nඅම්මා / තාත්තා / භාරකරු\n\n2️⃣ *2nd Guarantor*\nසමීප ඥාතියෙක්\n\n✍️ දෙන්නාම bank loan agreement එකට අත්සන් කළ යුතුයි.\n\nℹ️ 9th intake එකේ සිට 2nd guarantor ලෙස සමීප ඥාතියෙක් ඉදිරිපත් කිරීමට අවස්ථාව දී ඇතත්, ආදායම සම්බන්ධ කොන්දේසිය අදාළ bank එක අනුව වෙනස් විය හැක.\n\n━━━━━━━━━━━━━━━━━━\n\n🇬🇧 *English*\n\n👥 *Two guarantors* are required\n\n1️⃣ *1st Guarantor*\nMother / Father / Guardian\n\n2️⃣ *2nd Guarantor*\nA close relative\n\n✍️ Both must sign the bank loan agreement.\n\nℹ️ From the 9th intake, a close relative may be presented as the 2nd guarantor. However, the income requirement may depend on the respective bank.\n\n━━━━━━━━━━━━━━━━━━\n\n📌 *Official Note — MOHE*\n\n【entity-Ministry of Education¦canonical_name=Ministry of Education】 recommends selected students to Banks to grant loans and the students should submit their loan application with two guarantors.\n\n- First guarantor is one of the parents or guardian\n- Second guarantor should be a person with income acceptable by the Bank\n- Payments will be done semester wise as per the recommendation of the 【entity-Ministry of Education¦canonical_name=Ministry of Education】 considering the progress of studies\n\n━━━━━━━━━━━━━━━━━━\n\n📌 *නිල සටහන*\n\nඅධ්‍යාපන අමාත්‍යාංශය තෝරාගත් සිසුන් ණය ලබාදීම සඳහා බැංකු වෙත නිර්දේශ කරන අතර, සිසුන් ඇපකරුවන් දෙදෙනෙකු සමඟ ණය අයදුම්පත ඉදිරිපත් කළ යුතුය.\n\n- පළමු ඇපකරු මව, පියා හෝ භාරකරු විය යුතුය\n- දෙවන ඇපකරු බැංකුව පිළිගන්නා ආදායමක් ඇති අයෙකු විය යුතුය\n- අධ්‍යයන ප්‍රගතිය සලකා බලා, අධ්‍යාපන අමාත්‍යාංශයේ නිර්දේශය අනුව අර්ධ වාර්ෂිකව ගෙවීම් සිදු කරනු ලැබේ\n\n━━━━━━━━━━━━━━━━━━\n⚠️ _ඇපකරුවන් පිළිගැනීම bank එකේ සහ MOHE එකේ අවසාන තීරණය අනුව වෙනස් විය හැක._",
    "/gform": "📝 *IFSLS Cutoff Google Form*\n━━━━━━━━━━━━━━━━━━\n\n🎉 දැනටමත් *students 420 දෙනෙක්* submit කරලා තියනවා!\n\nඔයත් submit කරොත් තමයි /cutoff එකේ data හරියටම, live update වෙන්නේ. ඔයාගේ එක detail එකක් නිසා තව කෙනෙක්ට campus එකක් select කරගන්න ලොකු උදව්වක් වෙනවා ❤️\n\n👇 ඔයාගේ Z-score එකයි, select වුණු campus / degree එකයි මෙතනින් දාන්න:\n\n🔗 https://forms.gle/e9orFT7T9BW1FFyb7\n\nℹ️ Submit කරපු ගමන් /cutoff data වලට ඔයාගේ details එකතු වෙනවා.",
    "/bridging": "🌉 *ඈඳුනු පාඨමාලා (Bridging Courses):*\nඔබ IT හෝ Management උපාධියක් කිරීමට අපේක්ෂා කරන්නේ නම්, නමුත් A/L සඳහා ICT හෝ අදාළ විෂයයන් හදාරා නොමැති නම්, කැම්පස් එක මගින් පවත්වන කෙටි කාලීන 'ඈඳුනු පාඨමාලාවක්' සමත් වීමෙන් පසු අදාළ උපාධිය හැදෑරිය හැක.",
    "/stipend": "💳 *ශිෂ්‍යාධාර දීමනාව (Stipend Allowance):*\n\n" +
                "ඔබගේ දෛනික වියදම් පියවා ගැනීම සඳහා වසරකට රු. 75,000/= ක අමතර පොලී රහිත ණය මුදලක් (ශිෂ්‍යාධාරයක්) ඉල්ලුම් කළ හැක.\n\n" +
                "💰 *ගෙවන ආකාරය:*\n" +
                "• මාසයකට රු. 6,250/= බැගින් ගණනය කර, ත්‍රෛමාසිකව (මාස 3කට වරක්) රු. 18,750/= ක් ලෙස ශිෂ්‍යයා වෙත ගෙවනු ලැබේ (ගෙවීමේ ක්‍රමය campus එක හා degree semester එක අනුව තීරණය වේ)\n" +
                "• වසර 4 ක උපාධියක් සඳහා උපරිම රු. 300,000/= ක් ද, වසර 3 ක උපාධියක් සඳහා රු. 225,000/= ක් ද ලබාගත හැක\n" +
                "• මුදල් ලබාගැනීමට අදාළ බැංකුවෙන් නිකුත් කරන වවුචරයක් අත්සන් කළ යුතුය.",
    "/conditions": "⚠️ *උපාධිය හදාරන කාලය තුළ අනිවාර්ය නීති රීති:*\n\n" +
                   "1️⃣ *පැමිණීම සහ ප්‍රතිඵල:* සෑම අනිවාර්ය අධ්‍යයන විෂයයක් සඳහාම අවම වශයෙන් 'C' (සම්මාන) සාමාර්ථයක් ලබාගත යුතු අතර, 80% ක පැමිණීමක් අනිවාර්ය වේ.\n" +
                   "2️⃣ *විභාග අසමත් වීම:* යම් විෂයයක් අසමත් වුවහොත්, නැවත විභාග ගාස්තු ගෙවා ඊළඟ වාරයේදී එය සමත් විය යුතුය.\n" +
                   "3️⃣ *පාඨමාලාව අතහැරීම:* පෞද්ගලික හේතුවක් මත පාඨමාලාව අතහැරියහොත්, බැංකුව ගෙවූ සම්පූර්ණ මුදල සහ පොලිය එකවර ගෙවිය යුතුය.\n" +
                   "4️⃣ *CRIB එකට දැමීම:* ණය මුදල ආපසු ගෙවීම පැහැර හරින සහ පාඨමාලාව අතහැර මුදල් නොගෙවන සිසුන්ව සහ ඇපකරුවන්ව ශ්‍රී ලංකා ණය තොරතුරු කාර්යාංශයේ (CRIB) අසාදු ලේඛනයට ඇතුළත් කරනු ලැබේ.\n" +
                   "5️⃣ *විදේශගත වීම:* උපාධියෙන් පසු විදේශගත වීමට අවශ්‍ය නම්, ලබාගත් සම්පූර්ණ ණය මුදල එකවර ගෙවා නිම කළ යුතුය.",
    "/applycenters": "📍 *අන්තර්ජාල පහසුකම් නොමැති සිසුන්ට අයදුම් කළ හැකි ස්ථාන:*\n\n" +
                     "ඔබට නිවසේ සිට අයදුම් කිරීමට අපහසු නම්, පහත මධ්‍යස්ථාන වෙත ගොස් නොමිලේ අයදුම්පත සම්පූර්ණ කළ හැක.\n" +
                     "1. ශ්‍රී ලංකා විවෘත විශ්වවිද්‍යාලයේ (OUSL) NODES සහ NACS මධ්‍යස්ථාන.\n" +
                     "2. අධ්‍යාපන අමාත්‍යාංශය යටතේ ඇති පළාත් හා කලාපීය ICT මධ්‍යස්ථාන.\n" +
                     "3. තොරතුරු හා සන්නිවේදන තාක්ෂණ නියෝජිතායතනය (ICTA) යටතේ ඇති 'නැණසල' මධ්‍යස්ථාන.",
    "/bridginginfo": "🌉 *ඈඳුනු පාඨමාලා (Bridging Courses) ගාස්තු සහ නිලධාරීන්:*\n\n" +
                     "🏛 *SLIIT:* රු. 25,000/= (චාමිනී වීරක්කොඩි - 011 754 3392)\n" +
                     "🏛 *CINEC:* රු. 75,000/= (රුවනි කරුණාදාස - 076 9442866)\n" +
                     "🏛 *HORIZON:* රු. 25,000/= (සංජීව කුරුප්පු - 071 1175175)\n" +
                     "🏛 *KIU:* රු. 25,000/= (සමිත ඉෂාර - 076 7334744)\n" +
                     "🏛 *SLTC:* රු. 20,000/= (තරිඳු නිම්සර - 070 5689968 / අසිත - 071 140 5836)\n" +
                     "🏛 *SAEGIS:* රු. 25,000/= (දෙශානු කල්න - 074 3478176)\n" +
                     "🏛 *ESOFT:* රු. 20,000/= (එන්. තොපූක්ෂාන් - 077 7825038)\n" +
                     "🏛 *ICBT:* ගාස්තු නැත (විනෝත් රවීන්ද්‍රකුමාර් - 077 3427287)\n" +
                     "🏛 *BCI:* රු. 25,000/= (අශානි පෙරේරා - 074 016 5896 / ප්‍රසාද්‍යා - 070 603 5100)\n" +
                     "🏛 *NIIBS:* රු. 25,000/= (ආචාර්ය සජීව ප්‍රේමසිංහ - 0112 904 675)\n" +
                     "🏛 *SIBA:* රු. 25,000/= (ටී.ආර්.එස්.සිරිගංගොඩ - 070 7 940 940 / සාග්‍යා - 081 24 21 693)\n" +
                     "🏛 *ICASL:* රු. 20,000/= (ඉසුරි සමරවික්‍රම - 0112 807 407)",
    "/private": "👤 *Private Candidates (පෞද්ගලික අයදුම්කරුවන්):*\nපෞද්ගලිකව උසස් පෙළ පෙනී සිටි අයදුම්කරුවන්, පාසලේ අස්වීමේ සහතිකය,'ග්‍රාම නිලධාරී සහතිකය (ප්‍රාදේශීය ලේකම් අනුමත කළ,පදිංචිය ස්ථිර කරගැනිම සදහා)' හෝ 'සාම විනිසුරුවරයෙකුගෙන් (JP) ලබාගත් චරිත සහතිකයක්' සම්මුඛ පරීක්ෂණයේදී ඉදිරිපත් කළ යුතුය.",
    "/documents": "📂 *ඉන්ටවිව් එකට රැගෙන යා යුතු ලියකියවිලි (Originals):*\n1. ජාතික හැඳුනුම්පත (NIC)\n2. උප්පැන්න සහතිකය\n3. O/L සහ A/L සහතික(Z score සහිත)\n4. Online Application එකේ Print Out එක (විදුහල්පති හෝ සාමවිනිසුරු (JP) සහතික කරන ලද)\n5.පාසලේ අස්වීමේ සහතිකය\n6.Bridging Courses Results(Bridging කරලා තියනවනම්)\n7.Course Changing Letter(Courses Change කරනවනම්)",
    "/applysteps": "📝 *අයදුම් කරන ආකාරය:*\n1. https://studentloans.mohe.gov.lk/loan_application/ වෙත පිවිසෙන්න.\n2. NIC අංකයෙන් Register වෙන්න.\n3. O/L, A/L ප්‍රතිඵල සහ පෞද්ගලික විස්තර පුරවන්න (වැඩි විස්තර සදහා guide book එකේ සදහන් ලියාපදිංචි පියවරයන් අනුගමනය කරන්න)\n4. ඔබට අවශ්‍ය කැම්පස් සහ උපාධි කැමැත්තේ අනුපිළිවෙලට (Preferences) තෝරන්න.\n5. තහවුරු කර Submit කර, Application එක Print කරගන්න.",
    "/afterapplysteps": "🎓 *අයදුම් කළ පසු ඊළඟ පියවර (After Apply Steps):*\n\n" +
                        "1️⃣ *සම්මුඛ පරීක්ෂණයට කැඳවීම:* අයදුම්පත්‍ර භාරගැනීම අවසන් වී මාසයක් පමණ ඇතුළත, සුදුසුකම් ලැබූ සිසුන්ට Online Interview එක සඳහා Email එකක් මගින් දැනුම් දෙනු ලැබේ. තේරුණු සිසුන්ගේ නාමලේඛනය studentloans.mohe.gov.lk වෙබ් අඩවියේ පළ කෙරේ.\n\n" +
                        "2️⃣ *Interview එකට සූදානම් වීම:* Online Interview එකට පෙර අවශ්‍ය ලියකියවිලි වල (Application එකේ මුද්‍රිත පිටපත, NIC, උප්පැන්න, O/L සහ A/L සහතික මුල් පිටපත්, පාසලේ අස්වීමේ සහතිකය, චරිත සහතිකය ආදී) Scan කොපි අමාත්‍යාංශයෙන් දෙන Email එකට යැවිය යුතුය.\n\n" +
                        "3️⃣ *පාඨමාලාවට තේරී පත්වීම:* Interview එකෙන් පසු තේරී පත් වූ උපාධිය සහ කැම්පස් එක වෙබ් අඩවියේ පළ කරන අතර, කැම්පස් Physical ලියාපදිංචි විය යුතු දිනයන් Email  මගින් දැනුම් දෙනු ඇත.\n\n" +
                        "4️⃣ *අභියාචනා යොමු කිරීම (Appeals):* තේරීම් ප්‍රතිඵල පැමිණිමෙන් වෙනසක් කරගැනිමට (Course/Campus මාරු කරගන්න අවශ්‍යය)නම්, ප්‍රතිඵල පැමිණ මසක් තුල වෙබ් අඩවිය හරහා (https://studentloans.mohe.gov.lk) අභියාචනයක් අයදුම් කල හැක (අභියාචනා කළ නොහැකි අය: තෝරාගත් උපාධි පිරිනමන ආයතනවල දැනටමත් ලියාපදිංචි වී සිටින අයට අභියාචනා ඉදිරිපත් කළ නොහැක.   තෝරාගැනීමේ පදනම: අභියාචනා සලකා බලන්නේ පවතින පුරප්පාඩු මත වන අතර, පුරප්පාඩු වලට වඩා අභියාචනා සංඛ්‍යාව වැඩි වුවහොත් අයදුම්කරුවන්ගේ Z-අගය (Z-scores) සැලකිල්ලට ගනී.   ප්‍රතික්ෂේප වීම් හා අවසන් තීරණය: නියමිත කාලසීමාවෙන් පසු යොමු කරන අභියාචනා භාර නොගන්නා අතර, අභියාචනා සම්බන්ධයෙන් අමාත්‍යාංශ ලේකම්වරයා ගන්නා තීරණය අවසාන තීරණය ලෙස සැලකේ.)",
    "/specialnotes": `📢 *නිල දැනුම්දීමයි*
*IFSLS 11th Intake — Appeal (අභියාචනා) සහ Physical Registration සම්බන්ධවයි* 🎓

ආදරණීය සිසුනි,

පොලී රහිත ශිෂ්‍ය ණය යෝජනා ක්‍රමයේ (IFSLS) 11th Intake තේරීම් ප්‍රතිඵල නිකුත් කර ඇති අතර, Appeal ඉදිරිපත් කිරීමට බලාපොරොත්තු වන සහ Appeal නොකරන සිසුන් සඳහා පහත කරුණු දැනුම් දෙමු.

*Appeal එකක් යනු කුමක්ද?*
තේරීම් ප්‍රතිඵල නිකුත් වූ පසු, තමන්ට ලැබුණු උපාධි පාඨමාලාව වෙනස් කරගැනීමට, නැතහොත් තේරී නොමැති නම් නැවත සලකා බැලීමක් ඉල්ලා සිටීමට අමාත්‍යාංශය වෙත ඉදිරිපත් කරන නිල ඉල්ලීම Appeal එකක් ලෙස හැඳින්වේ. ඉදිරිපත් වන සෑම Appeal එකක්ම අමාත්‍යාංශය විසින් පත් කරනු ලබන Appeal කමිටුවක් මගින් පරීක්ෂා කර සලකා බලනු ලැබේ.

*Appeal කළ හැක්කේ කාටද?*
▪️ තේරී ඇති නමුත් ලැබුණු උපාධි පාඨමාලාවට අකමැති, වෙනත් පාඨමාලාවක් බලාපොරොත්තු වන සිසුන්ට
▪️ තේරීම් ප්‍රතිඵල අනුව තේරී නොමැති සිසුන්ට

*Appeal ඉදිරිපත් කළ යුතු කාලය*
🗓️ 2027.01.01 සිට 2027.01.31 දක්වා
⏰ අවසාන දිනය: 2027.01.31
🔗 නිල වෙබ් අඩවිය: https://studentloans.mohe.gov.lk/loan_application/

*Appeal තීරණය වන්නේ කෙසේද?*
Appeal සලකා බැලීමේදී අදාළ උපාධි පාඨමාලාවේ ඉතිරිව ඇති ආසන සංඛ්‍යාව ප්‍රධාන වශයෙන් සැලකිල්ලට ගනු ලැබේ. ඉතිරි ආසන සංඛ්‍යාවට වඩා Appeal ඉල්ලුම් වැඩි වුවහොත්, සිසුන්ගේ Z-score අගය අනුව තේරීම සිදු කෙරේ. එමෙන්ම අදාළ පාඨමාලාවට අවශ්‍ය මූලික සුදුසුකම් සම්පූර්ණ වී තිබීමද අනිවාර්ය වේ.

🏛️ *Appeal නොකරන සිසුන් සඳහා — Campus Physical Registration විස්තර*
📩 ඔබ ලබා දුන් *Personal Email Address* එකට Campus Physical Registration සඳහා අදාළ දින (Dates) එවනු ලැබේ. ඒ පිළිබඳව (Inbox සහ Spam/Junk folders) දැඩි අවධානයෙන් සිටින්න.
📝 Web portal එකේ *Guarantor Form* එකක් ලබා දී ඇත්නම්, එයද නිවැරදිව සම්පූර්ණ කරගන්න.
👥 Registration දිනයට ණය යෝජනා ක්‍රමයේ *පළමු ඇපකරු (First Guarantor)* සමඟ පැමිණෙන්න.
📂 Online Interview අවස්ථාවේදී ඉදිරිපත් කළ සියලුම *Original Documents* එදිනට රැගෙන යන්න.
🎓 *විශේෂයි:* *Original School Leaving Certificate* (පාසල් අස්වීමේ සහතිකයේ මුල් පිටපත) එදිනට අනිවාර්යයෙන්ම අවශ්‍ය වේ.

⚠️ *විශේෂයෙන් සැලකිලිමත් වන්න*
▪️ තේරී ඇති ආයතනයේ ලියාපදිංචි වූ සිසුන්ට Appeal ඉදිරිපත් කළ නොහැක. එබැවින් Appeal කිරීමට බලාපොරොත්තු වන සිසුන් ලියාපදිංචි වීමට පෙර හොඳින් සිතා බලන ලෙස ඉල්ලා සිටිමු.
▪️ Appeal එකක් ඉදිරිපත් කළ පමණින් තේරීමක් ලැබෙන බවට සහතිකයක් නොමැති අතර, එය ඉතිරි ආසන සහ Z-score අගය මත රඳා පවතී.
▪️ අවසාන දිනයෙන් පසු ඉදිරිපත් කරන Appeal භාරගනු නොලැබේ.
▪️ Appeal සම්බන්ධයෙන් අමාත්‍යාංශ ලේකම්වරයාගේ තීරණය අවසාන තීරණය වේ.

📞 වැඩි විස්තර සඳහා අමතන්න: ශිෂ්‍ය ණය අංශය, අධ්‍යාපන අමාත්‍යාංශය — 070 3555971-9

📌 _*මෙම නිවේදනය IFSLS Intake 11 සිසුන් සඳහා පමණි.*_

ඔබ සැමගේ අනාගතයට සුබ පැතුම්! ✨

*- IFSLS Passed Students Association -*`,
    "/onlinecertificate": "📜 *ONLINE CERTIFICATE APPLICATION GUIDE*\n_G.C.E. (O/L & A/L) Exam Certificates & Online Birth Certificate_\n\n━━━━━━━━━━━━━━━━━━━━━━\n🎓 *1. G.C.E. O/L & A/L Exam Certificates (Online)*\nශ්‍රී ලංකා විභාග දෙපාර්තමේන්තුව හරහා විභාග සහතික Online මඟින් ඉල්ලුම් කිරීම:\n\n• *Official Portal:* https://doenets.lk\n• *Process:* Portal එකට පිවිස *Online Certificate Application* වෙත ගොස් අයදුම්පත සම්පූර්ණ කරන්න.\n• *Payment & Delivery:* Online හෝ තැපැල් කාර්යාලය මඟින් ගාස්තු ගෙවීමෙන් පසු තැපෑලෙන් (Post) සහතිකය ලබාගත හැක.\n• *Video Walkthrough:* https://www.facebook.com/share/v/1JxcGvZMoQ/\n\n━━━━━━━━━━━━━━━━━━━━━━\n👶 *2. Online Birth Certificate — උප්පැන්න සහතිකය (RGD e-BMD)*\nරෙජිස්ට්‍රාර් ජනරාල් දෙපාර්තමේන්තුවේ e-BMD සේවාව හරහා සහතික පිටපතක් ලබාගැනීම:\n\n• *Official Portal:* https://online.ebmd.rgd.gov.lk\n• *Step 01:* Portal එකට පිවිස අදාළ උප්පැන්න සහතික විස්තර ඇතුළත් කර Application එක Submit කරන්න.\n• *Step 02:* දින 2ක් ඇතුළත Email / SMS මඟින් ලැබෙන Payment Link එකෙන් Online ගෙවීම (Visa / MasterCard) සිදු කරන්න.\n• *Step 03:* තැපෑලෙන් (Speed / Registered Post) හෝ අදාළ ප්‍රාදේශීය ලේකම් කාර්යාලයෙන් සහතිකය ලබාගන්න (සාමාන්‍යයෙන් වැඩ කරන දින 5ක් පමණ ගතවේ).\n\n━━━━━━━━━━━━━━━━━━━━━━\n_⚠️ කරුණාකර සියලුම විස්තර (NIC, Index No / Registration Details) නිවැරදිව ඇතුළත් කරන්න. Official portals පමණක් භාවිතා කරන්න._",
    "/coursechange": "📝 *Course Change Letter Structure:*\n\n" +
                     "ඔබට Course එකක් හෝ Campus එකක් වෙනස් කරගැනීමට අවශ්‍ය නම් අමාත්‍යාංශයට යොමු කළ යුතු Letter එකේ Format එක මෙන්න (සිංහල letter එක edit කිරිම සදහා PC එකක් භාවිතා කරන්න සියලුම letters word document format එකෙන් ලබා දී ඇත):\n\n" +
                     "🔗 English Letter Format: https://docs.google.com/document/d/10vvIaWHQY_JpzJu80Uc0UjOT0uGaeWy1/edit?usp=sharing&ouid=113936433707512643329&rtpof=true&sd=true\n\n" +
                     "🔗 Sinhala Letter Format: https://docs.google.com/document/d/1qRNlfFBMn-ICdXM4Vsv2dISdkyYYjal3/edit?usp=sharing&ouid=113936433707512643329&rtpof=true&sd=true",
    "/affidavit": "📜 *AFFIDAVIT (දිවුරුම් ප්‍රකාශය) පිළිබඳ උපදෙස් සහ Document Link* 🏛️\n\n1️⃣ **දිවුරුම් ප්‍රකාශයක් (Affidavit) ලබා ගන්නේ කෙසේද?**\n• සාමදාන විනිශ්චයකාරවරයෙකු (JP - Justice of the Peace) හෝ දිවුරුම් කොමසාරිස්වරයෙකු (Commissioner for Oaths) ලවා සහතික කරගත යුතුය.\n• ඔබගේ නිවැරදි ජාතික හැඳුනුම්පත් (NIC) විස්තර සහ අදාළ කරුණු පැහැදිලිව ඇතුළත් කළ යුතුය.\n\n2️⃣ **අවශ්‍ය වන සාමාන්‍ය අවස්ථා:**\n• නම් වල වෙනස්කම් / අක්ෂර වින්‍යාසයේ දෝෂ (Name Correction)\n• ලිපිනයන් තහවුරු කිරීම (Address Verification)\n\n📁 *Download Affidavit Form / Sample (Google Drive):*\nhttps://drive.google.com/file/d/1MvbFANFnO8mYvgszPAJidsiVA0YEkQc4/view?usp=sharing\n\n✨ *වැඩි විස්තර සදහා Admin වරයෙක් සම්බන්ධ කරගන්න!*",
    "/ugccancel": "🚫 *UGC (රජයේ කැම්පස්) ලියාපදිංචිය අවලංගු කර පාසල් අස්වීමේ සහතිකය ලබාගැනීම:*\n\n" +
                  "ඔබ රජයේ විශ්වවිද්‍යාලයකට (UGC) තේරීපත්වී, පසුව IFSLS ණය යෝජනා ක්‍රමය යටතේ වෙනත් කැම්පස් එකකට යාමට අපේක්ෂා කරන්නේ නම්, UGC ලියාපදිංචිය නිල වශයෙන් අවලංගු කර (Cancel කර) පාසල් අස්වීමේ සහතිකය (School Leaving Certificate) ලබාගත යුතුය.\n\n" +
                  "📁 *අදාළ Official Document Form එක මෙතනින් ඩවුන්ලෝඩ් කරගන්න:*\n" +
                  "🔗 https://drive.google.com/file/d/113EmLqJJeRiPHdwp4XNJKZhlBIxsb1uR/view?usp=sharing",
    "/laptopguide": "💻 *LAPTOP GUIDE*\n\nකැම්පස් වැඩ වලට හරියන laptop එකක් තෝරගන්න පහළ options 4න් කැමති එක ගහන්න 👇\n\n1️⃣ */laptopguide recommend*\n• Budget (LKR), Degree/Field සහ Usage අනුව AI Laptop Recommendations\n\n2️⃣ */laptopguide compare*\n• Laptop models 2ක් හෝ වැඩි ගණනක් සංසන්දනය\n\n3️⃣ */laptopguide buyingguide*\n• Quick Buying Tips, Used Inspection Checklist & Scams ගැන කෙටි මගපෙන්වීම\n\n4️⃣ */laptopguide fullguide*\n• අපේ සම්පූර්ණ සිංහල Laptop Guide එක (කලින් තිබුණු full guide එක)\n\n💡 *උදාහරණ:*\n• `/laptopguide recommend`\n• `/laptopguide compare Dell Latitude 5511 vs ASUS Vivobook 14`\n• `/laptopguide buyingguide`\n• `/laptopguide fullguide`",
    "/jobs": "💼 *Internships & Job Opportunities (අධ්‍යාපනය අතරතුර රැකියා තොරතුරු):*\n\n" +
             "Degree එක කරන අතරතුර හෝ අවසානයේ Internships / Jobs හොයාගන්න පුළුවන් Groups පහතින් ලබාගත හැක:\n\n" +
             "🌐 *Top Job Portals:*\n" +
             "• LinkedIn (https://linkedin.com)\n" +
             "• TopJobs (https://topjobs.lk)\n" +
             "• Ikman Jobs (https://ikman.lk/jobs)\n\n" +
             "👥 *Community Groups:*\n" +
             "• *Jobs & Internships Group 01:* https://whatsapp.com/channel/0029Vb615LUHVvTdCZmE4B1A\n" +
             "• *Jobs & Internships Group 02:* https://whatsapp.com/channel/0029Va9Xpxx8PgsOtsAbFn45\n\n" +
             "💡 *Tip:* CV එකක් නිවැරදිව හදාගෙන LinkedIn Profile එක Update තබාගැනීමෙන් පහසුවෙන් Opportunities ලබාගත හැක.",
    "/boarding": "🏠 *Boarding Places & Accommodation (නවාතැන් පහසුකම් හොයාගන්නා හැටි):*\n\n" +
                 "ඔබගේ කැම්පස් එක අසලින් බෝඩිමක් / ඇනෙක්ස් එකක් හොයාගැනීමට පහත වෙබ් අඩවි සහ Video භාවිතා කරන්න:\n\n" +
                 "🎥 *බෝඩිම් සෙවීමේ උපදෙස් වීඩියෝව (Video Guide):*\n" +
                 "🔗 https://www.facebook.com/share/v/18ZG8KkSgf/\n\n" +
                 "🌐 *හොඳම Boarding Web Platforms:*\n" +
                 "• *Ikman.lk (Property Section):* https://lk.ikman.lk/en/ads/property/rooms-annexes\n" +
                 "• *Lankapropertyweb:* https://www.lankapropertyweb.com",
    "/results": "📊 *IFSLS Selection Results & Portal:*\n\n" +
                "ශිෂ්‍ය ණය (IFSLS) තේරීම් ප්‍රතිඵල (Selection Results) සහ ඔබගේ අයදුම්පතේ තත්ත්වය (Application / Appeal Status) පරීක්ෂා කිරීමට පහත නිල වෙබ් අඩවියට පිවිසෙන්න:\n\n" +
                "🌐 *Official IFSLS Portal:* https://studentloans.mohe.gov.lk/loan_application/\n" +
                "🌐 *Main Website:* https://studentloans.mohe.gov.lk\n\n" +
                "💡 *සටහන:* ප්‍රතිඵල නිකුත් වූ පසු ඔබගේ NIC / Login විස්තර මගින් Portal එකට log වී results පරීක්ෂා කරන්න. Intake 11 තේරීම් ප්‍රතිඵල (Selection Results) 2026 දෙසැම්බර් මස බලාපොරොත්තු විය හැක."
};

const campusAnswers = {
    "/sliit": "🎓 *SLIIT Campus*\n\n" +
              "📘 *Faculty of Humanities & Sciences*\n" +
              "• Bachelor of Education Honours in Social Sciences\n" +
              "  ✔️ *උ/පෙළ:* වාණිජ හෝ කලා අංශයෙන් එකවර 'S' 3ක්.\n" +
              "  ✔️ *සා/පෙළ:* සිංහල/දෙමළ, ගණිතය සහ ඉංග්‍රීසි සඳහා අවම 'S' 3ක්.\n\n" +
              "• Bachelor of Education Honours in Physical Sciences\n" +
              "  ✔️ *උ/පෙළ:* සංයුක්ත/උසස් ගණිතය, රසායන විද්‍යාව, භෞතික විද්‍යාව, ICT, සහ ගණිතය අතරින් 'S' 3ක්.\n" +
              "  ✔️ *සා/පෙළ:* සිංහල/දෙමළ, ගණිතය සහ ඉංග්‍රීසි සඳහා අවම 'S' 3ක්.\n\n" +
              "• Bachelor of Arts Honours in English\n" +
              "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් 'S' 3ක් (ඉංග්‍රීසි ප්‍රධාන විෂය විය යුතුයි) *හෝ* ඉංග්‍රීසි මාධ්‍යයෙන් හැදෑරූ ඕනෑම අංශයකින් 'S' 3ක්.\n\n" +
              "📊 *Faculty of Business*\n" +
              "• Bachelor of Business Administration Honours\n" +
              "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
              "  ✔️ *සා/පෙළ:* ගණිතය සඳහා අවම 'S' සාමාර්ථයක්.\n" +
              "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය ඈඳුනු පාඨමාලාවක් (Bridging Course) සමත් විය යුතුය).*\n\n" +
              "⚙️ *Faculty of Engineering*\n" +
              "• BSc Honours in Financial Mathematics and Applied Statistics\n" +
              "  ✔️ *උ/පෙළ:* සංයුක්ත ගණිතය සමඟ වෙනත් විෂයයන් දෙකක් සඳහා 'S' 3ක්.\n\n" +
              "• BSc Engineering Honours (Electrical & Electronic / Mechanical / Civil / Materials)\n" +
              "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා අංශයෙන් (සංයුක්ත ගණිතය, භෞතික විද්‍යාව, රසායන විද්‍යාව) අවම 'C' 2ක් සහ 'S' 1ක්.\n\n" +
              "💻 *Faculty of Computing*\n" +
              "• BSc in Information Technology\n" +
              "• BSc Honours in Software Engineering\n" +
              "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා හෝ ඉංජිනේරු තාක්ෂණ අංශයෙන් 'S' 3ක්.\n" +
              "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය සා/පෙළ ගණිතය 'C' සාමාර්ථයක් ලබා තිබිය යුතු අතර, ඈඳුනු පාඨමාලාවක් (Bridging Course) සමත් විය යුතුය).* ",
    "/nsbm": "🎓 *NSBM Green University*\n\n" +
             "📘 *Faculty of Humanities & Social Sciences*\n" +
             "• Bachelor of Laws (Honours) - LLB\n" +
             "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් එකවර 'C' 3ක් සහ ඉංග්‍රීසි සඳහා අවම 'S' 1ක්.\n" +
             "  ✔️ *සා/පෙළ:* ඉංග්‍රීසි සහ මව් භාෂාව සඳහා සම්මාන ඇතුළුව 'C' 3ක් සහ ගණිතය ඇතුළුව සාමාර්ථ 6ක්.\n\n" +
             "📊 *Faculty of Business*\n" +
             "• BSc in Business Management (Project Management) (Special)\n" +
             "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
             "  ✔️ *සා/පෙළ:* ඉංග්‍රීසි 'C' සහ ගණිතය 'S' සාමාර්ථයක්.\n" +
             "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය ඈඳුනු පාඨමාලාවක් සමත් විය යුතුය).*\n\n" +
             "⚙️ *Faculty of Engineering & Science*\n" +
             "• Bachelor of Interior Design\n" +
             "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් එකවර 'S' 3ක් සහ ඉංග්‍රීසි සඳහා 'S' 1ක්.\n" +
             "  ✔️ *සා/පෙළ:* ඉංග්‍රීසි 'C' සහ ගණිතය 'C' සාමාර්ථයක්.\n\n" +
             "💻 *Faculty of Computing*\n" +
             "• BSc Honours in Computer Networks\n" +
             "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා හෝ ඉංජිනේරු තාක්ෂණ අංශයෙන් 'S' 3ක් සහ ඉංග්‍රීසි සඳහා 'S' 1ක්.\n" +
             "  ✔️ *සා/පෙළ:* ඉංග්‍රීසි 'C' සාමාර්ථයක්.\n" +
             "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය සා/පෙළ ගණිතය 'C' සාමාර්ථයක් ලබා තිබිය යුතු අතර, ඈඳුනු පාඨමාලාවක් (Bridging Course) සමත් විය යුතුය).*\n\n" +
             "• BSc in Multimedia\n" +
             "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් 'S' 3ක් සහ ඉංග්‍රීසි සඳහා 'S' 1ක්.\n" +
             "  ✔️ *සා/පෙළ:* ඉංග්‍රීසි 'C' සහ ගණිතය 'C' සාමාර්ථයක්.",
    "/cinec": "🎓 *CINEC Campus*\n\n" +
              "📘 *Faculty of Humanities & Education*\n" +
              "• Bachelor of Education Honours in Information Technology / Early Childhood Education / Physical Education & Sports\n" +
              "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් එකවර 'S' 3ක්.\n" +
              "  ✔️ *සා/පෙළ:* සිංහල/දෙමළ, ගණිතය සහ ඉංග්‍රීසි ඇතුළුව අවම 'S' 3ක්.\n\n" +
              "• Bachelor of Arts Honours in English / BA in English\n" +
              "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් 'S' 3ක් (ගෞරව උපාධිය සඳහා ඉංග්‍රීසි ප්‍රධාන විෂය විය යුතුයි).\n" +
              "  ✔️ *සා/පෙළ:* BA in English සඳහා ඉංග්‍රීසි 'C' සාමාර්ථයක්.\n\n" +
              "📊 *Faculty of Management & Social Sciences*\n" +
              "• Bachelor of Management Honours (Supply Chain / Business Administration / HRM / Banking & Finance / Accounting / Marketing)\n" +
              "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
              "  ✔️ *සා/පෙළ:* ගණිතය 'S' සාමාර්ථයක්. (Accounting & Banking සඳහා සා/පෙළ ගණිතය සහ ව්‍යාපාර අධ්‍යනය 'C' සාමාර්ථ අවශ්‍යයි).\n\n" +
              "🔬 *Faculty of Health Science / Science*\n" +
              "• BSc Honours in Cosmetic Sciences / Industrial Pharmaceutical Science\n" +
              "  ✔️ *උ/පෙළ:* රසායන විද්‍යාව හෝ විද්‍යාව සඳහා තාක්ෂණය සමඟ (ජීව විද්‍යාව, භෞතික විද්‍යාව ආදී) වෙනත් විෂයයන් දෙකක් සඳහා 'S' 3ක්.\n\n" +
              "• BSc Honours in Medical & Health Product Management\n" +
              "  ✔️ *උ/පෙළ:* ජීව විද්‍යා, භෞතික විද්‍යා හෝ තාක්ෂණ අංශයෙන් 'S' 3ක්.\n\n" +
              "• BSc Honours in Chemistry\n" +
              "  ✔️ *උ/පෙළ:* ජීව විද්‍යා හෝ භෞතික විද්‍යා අංශයෙන් 'S' 3ක්.\n\n" +
              "• BSc Honours in Biomedical Sciences\n" +
              "  ✔️ *උ/පෙළ:* ජීව විද්‍යාව, රසායන විද්‍යාව සහ භෞතික විද්‍යාව/කෘෂිකර්මය සඳහා 'C' 3ක්.\n\n" +
              "⚙️ *Faculty of Engineering Technology*\n" +
              "• BSc Engineering Honours (Automotive / Civil / Electronics & Telecommunication / Mechanical / Mechatronics)\n" +
              "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා අංශයෙන් (සංයුක්ත ගණිතය, භෞතික විද්‍යාව, රසායන විද්‍යාව) අවම 'C' 2ක් සහ 'S' 1ක්.\n\n" +
              "💻 *Faculty of Computing*\n" +
              "• BSc Honours in Software Engineering / Computer Science (Network Security & Forensics)\n" +
              "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා හෝ ඉංජිනේරු තාක්ෂණ අංශයෙන් 'S' 3ක්.\n" +
              "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය සා/පෙළ ගණිතය 'C' සාමාර්ථයක් ලබා තිබිය යුතු අතර, ඈඳුනු පාඨමාලාවක් (Bridging Course) සමත් විය යුතුය).*",
    "/kiu": "🎓 *KIU Campus*\n\n" +
            "📘 *Faculty of Humanities & Social Sciences*\n" +
            "• BSc Honours in Psychology\n" +
            "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් 'S' 3ක්.\n" +
            "  ✔️ *සා/පෙළ:* ඉංග්‍රීසි සඳහා අවම 'S' සාමාර්ථයක්.\n\n" +
            "• Bachelor of Laws (Honours) - LLB\n" +
            "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් 'C' 2ක් සහ 'S' 1ක්.\n" +
            "  ✔️ *සා/පෙළ:* මව් භාෂාව සහ ඉංග්‍රීසි සඳහා 'C' සාමාර්ථයක්.\n\n" +
            "📊 *Faculty of Management*\n" +
            "• Bachelor of Management Honours (HR / Marketing / Business Analytics / Accounting)\n" +
            "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
            "  ✔️ *සා/පෙළ:* ගණිතය සඳහා 'S' සාමාර්ථයක් (Accounting සඳහා සා/පෙළ ගණිතය සහ ව්‍යාපාර අධ්‍යනය 'C' අවශ්‍යයි).\n\n" +
            "🔬 *Faculty of Health Sciences*\n" +
            "• BSc Honours in Biomedical Science / Acupuncture\n" +
            "  ✔️ *උ/පෙළ:* ජීව විද්‍යාව, රසායන විද්‍යාව සහ භෞතික විද්‍යාව/කෘෂිකර්මය සඳහා 'S' 3ක්.\n\n" +
            "💻 *Faculty of Computing*\n" +
            "• BSc Honours in Management Information Systems / Software Engineering / Computer Networks & Cyber Security / Data Science\n" +
            "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා හෝ ඉංජිනේරු තාක්ෂණ අංශයෙන් 'S' 3ක්.\n" +
            "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය සා/පෙළ ගණිතය 'C' සාමාර්ථයක් ලබා තිබිය යුතු අතර, ඈඳුනු පාඨමාලාවක් (Bridging Course) සමත් විය යුතුය).*",
    "/horizon": "🎓 *HORIZON Campus*\n\n" +
                "📘 *Faculty of Education*\n" +
                "• Bachelor of Education Honours in Biological Sciences / Information Technology\n" +
                "  ✔️ *උ/පෙළ:* ජීව විද්‍යාව, රසායන විද්‍යාව, භෞතික විද්‍යාව, කෘෂිකර්මය අතරින් 'S' 3ක්.\n" +
                "  ✔️ *සා/පෙළ:* සිංහල/දෙමළ, ගණිතය සහ ඉංග්‍රීසි සඳහා අවම 'S' 3ක්.\n\n" +
                "📊 *Faculty of Management*\n" +
                "• Bachelor of Management (Honours) / BSc in Management (HRM)\n" +
                "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
                "  ✔️ *සා/පෙළ:* ගණිතය සඳහා අවම 'S' සාමාර්ථයක්.\n\n" +
                "⚙️ *Faculty of Science / Technology*\n" +
                "• BSc Honours in Biotechnology / Bachelor of Biosystems Technology Honours\n" +
                "  ✔️ *උ/පෙළ:* ජීව විද්‍යා හෝ ජෛව පද්ධති තාක්ෂණ අංශයෙන් 'S' 3ක්.\n\n" +
                "💻 *Faculty of Information Technology*\n" +
                "• BSc Honours in Information Technology / Data Science / IT (Networking)\n" +
                "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා හෝ ඉංජිනේරු තාක්ෂණ අංශයෙන් 'S' 3ක්.\n" +
                "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය සා/පෙළ ගණිතය 'C' සාමාර්ථයක් ලබා තිබිය යුතු අතර, ඈඳුනු පාඨමාලාවක් (Bridging Course) සමත් විය යුතුය).*",
    "/sltc": "🎓 *SLTC (Sri Lanka Technological Campus)*\n\n" +
             "📊 *Faculty of Business & Management*\n" +
             "• Bachelor of Business Management Honours (Supply Chain / Operations / Marketing / Accounting) / BSc in Tourism & Hospitality\n" +
             "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
             "  ✔️ *සා/පෙළ:* ගණිතය සඳහා අවම 'S' සාමාර්ථයක්.\n\n" +
             "⚙️ *Faculty of Engineering*\n" +
             "• BSc Engineering Honours (Electronics & Telecom / Electrical Power / ICT / Civil)\n" +
             "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා අංශයෙන් (සංයුක්ත ගණිතය, භෞතික විද්‍යාව, රසායන විද්‍යාව) අවම 'C' 2ක් සහ 'S' 1ක්.\n\n" +
             "• Bachelor of Technology Honours (Electronics / Agricultural Tech) / BSc Honours in Biosystems Engineering\n" +
             "  ✔️ *උ/පෙළ:* භෞතික, ජීව විද්‍යා හෝ තාක්ෂණ අංශයෙන් 'S' 3ක්.\n\n" +
             "💻 *Faculty of Computing*\n" +
             "• BSc Honours in Data Science / Software Engineering / Cyber Security / Cloud Computing\n" +
             "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා හෝ ඉංජිනේරු තාක්ෂණ අංශයෙන් 'S' 3ක්.\n" +
             "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය සා/පෙළ ගණිතය 'C' සාමාර්ථයක් ලබා තිබිය යුතු අතර, ඈඳුනු පාඨමාලාවක් (Bridging Course) සමත් විය යුතුය).*",
    "/saegis": "🎓 *SAEGIS Campus*\n\n" +
               "📘 *Faculty of Humanities & Social Sciences*\n" +
               "• Bachelor of Arts in English\n" +
               "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් එකවර 'S' 3ක්.\n\n" +
               "📊 *Faculty of Business*\n" +
               "• Bachelor of Business Administration / BBM Honours (Marketing / HRM / Tourism / Logistics)\n" +
               "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
               "  ✔️ *සා/පෙළ:* ගණිතය සඳහා අවම 'S' සාමාර්ථයක්.\n\n" +
               "💻 *Faculty of Computing*\n" +
               "• BSc in Information Technology / BSc Honours in IT / Software Engineering / Computer Science\n" +
               "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා හෝ ඉංජිනේරු තාක්ෂණ අංශයෙන් 'S' 3ක්.\n" +
               "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය සා/පෙළ ගණිතය 'C' සාමාර්ථයක් ලබා තිබිය යුතු අතර, ඈඳුනු පාඨමාලාවක් (Bridging Course) සමත් විය යුතුය).*",
    "/icbt": "🎓 *ICBT Campus*\n\n" +
             "📊 *Faculty of Business*\n" +
             "• Bachelor of Business Management Honours\n" +
             "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
             "  ✔️ *සා/පෙළ:* ගණිතය සඳහා අවම 'S' සාමාර්ථයක්.\n\n" +
             "💻 *Faculty of Computing*\n" +
             "• BSc Honours in Software Engineering / IT (Cyber Security / Data Science / AI)\n" +
             "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා හෝ ඉංජිනේරු තාක්ෂණ අංශයෙන් 'S' 3ක්.\n" +
             "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය සා/පෙළ ගණිතය 'C' සාමාර්ථයක් ලබා තිබිය යුතු අතර, ඈඳුනු පාඨමාලාවක් (Bridging Course) සමත් විය යුතුය).*",
    "/bci": "🎓 *BCI Campus*\n\n" +
            "📘 *Faculty of Humanities & Social Sciences*\n" +
            "• Bachelor of Education Honours (Primary Education / Early Childhood)\n" +
            "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් 'S' 3ක්.\n" +
            "  ✔️ *සා/පෙළ:* සිංහල/දෙමළ සහ ගණිතය සඳහා 'S' ද, ඉංග්‍රීසි සඳහා 'C' සාමාර්ථයක්ද ලබා තිබීම.\n\n" +
            "• BSc Honours in Counseling Psychology\n" +
            "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් 'S' 3ක් සහ ඉංග්‍රීසි සඳහා 'S' 1ක්.\n\n" +
            "📊 *Faculty of Business*\n" +
            "• Bachelor of Business Management Honours\n" +
            "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
            "  ✔️ *සා/පෙළ:* ගණිතය සඳහා අවම 'S' සාමාර්ථයක්.\n\n" +
            "💻 *Faculty of Computing*\n" +
            "• BSc Honours in Information Technology / Software Engineering\n" +
            "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා හෝ ඉංජිනේරු තාක්ෂණ අංශයෙන් 'S' 3ක්.\n" +
            "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය සා/පෙළ ගණිතය 'C' සාමාර්ථයක් ලබා තිබිය යුතු අතර, ඈඳුනු පාඨමාලාවක් (Bridging Course) සමත් විය යුතුය).*",
    "/icasl": "🎓 *ICASL Campus*\n\n" +
              "📊 *Faculty of Business*\n" +
              "• BSc in Applied Accounting (Special / General)\n" +
              "  ✔️ *උ/පෙළ:* ගිණුම්කරණය ඇතුළුව වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ඕනෑම අංශයකින් 'S' 3ක්.\n" +
              "  ✔️ *සා/පෙළ:* ගණිතය සහ ව්‍යාපාර අධ්‍යනය හා ගිණුම්කරණය සඳහා 'C' සාමාර්ථයක්.\n\n" +
              "• BBM Honours in Business Analytics\n" +
              "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
              "  ✔️ *සා/පෙළ:* ගණිතය සඳහා අවම 'S' සාමාර්ථයක්.",
    "/esoft": "🎓 *ESOFT Metro Campus*\n\n" +
              "📊 *Faculty of Business*\n" +
              "• Bachelor of Business Management Honours\n" +
              "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
              "  ✔️ *සා/පෙළ:* ගණිතය සඳහා අවම 'S' සාමාර්ථයක්.\n\n" +
              "💻 *Faculty of Computing*\n" +
              "• BSc Honours in Information Technology\n" +
              "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් එකවර 'S' 3ක් ලබා තිබීම.",
    "/siba": "🎓 *SIBA Campus*\n\n" +
             "📊 *Faculty of Business*\n" +
             "• Bachelor of Business Management Honours\n" +
             "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
             "  ✔️ *සා/පෙළ:* ගණිතය සඳහා අවම 'S' සාමාර්ථයක්.\n\n" +
             "💻 *Faculty of Computing*\n" +
             "• BSc in Information Technology\n" +
             "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා හෝ ඉංජිනේරු තාක්ෂණ අංශයෙන් 'S' 3ක්.\n" +
             "  *(සටහන: ඕනෑම අංශයකින් 'S' 3ක් ඇති අය සා/පෙළ ගණිතය 'C' සාමාර්ථයක් ලබා තිබිය යුතු අතර, ඈඳුනු පාඨමාලාවක් (Bridging Course) සමත් විය යුතුය).*",
    "/slita": "🎓 *SLITA Campus*\n\n" +
              "⚙️ *Faculty of Engineering & Technology*\n" +
              "• BSc in Textile & Apparel Technology / Textile & Apparel Studies\n" +
              "  ✔️ *උ/පෙළ:* භෞතික විද්‍යා, ජීව විද්‍යා හෝ තාක්ෂණ අංශයෙන් 'S' 3ක් (Apparel Studies සඳහා ඕනෑම අංශයකින් 'S' 3ක්).\n" +
              "  ✔️ *සා/පෙළ:* ගණිතය සහ විද්‍යාව සඳහා අවම වශයෙන් වාර දෙකක් තුළ 'C' සාමාර්ථයක්.\n\n" +
              "• Bachelor of Technology Honours in Environmental Technology\n" +
              "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් 'S' 3ක් එකවර ලබා තිබීම.",
    "/niibs": "🎓 *NIIBS Campus*\n\n" +
              "💻 *Faculty of Computing*\n" +
              "• BSc Honours in Information Technology\n" +
              "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් එකවර 'S' 3ක් ලබා තිබීම.",
    "/ichem": "🎓 *ICHEM Campus*\n\n" +
              "🔬 *Faculty of Science*\n" +
              "• BSc Honours in Chemical Science\n" +
              "  ✔️ *උ/පෙළ:* ජීව විද්‍යා හෝ භෞතික විද්‍යා අංශයෙන් එකවර 'S' 3ක් ලබා තිබීම.",
    "/lyc": "🎓 *LYC Campus*\n\n" +
            "📘 *Faculty of Education*\n" +
            "• Bachelor of Education Honours in Primary Education\n" +
            "  ✔️ *උ/පෙළ:* ඕනෑම අංශයකින් එකවර 'S' 3ක් ලබා තිබීම.\n" +
            "  ✔️ *සා/පෙළ:* සිංහල/දෙමළ, ගණිතය සහ ඉංග්‍රීසි සඳහා අවම 'S' 3ක් ලබා තිබීම.",
    "/bms": "🎓 *BMS*\n\n" +
            "📊 *Faculty of Business*\n" +
            "• Bachelor of Business Management Honours\n" +
            "  ✔️ *උ/පෙළ:* වාණිජ අංශයෙන් 'S' 3ක් *හෝ* ආර්ථික විද්‍යාව ඇතුළුව ඕනෑම අංශයකින් 'S' 3ක්.\n" +
            "  ✔️ *සා/පෙළ:* ගණිතය සඳහා අවම 'S' සාමාර්ථයක්."
};

const MENU_MESSAGE =
    `*🎓 IFSLS 2026/27 සම්පූර්ණ තොරතුරු මෙනුව 🎓*\n\n` +
    `*පොදු තොරතුරු සඳහා පහත කමාන්ඩ් Type කරන්න:*\n` +
    `📚 */faq-si* - නිතර අසනු ලබන ප්‍රශ්න සිංහල` + "\n" +
    `📚 */faq-en* - නිතර අසනු ලබන ප්‍රශ්න English` + "\n" +
    `📊 */cutoff* - Z-Score based campus selection (previous intake students Z-Score අනුව, official cutoff පමණක් නොවේ)` + "\n" +
    `📘 */about* - IFSLS යනු කුමක්ද?\n` +
    `✅ */eligibility* - මූලික සුදුසුකම්\n` +
    `💰 */loan* - ණය මුදල සහ දීමනාව\n` +
    `💰 */maxloan* - උපරිම ණය මුදල් සිමාව\n` +
    `⏳ */repayment* - ණය ආපසු ගෙවීම\n` +
    `❌ */disqualified* - අයදුම් කළ නොහැක්කේ කාටද?\n` +
    `✍️ */guarantors* - ඇපකරුවන්\n` +
    `📝 */gform* - Cutoff Google Form එක\n` +
    `🌉 */bridging* - ඈඳුනු පාඨමාලා කල යුතු අය\n` +
    `🌉 */bridginginfo* - ඈඳුනු පාඨමාලා කරන්නේ කොහොමද?\n` +
    `👤 */private* - Private අයදුම්කරුවන්\n` +
    `📂 */documents* - සම්මුඛ පරීක්ෂණ ලියකියවිලි\n` +
    `📌 */stipend* - ශිෂ්‍යාධාර දීමනා පිළිබඳව.\n` +
    `📌 */conditions* - Degree හදාරන කාලය තුලදි පිලිපැදිය යුතු නීති.\n` +
    `📌 */applycenters* - Apply කීරිමේ මධ්‍යස්ථාන පිළිබඳ විස්තර.\n` +
    `📝 */applysteps* - අයදුම් කරන පියවර\n` +
    `📝 */afterapplysteps* - අයදුම් කිරීමෙන් පසු \n` +
    `📌 */specialnotes* - Interviews වලින් පසු වැදගත් විස්තර\n` +
    `⏰ */deadline* - අවසන් දිනය\n` +
    `✅ */ministrycontact* - Ministry Department එක contact කරන ආකාරය\n\n` +
    `✅ */results* - IFSLS selection results check කරන ආකාරය \n\n` +
    `📌 */onlinecertificate* - O/L & A/L Exam Certificates Online ගෙන්න ගන්නා ආකාරය \n` +
    `📌 */coursechange* - Course Change Letter Format\n` +
    `📌 */affidavit* - දිවුරුම් ප්‍රකාශයක් ලබා ගැනීම සදහා\n` +
    `📌 */ugccancel* - UGC Registration Cancel කරන ආකාරය\n` +
    `💻 */laptopguide* - AI Laptop Guide (recommend / compare / buyingguide / fullguide)\n` +
    `🌐 */campusesweb* (or */webcampus*) - Verified Official Campus Website Links\n` +
    `📌 */jobs* - Internships සහ Jobs විස්තර \n` +
    `📌 */boarding* - බෝඩිම් සොයාගන්නා ආකාරය / Accommodation Web & Video\n\n` +
    `*📄 මාර්ගෝපදේශක PDF (භාෂා 3):*\n` +
    `🇱🇰 */guidepdf-si* - සිංහල මාර්ගෝපදේශකය\n` +
    `🌍 */guidepdf-ta* - දෙමළ මාර්ගෝපදේශකය\n` +
    `🇬🇧 */guidepdf-en* - ඉංග්‍රීසි මාර්ගෝපදේශකය\n\n` +
    `*🏫 කැම්පස් අනුව උපාධි සහ අදාළ A/L සුදුසුකම් බැලීමට පහත නම Type කරන්න:*\n` +
    `*/sliit* | */nsbm* | */cinec* | */kiu*\n` +
    `*/sltc* | */saegis* | */horizon* | */icbt*\n` +
    `*/bci* | */icasl* | */esoft* | */siba*\n` +
    `*/slita* | */niibs* | */ichem* | */lyc* | */bms*`;

function extractMessageText(msg) {
    const m = msg.message;
    if (!m) return "";
    const type = getContentType(m);
    if (type === "conversation") return m.conversation || "";
    if (type === "extendedTextMessage") return m.extendedTextMessage?.text || "";
    if (type === "imageMessage") return m.imageMessage?.caption || "";
    if (type === "videoMessage") return m.videoMessage?.caption || "";
    return "";
}


// --- Laptop Guide Sub-Commands (/laptopguide recommend | compare | buyingguide) ---
const OLD_FULL_LAPTOP_GUIDE_TEXT = "💻 *Undergraduate Laptop Buying Guide 2026*\n\nහැමෝම මේ දවස් වල campus apply කරන ගමන් නේ. ඉතින් ගොඩක් අයට එන ප්‍රශ්නයක් තමා කොහොමද අපි අපේ ඉස්සරහට degree එකට ගැලපෙන laptop model එකක් එහෙම නැත්නම් PC එකක් select කරගන්නේ කියල. \n\nඉතින් undergraduate level එකේ ඉන්න ඔයාලට ඉස්සරහටම කියන්න ඕන studio එකක් කරන ගානට යන performance ඕන devices මේ කාලෙට අවශ්‍ය නැ කියන එක. මොකද ඔයාලා invest කරල buy කරන්නෙ නෑ නේද තාම? හැමෝම තියනවා නේ ආර්ථික පැත්තෙන් අඩුපාඩුකම්. ඉතින් normally day to day campus වැඩ ටික කරගන්න model එකක් select කරගන්න විදිහ අපි බලමු. මමත් undergraduate level එකේ ඉන්න නිසා මගේ personal experience එක, knowledge එක මම share කරගන්නවා ඔයාලත් එක්ක 😊💗\n\n📌 *Question 01*\nමම යන්න ඕන Brand new ද used condition laptop එකකටද?\n\n✅ *Answer:*\nඒක සම්පූර්ණයෙන්ම තීරණය වෙන්නේ ඔයාගේ budget එක මත. හිතන්න ඔයාගේ අතේ මේ වෙලාවේ තියෙන්නේ රුපියල් 80,000ක් වගේ. ඉතින් එතනින් එහාට ඔයාට සල්ලි නැහැ. හැමෝම දන්නවා 80කට brand new එකකට යන්න අමාරුයි කියලා. ඉතින් 80ට ගැලපෙන හොඳම conditions තියෙන used model එකකට ඔයාට යන්න වෙනවා.\n\n📌 *Question 02*\nUsed model එකක් purchase කරනකොට බලන්න ඕන දේවල් මොනවද?\n\n✅ *Answer:*\nමේක හොඳ ප්‍රශ්නයක්! ඉහේ කෙස් ගානට laptop sell කරන shops තියෙනවා දැන් ලංකාවේ. ඒ අස්සේ බාල කුණු ගොඩවල් විකුණන shops තියෙනවා customer ගොනාට විකුණලා. ඉතින් ඔයාලා purchase කරන second hand device එක ගන්න කලින් එතනින් අහලා දැනගන්න ඒ device එක Refurbished laptop එකක් ද කියලා. කොයි වෙලාවකවත් refurbished model එකකට යන්න එපා! මොකද hardware parts ගොඩක් දුරට original parts නෙවේ. ඉතින් ඔයාලා long term 4 Year + use කරන්න බලාපොරොත්තු වෙන නිසා 'A+ Grade' කියල models තියෙනවා, ඒ model එකකට යන්න.\n\n📌 *Question 03*\nහරි A+ grade එකක් තෝරගත්තා, කොහොමද අපි ඒක check කරගන්නේ හරියට shop එකේදි?\n\n✅ *Answer:*\nඔයා කලින් Model එක select කරගෙන යනවනං shop එකෙන් ඒ model එක ඔයාට පෙන්නයි. මේ වැඩේට පැයක් 2ක් වගේ යයි. මතක ඇතුව ඔයා යනකොට pen එකකට හොඳ high quality video clip එකක් download කරගෙන දාලා අරගෙන යන්න.\n\n1️⃣ **Physical Condition:** laptop එක අතට දුන්නහම physical conditions check කරන්න. කොන් තැලිලා සිරිලා තියෙනවනම් purchase කරන්න එපා 👋\n2️⃣ **Ports Check:** pen drive එක USB ports වලට plug කර බලන්න. issue එකක් නැතුව pen එක වැඩනම් USB OK ✅ අනිත් ports ටිකත් check කරගන්න.\n3️⃣ **Display, Sound & Battery:** pen drive එකේ video එක play කරන්න. brightness full වැඩි කරලා, charge එකේ තියෙනවනං unplug කරන්න. speakers volume එක 75%ක් දාලා sounds check කරන්න. display එකේ burn marks එහෙම තියෙනවද බලාගන්න. විනාඩි 10ක් විතර video එක play කරන්න.\n4️⃣ **WiFi Connection:** shop එකෙන් wifi connect කරලා connections stable ද බලන්න.\n\n📌 *Question 04*\nWarranty Period එක කොහොමද Decide කරන්නෙ?\n\n✅ *Answer:*\nUsually warranty period එක used වලට මාස 3 - 6ක් ලැබෙනවා. සති ගණන් වල Checking warranty විතරක් කියන තැන් වලින් laptop ගන්න එපා ❌\n\n📌 *Question 05*\nඔය ඔක්කොම හරි කියමු, performance කොහොමද select කරගන්න ඕන?\n\n✅ *Answer:*\nදැන් තමා හොඳම ප්‍රශ්නේ! Degree එක එක්ක බලමු අඩුම තියෙන්න ඕන specs ටික:\n\n📝 **IT Degree එකකට (Minimum Specs):**\n• **CPU:** Core i5 8th gen UP (eg: 8600U / 8300H - H නම් high performance, U නම් battery life එකට හොඳයි)\n• **RAM:** 16GB Must or Upper\n• **Storage:** 512GB - 2TB SSD (M.2 හෝ NVMe support වෙන්න ඕන)\n• **OS:** Windows 11 64-bit\n• **GRAPHIC CARD:** INTEL UHD ඇති සාමාන්‍ය IT Degree එකකටනම් Multimedia වගේ Special Degree එකක්නම් Minimum RTX 2050 වගේ card එකකට යන්න (Equal to GTX 1060) \n\n📝 **Engineering / Management / Art (IT නොවන ඕනම Degree එකකට):**\n• **CPU:** Core i5 8th gen UP\n• **RAM:** 8GB\n• **Storage:** 256GB - 1TB SSD (M.2 NVMe)\n\n📌 *Question 06*\nමට brand new laptop එකකට යන්න ඕන, budget එක 2Lakh වගේ තියෙනවා. මම මොකද කරන්නේ?\n\n✅ *Answer:*\nප්‍රශ්නයක් නැහැ! ඔයා මොන degree එක කරත් brand new ඒ ගානට යනවනං minimum i5 12th gen / 13th gen වගේ performance තියෙන laptop එකකට යන්න 😊👋\n\n📌 *Question 07*\nඔය ඔක්කොම කිව්වේ intel වලටනෙ, AMD Ryzen යනවනං කොහොමද?\n\n✅ *Answer:*\nRyzen වගේ යනවනං Ryzen 5 5000 series එකක් වගේ බලන්න minimum brand new ගන්නකොට.\n\n📌 *Question 08*\nඑතකොට MacBook එකකට යන්න එපාද?\n\n✅ *Answer:*\nසල්ලි තියෙනවනම් අවුලක් නැහැ 😂 යන්න අනේ! හැබැයි issues තියෙනවා. ඔයා IT කරන කෙනෙක් නම් ගොඩක් virtual machines වගේ run කරන්න වෙනවා. එතකොට පොඩි පොඩි issues එනවා, dual booting කරන්න අමාරුයි. තව ගොඩක් අය crack software use කරන්නේ (ලංකාවේ කවුද genuine software පාවිච්චි කරන්නේ 😂🤭). Apple වල security එකත් එක්ක crack software වල ප්‍රශ්න ඇති වෙනවා ☹️. හොඳම දේ undergraduate වශයෙන් risk එකක් නොගෙන Windows වලට යන්න 😊✅\n\n📌 *Question 09*\nඅපිට used and brand new යනවනං හොඳ laptop models මොනවද?\n\n✅ *Answer:*\nBrand එක මත depend වෙන්න එපා කොයි වෙලාවකවත්. හැම brand එකකම මොක්ක හරි issue එකක් තියෙනවා.\n\n🔴 **Recommended Used Models :**\n• Dell Vostro / Latitude\n• Acer Aspire\n• HP EliteBook\n• Lenovo ThinkPad T Series & Yoga Series \n\n🔴 **Brand New Budget Friendly:**\n• Asus ExpertBook / VivoBook\n• HP Pavilion / Notebooks\n• Acer Aspire 5 or upper\n• Lenovo ThinkBook / IdeaPad\n\n🔴 **Gaming Series:**\n• HP Victus\n• Asus TUF\n• MSI Cyber\n• Lenovo Legion\n• Lenovo LOQ";
const CAMPUS_DIRECTORY_TEXT = "🎓 *APPROVED CAMPUSES & INSTITUTES DIRECTORY*\n\nපහළින් දැක්වෙන්නේ official websites සමඟ සකස් කරන ලද ලැයිස්තුවයි. Link එක මත tap කර නිල වෙබ් අඩවියට පිවිසෙන්න:\n\n🏛️ *Official Portal*\n\n• https://studentloans.mohe.gov.lk/ — *IFSLS Official Portal* (Ministry of Education)\n\n🏫 *Universities & Higher Education Campuses*\n\n• https://www.sliit.lk/ — *SLIIT* (Sri Lanka Institute of Information Technology)\n\n• https://www.nsbm.ac.lk/ — *NSBM* (NSBM Green University)\n\n• https://sltc.ac.lk/ — *SLTC* (SLTC Research University)\n\n• https://kiu.ac.lk/ — *KIU* (KAATSU International University)\n\n• https://www.cinec.edu/ — *CINEC* (CINEC Campus)\n\n• https://horizoncampus.edu.lk/ — *HORIZON* (Horizon Campus)\n\n\n• https://siba.edu.lk/ — *SIBA* (SIBA Campus)\n\n• https://saegis.ac.lk/ — *SAEGIS* (Saegis Campus)\n\n• https://esoft.lk/ — *ESOFT* (ESOFT Metro Campus)\n\n• https://ichemc.ac.lk/ — *ICHEM* (Institute of Chemistry Ceylon)\n\n• https://icbt.lk/ — *ICBT* (ICBT Campus)\n\n• https://www.bci.lk/ — *BCI* (BCI Campus)\n\n• https://niibs.lk/ — *NIIBS* (NIIBS Campus)\n\n• https://www.bms.ac.lk/ — *BMS* (Business Management School)\n\n• https://lyceumcampus.lk/ — *LYC* (Lyceum Campus)\n\n• https://www.casrilanka.com/ — *ICASL* (CA Sri Lanka)\n\n📌 *Note:* අයදුම් කිරීමට හෝ වැඩසටහන් තහවුරු කර ගැනීමට පෙර අදාළ ආයතනයේ නිල වෙබ් අඩවියෙන් නවතම තොරතුරු තහවුරු කර ගන්න.";
const LAPTOP_BUYING_GUIDE_TEXT = "📘 *LAPTOP BUYING GUIDE*\n\nකඩේට ගිහින් හදිස්සියේ වැරදි එකක් අරන් පස්සේ දුක් නොවෙන්න මේ ටික හොඳට බලන්න 👇\n\n*1️⃣ Brand-New vs Used:*\n• *Used Business Laptops* (Latitude, ThinkPad, EliteBook වගේ corporate series): Build quality හොඳයි, RAM/SSD upgrade කරන්න පුළුවන්, budget එකට හොඳ value එකක් තියෙනවා. Battery wear සහ කෙටි warranty ගැන අවධානයෙන් ඉන්න.\n• *Brand-New Laptops:* Official warranty සහ අලුත් generation efficiency ලැබෙනවා. Entry-level slow/low-spec models වලට නොරැවටී තමන්ගේ වැඩේට ගැලපෙන spec එකක් ගන්න.\n\n*2️⃣ Used Laptop Inspection Checklist:*\n• *Battery & SSD Health:* Windows වල `powercfg /batteryreport` සහ `CrystalDiskInfo` (හෝ Mac වල Cycle Count / Capacity / Drive health) බලන්න. Fan noise සහ heat load එකත් check කරන්න.\n• *Display, Keyboard, Ports & Hinges:* Screen (dead pixels, white spots, flickers), හැම keyboard key එකක්ම, touchpad, USB/Type-C/HDMI/audio/Wi-Fi/cam/mic, සහ hinges/body cracks බලන්න.\n• *BIOS Lock & Warranty:* BIOS password / Computrace (`Activated` නම් avoid කරන්න), Mac වල iCloud sign-out & MDM lock check කරන්න. Original charger එකත් එක්ක ලිඛිත checking/hardware warranty ගන්න.\n\n*3️⃣ Intel / AMD Processors & MacBook Guide:*\n• පරණ generation i7 නමට වඩා, අලුත් generation i5 / Ryzen 5 (IT/Engineering වලට 16GB RAM + NVMe SSD) ගොඩක් practical.\n• *MacBook:* Apple Silicon (M1 / M2 / M3 / M4) models වලට යන්න; පරණ 2017–2019 Intel MacBooks avoid කරන්න. RAM/SSD upgrade කරන්න බැරි නිසා 16GB+ ගන්න එක safer; ඔයාගේ degree එකේ Windows-only CAD/engineering tools තියෙනවද කියලත් බලන්න.\n\n*4️⃣ Scams & ගන්න එපා දේවල්:*\n• 4GB RAM, HDD-only, locked BIOS/MDM/iCloud units, warranty bill නැති risky deals, හෝ 'A+/new' කියලා බොරුවට push කරන unverified units ගන්න එපා.";

function buildLaptopGuidePrompt(mode, userArgs) {
  const rules = [
    "You are a friendly, practical Sri Lankan university laptop advisor replying on WhatsApp.",
    "Write in clean, natural, encouraging English.",
    "STRICT FORMATTING RULES FOR WHATSAPP:",
    "- NEVER use markdown tables (no | pipes or |---| rows). Ever.",
    "- Put a blank line between EVERY section AND a blank line between EVERY bullet point so lines never look cramped.",
    "- Use single *asterisks* for bold (never **double asterisks**) and • for bullet points.",
    "STRICT ACCURACY RULES:",
    "- Never invent exact hardware specs, warranty terms, or stock availability. If unverified, state clearly that exact specs vary by unit/variant and should be confirmed with the seller or official spec sheets."
  ].join("\n");

  if (mode === "recommend") {
    const _verifiedSpecs = typeof getVerifiedSpecsContext === "function" ? getVerifiedSpecsContext(userArgs) : "";
    return [
      rules,
      _verifiedSpecs,
      "Task: Short WhatsApp Laptop Recommendation (/laptopguide recommend)",
      "User input: " + (userArgs || "(none provided)"),
      "STRICT LENGTH: Keep total reply under ~160 words. Max 2 short bullets per section. NO long paragraphs.",
      "Match the user's actual degree/usage from input (do NOT invent a different degree).",
      "Separate sections with --- and put ONE blank line between bullets.",
      "Format:",
      "🎯 *Quick Picks*",
      "• *<Model 1>:* <short reason>",
      "• *<Model 2>:* <short reason>",
      "---",
      "🔄 *New vs Used*",
      "• *Used:* <1 line>",
      "• *New:* <1 line>",
      "---",
      "⚡ *Specs & Battery*",
      "• <1 line RAM/SSD/battery>",
      "---",
      "✅ *Bottom Line*",
      "• <1 short action tip>"
    ].filter(Boolean).join("\n");
  }

  if (mode === "compare") {
    const _verifiedSpecs = typeof getVerifiedSpecsContext === "function" ? getVerifiedSpecsContext(userArgs) : "";
    return [
      rules,
      _verifiedSpecs,
        "Task: Laptop Comparison (/laptopguide compare)",
        "User input: " + (userArgs || "(none provided)"),
        "If fewer than 2 models are given, ask which models to compare in 2 short lines.",
        "CRITICAL ACCURACY RULES: Do not invent CPU generations, SKUs, or LKR prices. Never mix Intel vs AMD sub-variants as if identical. Explicitly state RAM upgradeability (SODIMM slots vs soldered) and NVMe/SSD info when known, or mark as verify-per-SKU. NO markdown tables and NO double bullets.",
        "Follow this exact structure (single *bold* asterisks, --- between sections, blank line between EVERY bullet):",
        "💻 *<Model A> vs. <Model B>*",
        "",
        "⚠️ *Note:* Exact configuration details vary by unit and region—confirm exact specs, service tag/serial, and warranty with the seller.",
        "",
        "---",
        "",
        "🔍 *Core Specs (Typical)*",
        "",
        "• *CPU & TDP:* ...",
        "",
        "• *GPU:* ...",
        "",
        "• *RAM & Storage (Upgradeability):* ...",
        "",
        "• *Display & Weight:* ...",
        "",
        "• *Battery & Ports:* ...",
        "",
        "---",
        "",
        "⚡ *Real-World Performance*",
        "",
        "• *Daily & Multitasking:* ...",
        "",
        "• *Thermals & Chassis:* ...",
        "",
        "• *Battery Life:* ...",
        "",
        "---",
        "",
        "💻 *Uni Software & VMs*",
        "",
        "• *IDEs, Docker & VMs:* ...",
        "",
        "---",
        "",
        "🏆 *Verdict*",
        "",
        "• *Best for <Model A>:* ...",
        "",
        "• *Best for <Model B>:* ...",
        "",
        "---",
        "",
        "📌 *Sri Lanka Buyer Checklist*",
        "",
        "• *Used/Refurb:* battery health %, SSD health, hinges, BIOS lock.",
        "",
        "• *Seller Check:* bottom sticker/spec sheet + clear warranty terms.",
        "",
        "End with a warm 1-line closing wish for their studies."
    ].join("\n");
  }

  return rules;
}


function formatWhatsAppCompareText(text) {
  let out = String(text || "");

  // 1. Strip leaked prompt instruction line
  out = out.replace(/^End with a warm 1-line closing wish[^\n]*\n?/gim, "");

  // 2. Fix known typo
  out = out.replace(/\bFHS\/High refresh\b/gi, "FHD+ / high-refresh");

  // 3. Normalize markdown bold (**) -> WhatsApp (*)
  out = out.replace(/\*\*([^*]+?)\*\*/g, "*$1*");
  out = out.replace(/\*\*/g, "*");

  // 4. Fix double bullets
  out = out.replace(/(?:•\s*){2,}/g, "• ");

  // 5. Split inline "Model A — ... Model B — ..." in Display/Battery/RAM lines
  out = out.replace(/\s+([A-Z][A-Za-z0-9\s\-]{2,26}?)\s+[—–-]\s+(?=~?\d|14|15|16|USB|HDMI|RJ45)/g, "\n  ▪ *$1:* ");

  // 6. Blank line between bullet items
  out = out.replace(/\n(•\s*[^\n]+)\n(•\s*)/g, "\n$1\n\n$2");

  // 7. Collapse 3+ newlines
  out = out.replace(/\n{3,}/g, "\n\n");

  return out.trim();
}

async function tryHandleCampusesCommand(sock, remoteJid, keyMsg, rawText) {
  const cmd = String(rawText || "").trim().split(/\s+/)[0].toLowerCase();
  if (cmd === "/campusesweb" || cmd === "/webcampus" || cmd === "/campuses") {
    await sock.sendMessage(remoteJid, { text: CAMPUS_DIRECTORY_TEXT }, { quoted: keyMsg });
    return true;
  }
  return false;
}
async function tryHandleLaptopGuideSubcommand(sock, remoteJid, rawText, keyMsg) {
  const trimmed = (rawText || "").trim();
  const m = trimmed.match(/^\/laptopguide(?:\s+(recommend|compare|buyingguide|fullguide))?(?:\s+([\s\S]*))?$/i);
  if (!m) return false;

  const sub = (m[1] || "").toLowerCase();
  const args = (m[2] || "").trim();

  if (!sub) return false;

  if (sub === "fullguide") {
    await sock.sendMessage(remoteJid, { text: OLD_FULL_LAPTOP_GUIDE_TEXT }, { quoted: keyMsg });
    return true;
  }

  if (sub === "buyingguide") {
    await sock.sendMessage(remoteJid, { text: LAPTOP_BUYING_GUIDE_TEXT }, { quoted: keyMsg });
    return true;
  }

  if (sub === "recommend") {
    if (!args) {
      await sock.sendMessage(remoteJid, {
        text: [
          "🎯 *AI LAPTOP RECOMMENDATION*",
          "",
          "මට මේ විස්තර ටික එවන්න 👇",
          "1. *Budget (LKR):* (උදා: 140,000 LKR හෝ 220,000 LKR)",
          "2. *Study Field / Degree:* (IT/CS, Engineering, Business, Arts, etc.)",
          "3. *Usage:* (Programming, Networking, Cybersecurity, Gaming, Video Editing, General Studies)",
          "",
          "උදා: `/laptopguide recommend 150000 LKR, IT degree, Programming & VMs, Used or Brand-New`"
        ].join("\n")
      }, { quoted: keyMsg });
      return true;
    }

    try {
      const webCtxRec = typeof getSpecsContextWithWebFallback === "function" ? await getSpecsContextWithWebFallback(args) : "";
      const promptRec = [buildLaptopGuidePrompt("recommend", args), webCtxRec].filter(Boolean).join("\n\n");
      const aiReply = await askGroqAssistant(promptRec);
      if (aiReply && String(aiReply).trim()) {
        await sock.sendMessage(remoteJid, { text: formatWhatsAppCompareText(aiReply) }, { quoted: keyMsg });
        return true;
      }
    } catch (err) {
      console.error("[laptopguide recommend error]:", err?.message || err);
    }

    await sock.sendMessage(remoteJid, {
      text: "⚠️ Recommendation generate කරද්දී තාවකාලික ගැටලුවක් ආවා. කරුණාකර /laptopguide buyingguide බලන්න හෝ ටික වෙලාවකින් නැවත උත්සාහ කරන්න."
    }, { quoted: keyMsg });
    return true;
  }

  if (sub === "compare") {
    if (!args) {
      await sock.sendMessage(remoteJid, {
        text: [
          "⚖️ *LAPTOP COMPARISON*",
          "",
          "Compare කරන්න ඕන laptop models 2ක් හෝ වැඩි ගණනක් එවන්න 👇",
          "• බලන්නේ: CPU, GPU, RAM, SSD, Display, Battery, Build quality, Real-world performance, Brand-New vs Used LKR prices, Best value-for-money & University software / VM compatibility.",
          "",
          "උදා: `/laptopguide compare Dell Latitude 5420 vs Lenovo ThinkPad T14 Gen 2 vs MacBook Air M1`"
        ].join("\n")
      }, { quoted: keyMsg });
      return true;
    }

    try {
      const webCtxCmp = typeof getSpecsContextWithWebFallback === "function" ? await getSpecsContextWithWebFallback(args) : "";
      const promptCmp = [buildLaptopGuidePrompt("compare", args), webCtxCmp].filter(Boolean).join("\n\n");
      const aiReply = await askGroqAssistant(promptCmp);
      if (aiReply && String(aiReply).trim()) {
        await sock.sendMessage(remoteJid, { text: formatWhatsAppCompareText(aiReply) }, { quoted: keyMsg });
        return true;
      }
    } catch (err) {
      console.error("[laptopguide compare error]:", err?.message || err);
    }

    await sock.sendMessage(remoteJid, {
      text: "⚠️ Comparison generate කරද්දී තාවකාලික ගැටලුවක් ආවා. කරුණාකර /laptopguide buyingguide බලන්න හෝ ටික වෙලාවකින් නැවත උත්සාහ කරන්න."
    }, { quoted: keyMsg });
    return true;
  }

  return false;
}

async function askGroqAssistant(query) {
    const promptQuery = query || "Hello, can you help me with student loan details?";
    const isSinhala = /[\u0D80-\u0DFF]/.test(promptQuery);
    const systemPrompt = isSinhala
        ? "Answer strictly in natural, clear, and conversational Sinhala for Sri Lankan IFSLS student loan queries."
        : "Answer strictly in clear and professional English for Sri Lankan IFSLS student loan queries.";

    const messages = [
        { role: "system", content: systemPrompt },
        { role: "user", content: promptQuery }
    ];

    if (groqApiKey && groqApiKey.trim()) {
        try {
            const completion = await groq.chat.completions.create({
                model: "llama-3.3-70b-versatile",
                messages
            });
            const text = completion?.choices?.[0]?.message?.content?.trim();
            if (text) return text;
        } catch (err) {
            console.warn("Groq failed, trying OpenRouter:", err?.status || err?.message || err);
        }
    }

    try {
        const reply = await askOpenRouterAI(messages);
        if (reply) return reply;
    } catch (err) {
        console.warn("OpenRouter fallback error:", err?.message || err);
    }

    if (typeof askPollinationsAI === "function") {
        try {
            const reply = await askPollinationsAI(messages);
            if (reply) return reply;
        } catch (err) {
            console.error("Pollinations fallback error:", err?.message || err);
        }
    }

    return "⚠️ AI service එක දැනට busy/unavailable. පසුව උත්සාහ කරන්න.";
}

async function startBot() {
    const path = require("path");
    loadGuides();
    const { state, saveCreds } = await useMultiFileAuthState(path.join(__dirname, "auth_info"));

    const sock = makeWASocket({
        logger: pino({ level: "silent" }),
        auth: state
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (connection === "open") {
            global.__welcomeSock = sock;
            try { require("./newYearWish").startNewYearWish(sock); } catch (_) {}
            if (!global.__ifslsWelcomeQueue) {
                global.__ifslsWelcomeQueue = new Map();
                try {
                    const __d = JSON.parse(require("fs").readFileSync("welcome_queue.json", "utf8"));
                    for (const [__g, __u] of Object.entries(__d)) global.__ifslsWelcomeQueue.set(__g, new Map(Object.entries(__u)));
                } catch (_) {}
            }
            global.__saveWelcomeQueue = () => { try { const __o = {}; for (const [__g, __m] of global.__ifslsWelcomeQueue.entries()) __o[__g] = Object.fromEntries(__m); require("fs").writeFileSync("welcome_queue.json", JSON.stringify(__o)); } catch (_) {} };
            if (!global.__ifslsWelcomeTimer) {
                global.__ifslsWelcomeTimer = setInterval(async () => {
                    const __now = Date.now();
                    for (const [__gid, __users] of global.__ifslsWelcomeQueue.entries()) {
                        if (!__users.size) continue;
                        const __oldest = Math.min(...[...__users.values()].map(__u => __u.queuedAt || 0));
                        if (__now - __oldest < 10 * 60 * 1000) continue;
                        const __ready = [...__users.values()].map(__u => { __u.groupId = __u.groupId || __gid; return __u; });
                        __users.clear();
                        console.log("👋 [WELCOME BATCH FLUSH] Group:", __gid, "| Count:", __ready.length);
                        global.__saveWelcomeQueue(); await sendWelcomeInboxToUsers(sock, __ready, null);
                    }
                }, 60 * 1000);
                console.log("⏰ [WELCOME TIMER STARTED]");
            }
        }

        if (qr) {
            console.log("📱 Scan this QR code with WhatsApp:");
            qrcode.generate(qr, { small: true });
        }

        
const WELCOME_JOIN_DELAY_MS = getRandomWelcomeJoinDelayMs();
const WELCOME_REST_GAP_MS = getRandomWelcomeRestGapMs();
const WELCOME_CHECK_INTERVAL_MS = 30 * 1000;
const pendingWelcomeByGroup = global.pendingWelcomeByGroup;
let welcomeBatchTimerStarted = false;

function getParticipantJid(p) {
    if (!p) return "";
    if (typeof p === "string") return p;
    return p.jid || p.id || p.lid || "";
}

function getUserDigits(jid) {
    return String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function isUserBlacklisted(jid) {
    if (!jid || typeof blacklistedUsers !== "object") return false;
    const now = Date.now();
    const digits = getUserDigits(jid);
    for (const [k, exp] of Object.entries(blacklistedUsers)) {
        if (!exp || now > exp) continue;
        if (k === jid || (digits && getUserDigits(k) === digits)) return true;
    }
    return false;
}

async function flushWelcomeBatches(sock) {
    return global.flushWelcomeBatches(sock);
}

function startWelcomeBatchScheduler(sock) {
    if (welcomeBatchTimerStarted) return;
    welcomeBatchTimerStarted = true;
    global.startWelcomeBatchScheduler(sock);
}

function __recordActiveGroupId(groupId) {
    try {
        const gid = String(groupId || "").trim();
        if (!gid.endsWith("@g.us")) return;
        const filePath = "/home/ubuntu/whatsapp-baileys-bot/active_groups.json";
        let existing = [];
        if (fs.existsSync(filePath)) {
            try {
                const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
                if (Array.isArray(parsed.groups)) existing = parsed.groups;
            } catch (_) {}
        }
        const merged = Array.from(new Set([...existing, gid])).filter((x) => String(x).endsWith("@g.us"));
        fs.writeFileSync(filePath, JSON.stringify({ updatedAt: Date.now(), groups: merged }, null, 2), "utf8");
    } catch (_) {}
}

function __saveActiveGroupsCache(sock) {
    try {
        if (!sock || typeof sock.groupFetchAllParticipating !== "function") return;
        sock.groupFetchAllParticipating().then((groups) => {
            if (!groups || typeof groups !== "object") return;
            const ids = Object.keys(groups).filter((id) => String(id).endsWith("@g.us"));
            if (ids.length > 0) {
                fs.writeFileSync(
                    "/home/ubuntu/whatsapp-baileys-bot/active_groups.json",
                    JSON.stringify({ updatedAt: Date.now(), groups: ids }, null, 2),
                    "utf8"
                );
            }
        }).catch(() => {});
    } catch (_) {}
}
                if (connection === "open") {
            if (typeof __saveActiveGroupsCache === "function") __saveActiveGroupsCache(sock);
            console.log("✅ Connected to WhatsApp via Baileys! Guides loaded:", {
                en: englishGuide.length > 0,
                si: sinhalaGuide.length > 0
            });
        }

        if (connection === "close") {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            console.log("❌ Connection closed. Status:", statusCode, "Reconnect:", shouldReconnect);
            if (shouldReconnect) {
                startBot();
            }
        }
    });

    sock.ev.on("group-participants.update", async (event) => {
        try {
            const groupId = event?.id;
            if (!groupId || !TARGET_GROUP_IDS.includes(groupId)) return;
            if (event.action !== "add") return;
            // Banned කෙනෙක් join වුණ ගමන් auto remove (24h ඉවර වෙනකන්)
            try {
                const __now = Date.now();
                const __banTokens = new Set();
                for (const [k, exp] of Object.entries(blacklistedUsers || {})) {
                    if (!exp || exp <= __now) continue;
                    const ks = String(k);
                    __banTokens.add(ks);
                    const kd = ks.split("@")[0].split(":")[0].replace(/\D/g, "");
                    if (kd) __banTokens.add((ks.endsWith("@lid") ? "lid:" : "pn:") + kd);
                }
                if (__banTokens.size) {
                    const __extraDigits = new Set((Array.isArray(EXTRA_ADMINS) ? EXTRA_ADMINS : []).map((x) => String(x || "").replace(/\D/g, "")));
                    const __removedPts = new Set();
                    for (const pt of event.participants || []) {
                        const ids = [typeof pt === "string" ? pt : null, pt?.id, pt?.jid, pt?.lid, pt?.phoneNumber].filter(Boolean).map(String);
                        for (const id of [...ids]) {
                            if (id.endsWith("@lid") && sock?.signalRepository?.lidMapping?.getPNForLID) {
                                try {
                                    const pn = await sock.signalRepository.lidMapping.getPNForLID(id);
                                    if (pn) ids.push(String(pn));
                                } catch (_) {}
                            }
                        }
                        const tokens = new Set();
                        for (const id of ids) {
                            tokens.add(id);
                            const d = id.split("@")[0].split(":")[0].replace(/\D/g, "");
                            if (d) tokens.add((id.endsWith("@lid") ? "lid:" : "pn:") + d);
                        }
                        const isExtra = [...tokens].some((t) => t.startsWith("pn:") && __extraDigits.has(t.slice(3)));
                        if (isExtra) continue;
                        if ([...tokens].some((t) => __banTokens.has(t))) {
                            const removeId = ids.find((x) => x.includes("@")) || ids[0];
                            try {
                                await sock.groupParticipantsUpdate(groupId, [removeId], "remove");
                                console.log("[BAN_JOIN_BLOCK] removed", removeId, "from", groupId);
                            } catch (e) {
                                console.error("[BAN_JOIN_BLOCK] failed", removeId, e.message);
                            }
                            __removedPts.add(pt);
                        }
                    }
                    if (__removedPts.size) {
                        event.participants = (event.participants || []).filter((pt) => !__removedPts.has(pt));
                    }
                }
            } catch (e) {
                console.error("[BAN_JOIN_BLOCK] error", e.message);
            }
                const kickedNon94 = await handleNonSriLankanOnGroupAdd(sock, groupId, event.participants || []);
                if (Array.isArray(event.participants)) {
                    event.participants = event.participants.filter((pt) => {
                        const id = typeof pt === "string" ? pt : (pt?.id || pt?.jid);
                        return !kickedNon94.has(id);
                    });
                }

            const extraAdminDigitsSet = new Set(
                (Array.isArray(EXTRA_ADMINS) ? EXTRA_ADMINS : []).map((x) => String(x || "").replace(/\D/g, ""))
            );
            const botRawId = sock?.user?.id || "";
            const botRawLid = sock?.user?.lid || "";
            const botDigits = String(botRawId).split("@")[0].split(":")[0].replace(/\D/g, "");
            const botLidDigits = String(botRawLid).split("@")[0].split(":")[0].replace(/\D/g, "");

            const otherGroupMembers = { jids: new Set(), digits: new Set(), lids: new Set() };
            const __I11 = ["120363427144307038@g.us", "120363428845309010@g.us"];
            const __I12 = ["120363432175899527@g.us", "120363432480567113@g.us"];
            const __checkGroups = __I11.includes(groupId) ? __I11.filter((g) => g !== groupId)
                : __I12.includes(groupId) ? __I12.filter((g) => g !== groupId)
                : groupId === "120363414040150306@g.us" ? __I12
                : [];
            for (const otherGid of __checkGroups) {
                try {
                    const meta = await sock.groupMetadata(otherGid);
                    for (const p of meta?.participants || []) {
                        const candidates = [p?.id, p?.jid, p?.lid].filter(Boolean);
                        for (const c of candidates) {
                            const s = String(c);
                            otherGroupMembers.jids.add(s);
                            const d = s.split("@")[0].split(":")[0].replace(/\D/g, "");
                            if (d) {
                                if (s.endsWith("@lid")) otherGroupMembers.lids.add(d);
                                else otherGroupMembers.digits.add(d);
                            }
                        }
                    }
                } catch (_) {}
            }

            const knownAdmins = { jids: new Set(), digits: new Set(), lids: new Set() };
            try {
                const candidateGroups = Array.isArray(TARGET_GROUP_IDS) ? TARGET_GROUP_IDS : [];
                for (const gId of candidateGroups) {
                    if (!gId || gId === groupId) continue;
                    try {
                        const meta = await sock.groupMetadata(gId);
                        for (const p of meta?.participants || []) {
                            if (p?.admin === "admin" || p?.admin === "superadmin") {
                                const candidates = [p?.id, p?.jid, p?.lid].filter(Boolean);
                                for (const c of candidates) {
                                    const s = String(c);
                                    knownAdmins.jids.add(s);
                                    const d = s.split("@")[0].split(":")[0].replace(/\D/g, "");
                                    if (d) {
                                        if (s.endsWith("@lid")) knownAdmins.lids.add(d);
                                        else knownAdmins.digits.add(d);
                                    }
                                }
                            }
                        }
                    } catch (_) {}
                }
            } catch (_) {}
            let currentGroupAdmins = { jids: new Set(), digits: new Set(), lids: new Set() };
            try {
                const curMeta = await sock.groupMetadata(groupId);
                for (const p of curMeta?.participants || []) {
                    if (p?.admin === "admin" || p?.admin === "superadmin") {
                        const candidates = [p?.id, p?.jid, p?.lid].filter(Boolean);
                        for (const c of candidates) {
                            const s = String(c);
                            currentGroupAdmins.jids.add(s);
                            const d = s.split("@")[0].split(":")[0].replace(/\D/g, "");
                            if (d) {
                                if (s.endsWith("@lid")) currentGroupAdmins.lids.add(d);
                                else currentGroupAdmins.digits.add(d);
                            }
                        }
                    }
                }
            } catch (_) {}

            const kickedDuplicate = new Set();
            for (const pt of event.participants || []) {
                const rawJid = typeof pt === "string" ? pt : (pt?.jid || pt?.id || pt?.lid || "");
                const rawLid = typeof pt === "object" && pt?.lid ? String(pt.lid) : "";
                if (!rawJid && !rawLid) continue;

                const primaryJid = rawJid || rawLid;
                const d1 = String(rawJid).split("@")[0].split(":")[0].replace(/\D/g, "");
                const d2 = String(rawLid).split("@")[0].split(":")[0].replace(/\D/g, "");
                const isLidPrimary = String(primaryJid).endsWith("@lid");

                const isBot =
                    (botDigits && (d1 === botDigits || d2 === botDigits)) ||
                    (botLidDigits && (d1 === botLidDigits || d2 === botLidDigits));
                if (isBot) continue;

                const isAdminUser =
                    (d1 && extraAdminDigitsSet.has(d1)) ||
                    (d2 && extraAdminDigitsSet.has(d2)) ||
                    currentGroupAdmins.jids.has(rawJid) ||
                    (rawLid && currentGroupAdmins.jids.has(rawLid)) ||
                    (d1 && (currentGroupAdmins.digits.has(d1) || currentGroupAdmins.lids.has(d1))) ||
                    (d2 && (currentGroupAdmins.digits.has(d2) || currentGroupAdmins.lids.has(d2))) ||
                    (rawJid && knownAdmins.jids.has(rawJid)) ||
                    (rawLid && knownAdmins.jids.has(rawLid)) ||
                    (d1 && (knownAdmins.digits.has(d1) || knownAdmins.lids.has(d1))) ||
                    (d2 && (knownAdmins.digits.has(d2) || knownAdmins.lids.has(d2)));
                if (isAdminUser) continue;

                const __adminDigits = new Set(["94762068122","94761200261","94710875268","94786215746","94785325617","94751132588","94773751413","94760630712","94711972394","94711046155"]);
                const __pnDigits = String((pt && pt.phoneNumber) || "").replace(/\D/g, "");
                const __authorDigits = String(event.authorPn || event.author || "").split("@")[0].split(":")[0].replace(/\D/g, "");
                const __addedByAdmin = __adminDigits.has(__authorDigits) || extraAdminDigitsSet.has(__authorDigits) || currentGroupAdmins.digits.has(__authorDigits) || currentGroupAdmins.lids.has(__authorDigits) || knownAdmins.digits.has(__authorDigits) || knownAdmins.lids.has(__authorDigits);
                const __isListedAdmin = __adminDigits.has(d1) || __adminDigits.has(d2) || __adminDigits.has(__pnDigits);
                const alreadyInOtherGroup = __checkGroups.length > 0 && !__addedByAdmin && !__isListedAdmin && (
                    (rawJid && otherGroupMembers.jids.has(rawJid)) ||
                    (rawLid && otherGroupMembers.jids.has(rawLid)) ||
                    (d1 && (otherGroupMembers.digits.has(d1) || otherGroupMembers.lids.has(d1))) ||
                    (d2 && (otherGroupMembers.digits.has(d2) || otherGroupMembers.lids.has(d2))));

                if (alreadyInOtherGroup) {
                    const mentionTarget = rawJid || rawLid;
                    const mentionNum = d1 || d2 || String(mentionTarget).split("@")[0];
                    try {
                        await sock.sendMessage(groupId, {
                            text: `@${String(mentionTarget || "").split("@")[0].split(":")[0]}, අනේ sorry ළමයෝ 🥺❤️ ඔයා දැනටමත් අපේ වෙන group එකක ඉන්න නිසා මේ group එකෙත් ඉන්න බැහැ. අපි හැම group එකකම share කරන්නෙ එකම දේවල් අනේ😁`,
                            mentions: mentionTarget ? [mentionTarget] : []
                        });
                    } catch (_) {}
                    try {
                        await sock.groupParticipantsUpdate(groupId, [mentionTarget], "remove");
                    } catch (_) {}
                    kickedDuplicate.add(primaryJid);
                    if (rawJid) kickedDuplicate.add(rawJid);
                    if (rawLid) kickedDuplicate.add(rawLid);
                }
            }

            if (Array.isArray(event.participants) && kickedDuplicate.size > 0) {
                event.participants = event.participants.filter((pt) => {
                    const id = typeof pt === "string" ? pt : (pt?.jid || pt?.id || pt?.lid || "");
                    const lid = typeof pt === "object" && pt?.lid ? String(pt.lid) : "";
                    return !kickedDuplicate.has(id) && (!lid || !kickedDuplicate.has(lid));
                });
            }

            const WELCOME_MS = 30 * 60 * 1000;
            if (!global.__ifslsWelcomeQueue) {
                global.__ifslsWelcomeQueue = new Map();
                try {
                    const __fs = require("fs");
                    const __data = JSON.parse(__fs.readFileSync("welcome_queue.json", "utf8"));
                    for (const [__gid, __users] of Object.entries(__data)) {
                        global.__ifslsWelcomeQueue.set(__gid, new Map(Object.entries(__users)));
                    }
                    console.log("♻️ [WELCOME QUEUE RESTORED]", [...global.__ifslsWelcomeQueue.values()].reduce((a,m)=>a+m.size,0), "pending");
                } catch (_) {}
            }
            global.__saveWelcomeQueue = () => {
                try {
                    const __fs = require("fs");
                    const __obj = {};
                    for (const [__gid, __m] of global.__ifslsWelcomeQueue.entries()) __obj[__gid] = Object.fromEntries(__m);
                    __fs.writeFileSync("welcome_queue.json", JSON.stringify(__obj));
                } catch (_) {}
            };
            const qMap = global.__ifslsWelcomeQueue;

            const extractJid = (part) => {
                if (!part) return "";
                if (typeof part === "string") return part;
                return part.jid || part.id || part.lid || "";
            };

            const extractDigits = (jid) =>
                String(jid || "").split("@")[0].split(":")[0].replace(/\D/g, "");

            const checkBlacklisted = (jid) => {
                try {
                    if (!jid || typeof blacklistedUsers !== "object" || !blacklistedUsers) return false;
                    const now = Date.now();
                    const d = extractDigits(jid);
                    for (const [k, exp] of Object.entries(blacklistedUsers)) {
                        if (!exp || now > exp) continue;
                        if (k === jid || (d && extractDigits(k) === d)) return true;
                    }
                } catch (_) {}
                return false;
            };

            if (!global.__ifslsWelcomeTimer) {
                global.__ifslsWelcomeTimer = setInterval(async () => {
                    const THIRTY_MIN_MS = 30 * 60 * 1000;
                    const now = Date.now();
                    for (const [gid, usersMap] of qMap.entries()) {
                        const readyList = [];
                        for (const [key, u] of usersMap.entries()) {
                            const queuedAt = typeof u.queuedAt === "number" ? u.queuedAt : (now - THIRTY_MIN_MS);
                            if (now - queuedAt >= THIRTY_MIN_MS) {
                                u.groupId = u.groupId || gid; readyList.push(u);
                                usersMap.delete(key); if (global.__saveWelcomeQueue) global.__saveWelcomeQueue();
                            }
                        }
                        if (readyList.length === 0) continue;
                        await sendWelcomeInboxToUsers(sock, readyList, checkBlacklisted);
                    }
                }, 60 * 1000);
            }

            if (!qMap.has(groupId)) {
                qMap.set(groupId, new Map());
            }
            const groupQueue = qMap.get(groupId);

            const participants = Array.isArray(event.participants) ? event.participants : [];

            const isValidPhoneDigits = (d) => {
                const s = String(d || "").replace(/\D/g, "");
                return s.length >= 9 && s.length <= 15 && !s.startsWith("1474333");
            };
            const normalizePhoneDigits = (raw) => {
                let d = String(raw || "").split("@")[0].split(":")[0].replace(/\D/g, "");
                if (d.startsWith("0") && d.length === 10) d = "94" + d.slice(1);
                return d;
            };
            let metaParticipants = [];
            try {
                const gMeta = await sock.groupMetadata(groupId);
                if (gMeta && Array.isArray(gMeta.participants)) {
                    metaParticipants = gMeta.participants;
                }
            } catch (_) {}
            const resolveRealPhoneDigits = async (part) => {
                if (part && typeof part === "object") {
                    if (part.phoneNumber) {
                        const pd = normalizePhoneDigits(part.phoneNumber);
                        if (isValidPhoneDigits(pd)) return pd;
                    }
                    if (part.jid && String(part.jid).endsWith("@lid")) {
                        const pd = normalizePhoneDigits(part.jid);
                        if (isValidPhoneDigits(pd)) return pd;
                    }
                }
                const rawId = extractJid(part);
                if (rawId && String(rawId).endsWith("@lid")) {
                    const pd = normalizePhoneDigits(rawId);
                    if (isValidPhoneDigits(pd)) return pd;
                }
                const lidCandidate = (part && typeof part === "object" && (part.lid || part.id)) || rawId;
                if (lidCandidate) {
                    try {
                        if (sock.signalRepository && sock.signalRepository.lidMapping && typeof sock.signalRepository.lidMapping.getPNForLID === "function") {
                            const pn = await sock.signalRepository.lidMapping.getPNForLID(lidCandidate);
                            const pd = normalizePhoneDigits(pn);
                            if (isValidPhoneDigits(pd)) return pd;
                        }
                    } catch (_) {}
                    const lidStr = String(lidCandidate);
                    const lidNum = extractDigits(lidStr);
                    const match = metaParticipants.find((mp) => {
                        if (!mp || typeof mp !== "object") return false;
                        return (
                            mp.id === lidStr ||
                            mp.lid === lidStr ||
                            (lidNum && (extractDigits(mp.id) === lidNum || extractDigits(mp.lid) === lidNum))
                        );
                    });
                    if (match) {
                        const cand = match.phoneNumber || match.jid || match.id;
                        if (cand && !String(cand).endsWith("@lid")) {
                            const pd = normalizePhoneDigits(cand);
                            if (isValidPhoneDigits(pd)) return pd;
                        }
                    }
                }
                return "";
            };

            let queuedCount = 0;

            for (const p of participants) {
                const jid = extractJid(p);
                if (!jid) continue;
                if (checkBlacklisted(jid)) continue;
                const digits = extractDigits(jid);
                const key = digits || jid;
                let __alreadyQueued = false;
                for (const __m of qMap.values()) { if (__m.has(key)) __alreadyQueued = true; }
                if (!groupQueue.has(key) && !__alreadyQueued) {
                    groupQueue.set(key, { jid, digits, groupId, addedAt: Date.now() , queuedAt: Date.now() });
            console.log("📥 [JOIN_QUEUE] group=" + groupId + " size=" + groupQueue.size + " at=" + new Date().toISOString());
                    queuedCount++; if (global.__saveWelcomeQueue) global.__saveWelcomeQueue();
                }
            }

            if (queuedCount > 0) {
                console.log("🕒 [WELCOME QUEUED] Group:", groupId, "| Added:", queuedCount, "| Pending:", groupQueue.size, "| Wait: 10m");
                console.log("🕒 [WELCOME QUEUED] Group:", groupId, "| Added:", queuedCount, "| Pending:", groupQueue.size);
            }
        } catch (err) {
            console.error("❌ [GROUP JOIN ERROR]:", err && err.message ? err.message : err);
        }
    });

    sock.ev.on("contacts.upsert", (contacts) => {
        try {
            for (const c of Array.isArray(contacts) ? contacts : []) {
                const n = c?.notify || c?.name || c?.verifiedName;
                if (n) __recordKnownName([c?.id, c?.jid, c?.lid], n);
            }
        } catch (_) {}
    });
    sock.ev.on("contacts.update", (updates) => {
        try {
            for (const c of Array.isArray(updates) ? updates : []) {
                const n = c?.notify || c?.name || c?.verifiedName;
                if (n) __recordKnownName([c?.id, c?.jid, c?.lid], n);
            }
        } catch (_) {}
    });
    sock.ev.on("chats.upsert", (chats) => {
        try {
            for (const ch of Array.isArray(chats) ? chats : []) {
                const n = ch?.name || ch?.subject;
                if (n && !String(ch?.id || "").endsWith("@g.us")) __recordKnownName([ch?.id, ch?.lid], n);
            }
        } catch (_) {}
    });
    sock.ev.on("messaging-history.set", ({ contacts, messages }) => {
        try {
            for (const c of Array.isArray(contacts) ? contacts : []) {
                const n = c?.notify || c?.name || c?.verifiedName;
                if (n) __recordKnownName([c?.id, c?.jid, c?.lid], n);
            }
            for (const m of Array.isArray(messages) ? messages : []) {
                if (m?.pushName) {
                    __recordKnownName([m?.key?.participant, m?.key?.participantPn, m?.participant, m?.key?.remoteJid], m.pushName);
                }
            }
        } catch (_) {}
    });

    sock.ev.on("messages.upsert", async ({ messages, type }) => {
        for (const __dbg of (messages || [])) {
            const __jid = __dbg?.key?.remoteJid || "";
            if (__jid.endsWith("@g.us")) {
                const __k = __dbg?.message ? Object.keys(__dbg.message).join(",") : "NO_MSG";
                console.log(`🔍 [UPSERT] type=${type} jid=${__jid} fromMe=${Boolean(__dbg?.key?.fromMe)} keys=${__k}`);
            }
        }
        if (type !== "notify") return;

        for (const msg of messages) {
                const __m = msg;
                const chatId = __m?.key?.remoteJid;
                if (!chatId || chatId === "status@broadcast" || __m?.key?.fromMe) continue;
                if (!chatId.endsWith("@g.us")) { try { if (await handleDmFaq(sock, msg)) continue; } catch (_) {} }
// === TOPMOST_VS_BLOCK_START ===
if (chatId.endsWith("@g.us")) {
    try {
        // bypassed: was returning out of messages.upsert and silencing all group commands
        const __vsMsgObj = msg && msg.message;
        const __vsKeys = __vsMsgObj ? Object.keys(__vsMsgObj) : [];
        const __vsOnlyMci = __vsKeys.length > 0 && __vsKeys.every((k) => k === "messageContextInfo");
        const __vsDetected = __vsOnlyMci || (typeof isVoiceStickerMessage === "function" && isVoiceStickerMessage(msg));
        if (__vsDetected) {
            const __vsSenderCheck = (msg && msg.key && (msg.key.participant || msg.participant || msg.key.remoteJidAlt)) || "";
            const __vsAltCheck = (msg && msg.key && (msg.key.participantAlt || msg.key.remoteJidAlt)) || "";
            if ((msg && msg.key && msg.key.fromMe) || (typeof isGroupAdminOrBot === "function" && await isGroupAdminOrBot(sock, chatId, __vsSenderCheck, __vsAltCheck))) {
                continue;
            }
            const __vsId = (msg && msg.key && msg.key.id) || "";
            const __vsSender = (msg && msg.key && (msg.key.participant || msg.participant || msg.key.remoteJidAlt)) || "";
            global.__vsSeenIds = global.__vsSeenIds || new Map();
            const __vsNow = Date.now();
            for (const [k, ts] of global.__vsSeenIds.entries()) {
                if (__vsNow - ts > 60000) global.__vsSeenIds.delete(k);
            }
            if (!__vsId || !global.__vsSeenIds.has(__vsId)) {
                if (__vsId) global.__vsSeenIds.set(__vsId, __vsNow);
                console.log("🚫 [VS_HIT] chatId=" + chatId + " sender=" + __vsSender + " id=" + __vsId + " keys=" + __vsKeys.join(","));
                try {
                    if (msg && msg.key) {
                        await sock.sendMessage(chatId, { delete: msg.key });
                        console.log("🗑️ [VS_DEL_OK] id=" + __vsId);
                    }
                } catch (e) {
                    console.error("❌ [VS_DEL_FAIL]", e && e.message ? e.message : e);
                }

                global.__vsStrikes = global.__vsStrikes || new Map();
                let __canonSender = String(__vsSender || __vsAltCheck || __vsId || "");
                if (__canonSender.endsWith("@lid") && sock?.signalRepository?.lidMapping?.getPNForLID) {
                    try {
                        const __pn = await sock.signalRepository.lidMapping.getPNForLID(__canonSender);
                        if (__pn) __canonSender = String(__pn);
                    } catch (_) {}
                }
                const __canonDigits = __canonSender.split("@")[0].split(":")[0].replace(/\D/g, "");
                const __sKey = String(chatId) + "_" + (__canonDigits || __canonSender || __vsId);
                const __prevS = global.__vsStrikes.get(__sKey) || 0;

                if (__prevS === 0) {
                    global.__vsStrikes.set(__sKey, 1);
                    try {
                        const __vsNum = String(__vsSender || "").split("@")[0].split(":")[0] || "member";
await sock.sendMessage(chatId, { text: `@${__vsNum}, voice stickers දාලා group එකේ අයට disturb කරන්න එපා ළමයි sorry, ආයෙත් send කරොත් ඔයා පැය 24 කට auto remove වෙයි හරිද 🥹❤️ හොඳ ළමයා වගේ ඉන්න 🌚❤️`, mentions: __vsSender ? [__vsSender] : [] }, { quoted: msg });
                        console.log("⚠️ [VS_WARN_OK] to=" + __vsSender);
                    } catch (e) {
                        console.error("❌ [VS_WARN_FAIL]", e && e.message ? e.message : e);
                    }
                } else {
                    global.__vsStrikes.delete(__sKey);
                    try {
                        if (typeof banAndMaybeRemove === "function") {
                            await banAndMaybeRemove(sock, chatId, __vsSender, "Repeated Voice Stickers after warning (24h ban)");
                        } else if (__vsSender && typeof sock.groupParticipantsUpdate === "function") {
                            await sock.groupParticipantsUpdate(chatId, [__vsSender], "remove");
                        }
                        console.log("⛔ [VS_24H_BAN_OK] to=" + __vsSender);
                    } catch (e) {
                        console.error("❌ [VS_24H_BAN_FAIL]", e && e.message ? e.message : e);
                    }
                }
            }
            continue;
        }
    } catch (e) {
        console.error("❌ [VS_ERR]", e && e.message ? e.message : e);
    }
}
// === TOPMOST_VS_BLOCK_END ===
// === STD_STICKER_BLOCK_START ===
if (chatId.endsWith("@g.us")) {
    try {
        if (!(await __isBotGroupAdmin(sock, chatId))) return;
        const __rawStM = msg && msg.message;
        const __stM = (__rawStM && (__rawStM.ephemeralMessage?.message || __rawStM.viewOnceMessage?.message || __rawStM.viewOnceMessageV2?.message)) || __rawStM;
        const __isVoiceSt = typeof isVoiceStickerMessage === "function" && isVoiceStickerMessage(msg);
        const __isStdSticker = Boolean(__stM && __stM.stickerMessage && !__isVoiceSt);
        if (__isStdSticker) {
            const __stId = (msg && msg.key && msg.key.id) || "";
            const __stSender = (msg && msg.key && (msg.key.participant || msg.participant || msg.key.remoteJidAlt)) || "";
            const __stAlt = (msg && msg.key && (msg.key.participantAlt || msg.key.remoteJidAlt)) || "";
            if ((msg && msg.key && msg.key.fromMe) || (typeof isGroupAdminOrBot === "function" && await isGroupAdminOrBot(sock, chatId, __stSender, __stAlt))) {
                continue;
            }
            global.__stSeenIds = global.__stSeenIds || new Map();
            const __stNow = Date.now();
            for (const [k, ts] of global.__stSeenIds.entries()) {
                if (__stNow - ts > 60000) global.__stSeenIds.delete(k);
            }
            if (!__stId || !global.__stSeenIds.has(__stId)) {
                if (__stId) global.__stSeenIds.set(__stId, __stNow);
                console.log("🚫 [ST_HIT] chatId=" + chatId + " sender=" + __stSender + " id=" + __stId);
                try {
                    if (msg && msg.key) {
                        await sock.sendMessage(chatId, { delete: msg.key });
                        console.log("🗑️ [ST_DEL_OK] id=" + __stId);
                    }
                } catch (e) {
                    console.error("❌ [ST_DEL_FAIL]", e && e.message ? e.message : e);
                }

                global.__stStrikes = global.__stStrikes || new Map();
                const __stKey = String(chatId) + "_" + String(__stSender || __stId);
                const __prevSt = global.__stStrikes.get(__stKey) || 0;

                if (__prevSt === 0) {
                    global.__stStrikes.set(__stKey, 1);
                    try {
                        const __stNum = String(__stSender || "").split("@")[0].split(":")[0] || "member";
                        await sock.sendMessage(chatId, { text: `@${__stNum}, stickers GIFs දාලා group එකේ අයට disturb කරන්න එපා ළමයි sorry, ආයෙත් send කරොත් ඔයා පැය 24 කට auto remove වෙයි හරිද 🥹❤️ හොඳ ළමයා වගේ ඉන්න 🌚❤️`, mentions: __stSender ? [__stSender] : [] }, { quoted: msg });
                        console.log("⚠️ [ST_WARN_OK] to=" + __stSender);
                    } catch (e) {
                        console.error("❌ [ST_WARN_FAIL]", e && e.message ? e.message : e);
                    }
                } else {
                    global.__stStrikes.delete(__stKey);
                    try {
                        if (typeof banAndMaybeRemove === "function") {
                            await banAndMaybeRemove(sock, chatId, __stSender, "Repeated Stickers after warning (24h ban)");
                        } else if (__stSender && typeof sock.groupParticipantsUpdate === "function") {
                            await sock.groupParticipantsUpdate(chatId, [__stSender], "remove");
                        }
                        console.log("⛔ [ST_24H_BAN_OK] to=" + __stSender);
                    } catch (e) {
                        console.error("❌ [ST_24H_BAN_FAIL]", e && e.message ? e.message : e);
                    }
                }
            }
            continue;
        }
    } catch (e) {
        console.error("❌ [ST_ERR]", e && e.message ? e.message : e);
    }
}

async function isGroupAdminOrBot(sock, groupId, senderJid, senderLid) {
  if (!groupId || !groupId.endsWith("@g.us")) return false;
  const norm = (v) => String(v || "").split("@")[0].split(":")[0].replace(/\D/g, "");
  const candidates = new Set([norm(senderJid), norm(senderLid)].filter(Boolean));
  try {
    const botId = sock?.user?.id || "";
    const botLid = sock?.user?.lid || "";
    if (norm(botId) && candidates.has(norm(botId))) return true;
    if (norm(botLid) && candidates.has(norm(botLid))) return true;
  } catch (_) {}

  try {
    const meta = await Promise.race([
      sock.groupMetadata(groupId),
      new Promise((_, rej) => setTimeout(() => rej(new Error("META_TIMEOUT")), 3000))
    ]);
    const parts = meta?.participants || [];
    for (const part of parts) {
      const role = part?.admin;
      if (role !== "admin" && role !== "superadmin") continue;
      const pNums = [
        norm(part?.id),
        norm(part?.jid),
        norm(part?.lid),
        norm(part?.phoneNumber)
      ].filter(Boolean);
      if (pNums.some((n) => candidates.has(n))) return true;
    }
  } catch (_) {}
  return false;
}

// === STD_STICKER_BLOCK_END ===
                if (!chatId.endsWith("@g.us")) {
                    const __now = Date.now();
                    if (pmRepliedUsers.has(chatId) && (__now - pmRepliedUsers.get(chatId) < PM_COOLDOWN_MS)) continue;
                    const __recent = (pmCooldownTimestamps.get(chatId) || []).filter((ts) => __now - ts < 60 * 1000);
                    __recent.push(__now);
                    pmCooldownTimestamps.set(chatId, __recent);
                    if (__recent.length > 5) continue;
                    const __delay = Math.floor(Math.random() * (6000 - 3000 + 1)) + 3000;
                    try { await sock.sendPresenceUpdate("composing", chatId); } catch (_) {}
                    await new Promise((r) => setTimeout(r, __delay));
                    try { await sock.sendPresenceUpdate("paused", chatId); } catch (_) {}
                    await sock.sendMessage(chatId, { text: "ආයුබෝවන්! IFSLS Group BOT එකට සාදරයෙන් පිළිගන්නවා ඔයාව 👋💙\n\nඅයියෝ, ඔයා අහපු එකට මට හරියටම උත්තරයක් හොයාගන්න බැරි වුණා 🥹\n\nශිෂ්‍ය ණය (IFSLS) ගැන ප්‍රශ්නයක් නම් මෙතනම අහන්න පුළුවන් හොඳේ. Sinhala, Singlish, English ඕන විදිහකට type කරන්න 😊\n\nඋදාහරණයක් විදිහට:\n- loan eka kiyda bn\n- apply karanne kohomada\n- interview eka kawadda\n- bridging karanna oneda\n- appeal karoth mokada wenne\n\nඑහෙමත් නැත්නම් අපේ *IFSLS Main Group* එක ඇතුළට ගිහින් */menu* කියලා type කරලා විස්තර ගන්න පුළුවන්, නැත්නම් group admin කෙනෙක්ට කතා කරන්නත් පුළුවන් 😊\n\n📞 *Admins & Contacts:*\n\n🛠️ *BOT Programmer*\n- 076 206 8122 - Yasho (Horizon Campus)\n\n🎓 *SLIIT Campus Admins*\n\n- Chathuranga — 076 120 0261\n- Yasiru — 071 087 5268\n- Vidushi — 078 621 5746\n- Manuja — 078 532 5617\n- Rusindu — 075 113 2588\n\n🎓 *Horizon Campus Admins*\n\n- Yasho — 076 206 8122\n- Lahiru — 077 375 1413\n\n🎓 *CINEC Campus Admin*\n\n- Isuru — 076 063 0712\n\n🎓 *SLTC Admin*\n\n- Suwani      | 071 197 2394" }, { quoted: __m });
                    pmRepliedUsers.set(chatId, __now);
                    console.log("📩 [PM AUTO-REPLY SENT] To:", chatId);
                    continue;
                }
            try {
                if (!msg.message || msg.key.fromMe) continue;

                const chatId = msg.key.remoteJid;
                if (typeof __recordActiveGroupId === "function") __recordActiveGroupId(chatId);
                if (!chatId) continue;
                if (!chatId.endsWith("@g.us")) {
                    const now = Date.now();
                    if (pmRepliedUsers.has(chatId) && (now - pmRepliedUsers.get(chatId) < PM_COOLDOWN_MS)) {
                        continue;
                    }
                    const recentPms = (pmCooldownTimestamps.get(chatId) || []).filter((ts) => now - ts < 60 * 1000);
                    recentPms.push(now);
                    pmCooldownTimestamps.set(chatId, recentPms);
                    if (recentPms.length > 3) {
                        console.log(`⚠️ [PM RATE LIMIT] Throttling rapid PMs from ${chatId}`);
                        continue;
                    }
                    const typingDelay = Math.floor(Math.random() * (8000 - 4000 + 1)) + 4000;
                    try { await sock.sendPresenceUpdate("composing", chatId); } catch (_) {}
                    await new Promise((resolve) => setTimeout(resolve, typingDelay));
                    try { await sock.sendPresenceUpdate("paused", chatId); } catch (_) {}
                    await sock.sendMessage(chatId, { text: "ආයුබෝවන්! IFSLS Group BOT එකට සාදරයෙන් පිළිගන්නවා ඔයාව 👋💙\n\nඅයියෝ, ඔයා අහපු එකට මට හරියටම උත්තරයක් හොයාගන්න බැරි වුණා 🥹\n\nශිෂ්‍ය ණය (IFSLS) ගැන ප්‍රශ්නයක් නම් මෙතනම අහන්න පුළුවන් හොඳේ. Sinhala, Singlish, English ඕන විදිහකට type කරන්න 😊\n\nඋදාහරණයක් විදිහට:\n- loan eka kiyda bn\n- apply karanne kohomada\n- interview eka kawadda\n- bridging karanna oneda\n- appeal karoth mokada wenne\n\nඑහෙමත් නැත්නම් අපේ *IFSLS Main Group* එක ඇතුළට ගිහින් */menu* කියලා type කරලා විස්තර ගන්න පුළුවන්, නැත්නම් group admin කෙනෙක්ට කතා කරන්නත් පුළුවන් 😊\n\n📞 *Admins & Contacts:*\n\n🛠️ *BOT Programmer*\n- 076 206 8122 - Yasho (Horizon Campus)\n\n🎓 *SLIIT Campus Admins*\n\n- Chathuranga — 076 120 0261\n- Yasiru — 071 087 5268\n- Vidushi — 078 621 5746\n- Manuja — 078 532 5617\n- Rusindu — 075 113 2588\n\n🎓 *Horizon Campus Admins*\n\n- Yasho — 076 206 8122\n- Lahiru — 077 375 1413\n\n🎓 *CINEC Campus Admin*\n\n- Isuru — 076 063 0712\n\n🎓 *SLTC Admin*\n\n- Suwani      | 071 197 2394" }, { quoted: msg });
                    pmRepliedUsers.set(chatId, now);
                    console.log(`📩 [SAFE PM AUTO-REPLY] Sent once (24h cooldown) to ${chatId}`);
                    continue;
                }
                                const __rawTextEarly = String(extractMessageText(msg) || "").trim();

async function __handleListGroupsCommand(sock, chatId) {
    try {
        const allGroups = await sock.groupFetchAllParticipating();
        const entries = Object.values(allGroups || {}).filter((g) => g && String(g.id || "").endsWith("@g.us"));
        entries.sort((a, b) => String(a.subject || "").localeCompare(String(b.subject || "")));

        if (entries.length === 0) {
            await sock.sendMessage(chatId, { text: "ℹ️ Bot දැනට කිසිම group එකකට join වී නැත." });
            return;
        }

        const chunkSize = 20;
        for (let i = 0; i < entries.length; i += chunkSize) {
            const slice = entries.slice(i, i + chunkSize);
            let msg = i === 0
                ? `📋 *GROUPS & LIST IDs (${entries.length})*\n\n`
                : `📋 *GROUPS & LIST IDs (Cont. ${i + 1}-${i + slice.length})*\n\n`;

            slice.forEach((g, idx) => {
                const num = i + idx + 1;
                const subj = g.subject || "Unnamed Group";
                msg += `${num}. *${subj}*\nList ID: \`${g.id}\`\n\n`;
            });

            await sock.sendMessage(chatId, { text: msg.trim() });
            if (i + chunkSize < entries.length) {
                await new Promise((r) => setTimeout(r, 700));
            }
        }
    } catch (err) {
        await sock.sendMessage(chatId, { text: `❌ Groups list ගැනීමට නොහැකි විය: ${err?.message || err}` });
    }
}

if (String(__rawTextEarly || "").trim().toLowerCase().split(/\s+/)[0] === "/listgroups") {
                const __lgCands = [
                    msg?.key?.participant,
                    msg?.key?.participantPn,
                    msg?.key?.senderPn,
                    msg?.participant,
                    msg?.key?.remoteJid
                ].filter(Boolean).map(String);
                const __lgDigits = new Set(
                    __lgCands.map((v) => v.split("@")[0].split(":")[0].replace(/\D/g, "")).filter(Boolean)
                );
                if (!__lgDigits.has("94762068122") && String(chatId || "").endsWith("@g.us")) {
                    try {
                        const __gMeta = await sock.groupMetadata(chatId);
                        for (const __p of (__gMeta?.participants || [])) {
                            const __pTokens = [__p?.id, __p?.jid, __p?.phoneNumber, __p?.lid].filter(Boolean).map(String);
                            const __pDigs = __pTokens.map((x) => x.split("@")[0].split(":")[0].replace(/\D/g, ""));
                            if (__lgCands.some((c) => __pTokens.includes(c) || __pDigs.includes(c.split("@")[0].split(":")[0].replace(/\D/g, "")))) {
                                __pDigs.forEach((d) => { if (d) __lgDigits.add(d); });
                            }
                        }
                    } catch (_) {}
                }
                const __lgAllowed = Boolean(msg?.key?.fromMe) || __lgDigits.has("94762068122");
                console.log("[LISTGROUPS_HIT]", { chatId, fromMe: Boolean(msg?.key?.fromMe), key: msg?.key, digits: [...__lgDigits], allowed: __lgAllowed });
                if (__lgAllowed) {
                    await __handleListGroupsCommand(sock, chatId);
                }
                continue;
            }
            if (__rawTextEarly.toLowerCase().split(/\s+/)[0] === "/dupcheck" && String(chatId || "").endsWith("@g.us")) {
                    const replyText = async (body) => {
                    console.log("[REPLY_TRY]", { chatId, len: String(body || "").length, ws: sock?.ws?.readyState });
                    try {
                        await sock.sendMessage(chatId, { text: body }, { quoted: msg });
                        console.log("[REPLY_DONE]", { chatId });
                    } catch (e) {
                        console.error("[REPLY_FAIL]", { chatId, err: e?.message || String(e) });
                    }
                };
                const __unused_replyText = async (body) => {
                        await sock.sendMessage(chatId, { text: body }, { quoted: msg });
                    };
                    const candidates = [
                        msg.key?.participant,
                        msg.key?.participantPn,
                        msg?.participant,
                        msg.key?.remoteJid
                    ].filter(Boolean);
                    const candidateDigits = new Set(
                        candidates.map((j) => String(j).split("@")[0].split(":")[0].replace(/\D/g, "")).filter(Boolean)
                    );
                    let isAllowedAdmin = Boolean(msg.key?.fromMe);
                    if (!isAllowedAdmin && Array.isArray(EXTRA_ADMINS)) {
                        for (const d of candidateDigits) {
                            if (EXTRA_ADMINS.includes(d)) {
                                isAllowedAdmin = true;
                                break;
                            }
                        }
                    }
                    if (!isAllowedAdmin) {
                        try {
                            const gMeta = await sock.groupMetadata(chatId);
                            for (const p of gMeta?.participants || []) {
                                if (p?.admin === "admin" || p?.admin === "superadmin") {
                                    for (const pid of [p?.jid, p?.id, p?.lid].filter(Boolean)) {
                                        const pd = String(pid).split("@")[0].split(":")[0].replace(/\D/g, "");
                                        if (candidates.includes(pid) || (pd && candidateDigits.has(pd))) {
                                            isAllowedAdmin = true;
                                            break;
                                        }
                                    }
                                }
                                if (isAllowedAdmin) break;
                            }
                        } catch (_) {}
                    }
                    if (!isAllowedAdmin) {
                        await replyText("⚠️ *Admin Only Command* — `/dupcheck` can only be used by group admins.");
                        continue;
                    }

                    const __I11 = ["120363427144307038@g.us", "120363428845309010@g.us"];
                    const __I12 = ["120363432175899527@g.us", "120363432480567113@g.us"];
                    if (!__I11.includes(chatId) && !__I12.includes(chatId)) {
                        await replyText("⚠️ `/dupcheck` වැඩ කරන්නේ Intake 11 / Intake 12 main group වල විතරයි.");
                        continue;
                    }
                    const scanGroupIds = __I11.includes(chatId) ? __I11 : __I12;

                    const fetchGroupSnapshot = async (gid) => {
                        const meta = await sock.groupMetadata(gid);
                        const subject = meta?.subject || gid;
                        const participants = Array.isArray(meta?.participants) ? meta.participants : [];

                        const uniquePeople = new Map();
                        const adminKeys = new Set();

                        for (const p of participants) {
                            const rawIds = [p?.jid, p?.phoneNumber, p?.id, p?.lid].filter(Boolean).map(String);
                            let phoneDigits = "";
                            let lidDigits = "";
                            for (const r of rawIds) {
                                const d = r.split("@")[0].split(":")[0].replace(/\D/g, "");
                                if (!d) continue;
                                if (r.endsWith("@lid")) {
                                    if (!lidDigits) lidDigits = d;
                                } else {
                                    if (!phoneDigits) phoneDigits = d;
                                }
                            }

                            const personKey = phoneDigits
                                ? `num:${phoneDigits}`
                                : (lidDigits ? `lid:${lidDigits}` : rawIds[0]);
                            if (!personKey) continue;

                            const isAdm =
                                p?.admin === "admin" ||
                                p?.admin === "superadmin" ||
                                (phoneDigits && Array.isArray(EXTRA_ADMINS) && EXTRA_ADMINS.includes(phoneDigits)) ||
                                (lidDigits && Array.isArray(EXTRA_ADMINS) && EXTRA_ADMINS.includes(lidDigits));

                            if (isAdm) {
                                adminKeys.add(personKey);
                            }

                            const metaName =
                                (p?.notify && String(p.notify).trim()) ||
                                (p?.name && String(p.name).trim()) ||
                                (p?.verifiedName && String(p.verifiedName).trim()) ||
                                "";
                            if (metaName) __recordKnownName(rawIds, metaName);
                            const waUsername = __lookupKnownName(phoneDigits, lidDigits, metaName);

                            if (!uniquePeople.has(personKey)) {
                                uniquePeople.set(personKey, {
                                    personKey,
                                    phoneDigits,
                                    lidDigits,
                                    waUsername,
                                    isAdm
                                });
                            } else {
                                const existing = uniquePeople.get(personKey);
                                if (!existing.phoneDigits && phoneDigits) existing.phoneDigits = phoneDigits;
                                if (!existing.lidDigits && lidDigits) existing.lidDigits = lidDigits;
                                if (
                                    (existing.waUsername === "Unknown User" || !existing.waUsername) &&
                                    waUsername &&
                                    waUsername !== "Unknown User"
                                ) {
                                    existing.waUsername = waUsername;
                                }
                                if (isAdm) existing.isAdm = true;
                            }
                        }

                        const totalMembers = uniquePeople.size;
                        const adminMembers = [...uniquePeople.values()].filter((x) => x.isAdm || adminKeys.has(x.personKey)).length;
                        const nonAdminMap = new Map();
                        for (const [k, v] of uniquePeople.entries()) {
                            if (!v.isAdm && !adminKeys.has(k)) {
                                nonAdminMap.set(k, v);
                            }
                        }

                        return {
                            gid,
                            subject,
                            totalMembers,
                            adminMembers,
                            nonAdminMap
                        };
                    };

                    const snapshots = [];
                    for (const gid of scanGroupIds) {
                        try {
                            const snap = await fetchGroupSnapshot(gid, true);
                            if (snap) snapshots.push(snap);
                        } catch (e) {
                            snapshots.push({
                                gid,
                                subject: gid,
                                totalMembers: 0,
                                adminMembers: 0,
                                nonAdminMap: new Map(),
                                error: e?.message || String(e)
                            });
                        }
                    }

                    const g1 = snapshots[0] || { subject: "Group 01", totalMembers: 0, adminMembers: 0, nonAdminMap: new Map() };
                    const g2 = snapshots[1] || { subject: "Group 02", totalMembers: 0, adminMembers: 0, nonAdminMap: new Map() };

                    const duplicateList = [];
                    for (const [pkey, p1] of g1.nonAdminMap.entries()) {
                        if (g2.nonAdminMap.has(pkey)) {
                            const p2 = g2.nonAdminMap.get(pkey);
                            const rawPhone = p1.phoneDigits || p2.phoneDigits || "";
                            const phoneDisplay = rawPhone ? `+${rawPhone}` : "Unknown Number";
                            const nameDisplay =
                                (p1.waUsername && p1.waUsername.trim()) ||
                                (p2.waUsername && p2.waUsername.trim()) ||
                                "";

                            const mentionJid =
                                (p1.phoneDigits ? `${p1.phoneDigits}@s.whatsapp.net` : null) ||
                                (p2.phoneDigits ? `${p2.phoneDigits}@s.whatsapp.net` : null) ||
                                (p1.lidDigits ? `${p1.lidDigits}@lid` : null) ||
                                (p2.lidDigits ? `${p2.lidDigits}@lid` : null);
                            const mentionTag =
                                (p1.phoneDigits ? `@${p1.phoneDigits}` : null) ||
                                (p2.phoneDigits ? `@${p2.phoneDigits}` : null) ||
                                (p1.lidDigits ? `@${p1.lidDigits}` : null) ||
                                (p2.lidDigits ? `@${p2.lidDigits}` : null);

                            duplicateList.push({
                                phoneDisplay,
                                nameDisplay,
                                mentionJid,
                                mentionTag
                            });
                        }
                    }

                    const summaryMsg =
                        `📊 *IFSLS GROUPS REAL-TIME SUMMARY*\n\n` +
                        `📌 *${g1.subject}*\n` +
                        `Total members :- *${g1.totalMembers}*${g1.error ? ` ⚠️ (${g1.error})` : ""}\n` +
                        `admin members :- *${g1.adminMembers}*\n\n` +
                        `📌 *${g2.subject}*\n` +
                        `Total members :- *${g2.totalMembers}*${g2.error ? ` ⚠️ (${g2.error})` : ""}\n` +
                        `admin members :- *${g2.adminMembers}*\n\n` +
                        `🔁 *Duplicate Members (In Both Groups):* *${duplicateList.length}*`;

                    await replyText(summaryMsg);

                    if (duplicateList.length === 0) {
                        await sock.sendMessage(chatId, {
                            text: `✅ No duplicate non-admin members found between *${g1.subject}* and *${g2.subject}*.`
                        });
                    } else {
                        let currentChatParticipantSet = new Set();
                        let currentChatParticipantList = [];
                        try {
                            const curMeta = await sock.groupMetadata(chatId);
                            for (const cp of curMeta?.participants || []) {
                                for (const cid of [cp?.jid, cp?.phoneNumber, cp?.id, cp?.lid].filter(Boolean)) {
                                    const s = String(cid);
                                    currentChatParticipantSet.add(s);
                                    currentChatParticipantList.push(s);
                                    const d = s.split("@")[0].split(":")[0].replace(/\D/g, "");
                                    if (d) currentChatParticipantSet.add(d);
                                }
                            }
                        } catch (_) {}

                        const resolveMentionTarget = (m) => {
                            if (!m?.mentionJid) return null;
                            if (currentChatParticipantSet.has(m.mentionJid)) return m.mentionJid;
                            const d = String(m.mentionJid).split("@")[0].split(":")[0].replace(/\D/g, "");
                            if (d && currentChatParticipantSet.has(d)) {
                                const found = currentChatParticipantList.find((x) => x.startsWith(d + "@"));
                                if (found) return found;
                            }
                            return m.mentionJid;
                        };

                        const chunkSize = 25;
                        for (let i = 0; i < duplicateList.length; i += chunkSize) {
                            const slice = duplicateList.slice(i, i + chunkSize);
                            const mentionsInChunk = [];
                            let partText = i === 0
                                ? `📋 *DUPLICATE MEMBERS LIST (${duplicateList.length})*\n_Note: You have in all IFSLS group you are duplicate member._\n\n`
                                : `📋 *DUPLICATE MEMBERS LIST (Cont. ${i + 1}-${i + slice.length})*\n_Note: You have in all IFSLS group you are duplicate member._\n\n`;

                            slice.forEach((m, idx) => {
                                const num = i + idx + 1;
                                const namePart = m.nameDisplay ? ` | *${m.nameDisplay}*` : "";
                                const targetJid = resolveMentionTarget(m);
                                const tagText = m.mentionTag || m.phoneDisplay;
                                if (targetJid && !mentionsInChunk.includes(targetJid)) {
                                    mentionsInChunk.push(targetJid);
                                }
                                partText += `${num}. ${tagText} (*${m.phoneDisplay}*)${namePart}\n`;
                            });

                            await sock.sendMessage(chatId, {
                                text: partText.trim(),
                                mentions: mentionsInChunk
                            });
                            if (i + chunkSize < duplicateList.length) {
                                await new Promise((r) => setTimeout(r, 900));
                            }
                        }
                    }
                    continue;
                }
                const __runtimeGroups = (() => {
    try {
        const fp = "/home/ubuntu/whatsapp-baileys-bot/active_groups.json";
        if (fs.existsSync(fp)) {
            const j = JSON.parse(fs.readFileSync(fp, "utf8"));
            if (Array.isArray(j.groups)) return j.groups;
        }
    } catch (_) {}
    return [];
})();
if (!TARGET_GROUP_IDS.includes(chatId) && !__runtimeGroups.includes(chatId)) continue;

                const text = extractMessageText(msg).trim();
                if (String(chatId || "").endsWith("@g.us")) console.log("[TRACE_GRP]", { chatId, fromMe: msg?.key?.fromMe, text, keys: Object.keys(msg?.message || {}) });
                const replyText = async (body) => {
                    await sock.sendMessage(chatId, { text: body }, { quoted: msg });
                };
const moderated = await moderateGroupMessage(sock, msg, chatId, text, replyText);
                if (String(chatId || "").endsWith("@g.us")) console.log("[MOD_CHECK]", { text, moderated });
                if (moderated && typeof moderated === "object" && moderated.action && moderated.action !== "none") continue;
                if (!text) continue;

                const textLower = text.toLowerCase();
                const firstWord = textLower.split(/\s+/)[0] || "";
                const cleanCmd = firstWord.split("@")[0];
                if (chatId === "120363414040150306@g.us" && cleanCmd !== "/cutoff" && cleanCmd !== "/zcheck" && cleanCmd !== "/ap") continue;

                const sendSafe = async (body) => {
                    if (!body) return;
                    try {
                        await replyText(body);
                    } catch (err) {
                        console.error("[SEND_ERR]", cleanCmd, err?.message || err);
                        await sock.sendMessage(chatId, { text: body });
                    }
                };

                if (cleanCmd === "/" || cleanCmd === "/menu" || cleanCmd === "/help") {
                    console.log("[CMD_OK]", { chatId, cmd: cleanCmd, src: "MENU_MESSAGE" });
                    await sendSafe(MENU_MESSAGE);
                    continue;
                }

                if (typeof tryHandleCampusesCommand === "function" && await tryHandleCampusesCommand(sock, chatId, msg, text)) {
                    console.log("[CMD_OK]", { chatId, cmd: cleanCmd, src: "campuses" });
                    continue;
                }

                if (typeof tryHandleLaptopGuideSubcommand === "function" && await tryHandleLaptopGuideSubcommand(sock, chatId, text, msg)) {
                    console.log("[CMD_OK]", { chatId, cmd: cleanCmd, src: "laptopGuide" });
                    continue;
                }

                if (typeof ifslsAnswers === "object" && ifslsAnswers && Object.prototype.hasOwnProperty.call(ifslsAnswers, cleanCmd)) {
                    console.log("[CMD_OK]", { chatId, cmd: cleanCmd, src: "ifslsAnswers" });
                    await sendSafe(ifslsAnswers[cleanCmd]);
                    continue;
                }

                if (typeof campusAnswers === "object" && campusAnswers && Object.prototype.hasOwnProperty.call(campusAnswers, cleanCmd)) {
                    console.log("[CMD_OK]", { chatId, cmd: cleanCmd, src: "campusAnswers" });
                    await sendSafe(campusAnswers[cleanCmd]);
                    continue;
                }

                if (typeof campusAnswers === "object" && campusAnswers && Object.prototype.hasOwnProperty.call(campusAnswers, cleanCmd)) {
                    console.log("[CMD_HIT]", { chatId, cmd: cleanCmd, src: "campusAnswers" });
                    await sendSafe(campusAnswers[cleanCmd]);
                    continue;
                }

                                if (ifslsAnswers[firstWord]) {
                    await replyText(ifslsAnswers[firstWord]);
                    continue;
                }

                if (campusAnswers[firstWord]) {
                    await replyText(campusAnswers[firstWord]);
                    continue;
                }

                if (firstWord === "/guidepdf-si") {
                    await replyText("🇱🇰 *IFSLS 2026/27 සිංහල මාර්ගෝපදේශක PDF එක පහත ලින්ක් එකෙන් ඩවුන්ලෝඩ් කරගන්න:*\n\nhttps://drive.google.com/file/d/122Q6dk3Q8mlM0yWTlzLVDqKyIH4KjSFG/view?usp=sharing");
                    continue;
                }

                if (firstWord === "/guidepdf-ta") {
                    await replyText("🌍 *IFSLS 2026/27 தமிழ் வழிகாட்டி PDF ஐ கீழே உள்ள இணைப்பில் பதிவிறக்கம் செய்யவும்:*\n\nhttps://drive.google.com/file/d/1-AMByxSgGDfOwKE3mxTZgxvSSpBbtjOz/view?usp=sharing");
                    continue;
                }

                if (firstWord === "/guidepdf-en") {
                    await replyText("🇬🇧 *Download the IFSLS 2026/27 English Guide PDF from the link below:*\n\nhttps://drive.google.com/file/d/15eUJyKdYOcgeczEtkKXtwDucswSnJAUs/view?usp=sharing");
                    continue;
                }
                if (firstWord === "/search") {
                    const queryRaw = text.replace(/^\s*\/search\b/i, "").trim().toLowerCase();
                    if (!queryRaw) {
                        await replyText("🔎 *Command Search:*\nභාවිතා කරන ආකාරය: `/search birth` හෝ `/search stipend` හෝ `/search sliit`");
                        continue;
                    }
                    const combinedMap = {
                        ...(typeof ifslsAnswers === "object" && ifslsAnswers ? ifslsAnswers : {}),
                        ...(typeof campusAnswers === "object" && campusAnswers ? campusAnswers : {})
                    };
                    const matches = Object.entries(combinedMap)
                        .filter(([cmd, ans]) => {
                            const cLower = String(cmd || "").toLowerCase();
                            const aLower = String(ans || "").toLowerCase();
                            return cLower.includes(queryRaw) || aLower.includes(queryRaw);
                        })
                        .map(([cmd]) => cmd)
                        .slice(0, 8);
                    if (matches.length > 0) {
                        await replyText(`🔎 *"${queryRaw}" සඳහා ගැලපෙන Commands:*\n\n${matches.map((c) => `• ${c}`).join("\n")}`);
                    } else {
                        await replyText(`ඔයා හොයපු *"${queryRaw}"* ගැන command එකක් හමු වුණේ නැහැ ළමයෝ 😊❤️\nසියලුම commands බලන්න: /menu`);
                    }
                    continue;
                }

                if (firstWord === "/deadline") {
                    const deadlineDate = new Date("2026-09-27T23:59:59").getTime();
                    const now = Date.now();
                    const timeLeft = deadlineDate - now;

                    if (timeLeft > 0) {
                        const days = Math.floor(timeLeft / (1000 * 60 * 60 * 24));
                        const hours = Math.floor((timeLeft % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                        const minutes = Math.floor((timeLeft % (1000 * 60 * 60)) / (1000 * 60));
                        const seconds = Math.floor((timeLeft % (1000 * 60)) / 1000);

                        await replyText(
                            `⏳ *IFSLS 11th Intake Application Deadline*\n\n` +
                            `අයදුම්පත් භාරගන්නා අවසන් දිනයට තව:\n` +
                            `*දින ${days}යි, පැය ${hours}යි, විනාඩි ${minutes}යි, තත්පර ${seconds}යි!* 🏃‍♂️💨\n\n` +
                            `ඉක්මන් කරන්න! අවසන් මොහොත වෙනකන් ඉන්න එපා. අදම අයදුම් කරන්න. ✅`
                        );
                    } else {
                        await replyText("🚫 *IFSLS 11th Intake සඳහා අයදුම්පත් භාරගන්නා කාලය දැන් අවසන් වී ඇත!*");
                    }
                    continue;
                }

                if (cleanCmd === "/nytest") {
                    if (chatId !== "120363431402119738@g.us") continue;
                    try { await require("./newYearWish").sendNewYearWishTo(sock, chatId); } catch (e) { console.error("[NEWYEAR TEST] failed", e?.message || e); await replyText("❌ Test failed: " + (e?.message || e)); }
                    continue;
                }

                if (cleanCmd === "/ap") {
                    const __apIds = new Set(["120363432175899527@g.us","120363432480567113@g.us","120363414040150306@g.us","120363431402119738@g.us"]);
                    if (String(chatId).endsWith("@g.us") && !__apIds.has(chatId)) { await replyText("⚠️ *This feature (/ap) is only available for IFSLS Intake 12 and Appeal groups.*"); continue; }
                    if (await require("./appealFeature").handleAppealFeature({ body: text, reply: replyText })) continue;
                }

                if ((await (async () => {
  const __directCmd = String(typeof text === "string" ? text : "").trim().split(/\s+/)[0].toLowerCase();
const __isDirectCutoffOrZcheck = (__directCmd === "/cutoff" || __directCmd === "/zcheck");
  const _ids = new Set(["120363432175899527@g.us", "120363432480567113@g.us", "120363414040150306@g.us"]);
  if (!__isDirectCutoffOrZcheck) return "ALLOW";
  const _msg = "⚠️ *This feature (/cutoff & /zcheck) is only available for upcoming IFSLS Intake 12 groups. Please don't use this command in this group.*";
  if (typeof chatId === "string" && chatId.endsWith("@g.us") && !_ids.has(chatId)) {
    try {
      if (typeof replyText === "function") await replyText(_msg);
      else if (typeof sock !== "undefined" && sock?.sendMessage) await sock.sendMessage(chatId, { text: _msg });
    } catch (_) {}
    return false;
  }
  return true;
})() ? await (typeof handleCutoffFeature === "function" ? handleCutoffFeature : require("./cutoffFeature").handleCutoffFeature)({ body: text, reply: replyText }) : false)) {
                    continue;
                }

                if (firstWord === "/status") {
                    if (typeof buildBotStatusReport === "function") {
                        const report = buildBotStatusReport({
                            targetGroupsCount: TARGET_GROUP_IDS.length,
                            welcomeQueueLength: (() => { try { const q = global.__ifslsWelcomeQueue; if (q && q.size) return Array.from(q.values()).reduce((a, m) => a + m.size, 0); const d = JSON.parse(require("fs").readFileSync("welcome_queue.json", "utf8")); return Object.values(d).reduce((a, u) => a + Object.keys(u).length, 0); } catch (_) { return 0; } })(),
                            blacklistedUsers
                        });
                        await replyText(report);
                    } else {
                        await replyText("⚠️ Status report function not found.");
                    }
                    continue;
                }

                if (firstWord === "/ai") {
                    const query = text.replace(/^\/ai\s*/i, "").trim();
                    const aiReply = await askGroqAssistant(query);
                    await replyText(aiReply);
                    continue;
                }

                if (typeof handleCalculatorCommand === "function") {
                    const calcResult = handleCalculatorCommand(text);
                    if (calcResult) {
                        await replyText(calcResult);
                        continue;
                    }
                }

                if (typeof handleCommonQuestionAutoReply === "function") {
                    const fakeMsg = {
                        reply: async (body) => {
                            await replyText(body);
                        }
                    };
                    await handleCommonQuestionAutoReply(fakeMsg, chatId, textLower);
                }
                function __levenshteinDist(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
        }
    }
    return dp[m][n];
}
function __suggestCommands(rawCmd) {
    const q = String(rawCmd || "").trim().toLowerCase().split(/\s+/)[0];
    if (!q.startsWith("/") || q.length < 2) return [];
    const allCmds = Array.from(new Set([
        ...Object.keys(typeof ifslsAnswers === "object" && ifslsAnswers ? ifslsAnswers : {}),
        ...Object.keys(typeof campusAnswers === "object" && campusAnswers ? campusAnswers : {}),
        "/menu", "/help", "/search", "/guidepdf-si", "/guidepdf-ta", "/guidepdf-en",
        "/deadline", "/status", "/ai", "/listgroups", "/dupcheck"
    ]));
    const qBody = q.slice(1);
    const scored = allCmds.map((cmd) => {
        const cBody = cmd.slice(1);
        const dist = __levenshteinDist(qBody, cBody);
        const maxLen = Math.max(qBody.length, cBody.length, 1);
        const sim = 1 - dist / maxLen;
        let score = sim * 5;
        const prefixOrSub = cBody.startsWith(qBody) || qBody.startsWith(cBody) || cBody.includes(qBody) || (qBody.length >= 4 && qBody.includes(cBody));
        if (cBody.startsWith(qBody) || (qBody.length >= 4 && qBody.startsWith(cBody))) score += 5.5;
        else if (prefixOrSub) score += 3.5;
        const maxAllowedDist = qBody.length <= 3 ? 1 : (qBody.length <= 6 ? 2 : 3);
        const valid = prefixOrSub || (dist <= maxAllowedDist && sim >= 0.45);
        return { cmd, dist, sim, score, valid };
    });
    return scored
        .filter((x) => x.valid && x.score >= 3.2)
        .sort((a, b) => b.score - a.score || a.dist - b.dist || a.cmd.length - b.cmd.length)
        .slice(0, 3)
        .map((x) => x.cmd);
}

                const __twTrimmed = text.replace(/^\s+/, "");
                if (/^\/testwelcome(?:\s+|$)/i.test(__twTrimmed)) {
                    const rawArg = __twTrimmed.replace(/^\/testwelcome\s*/i, "").trim();
                    let digits = rawArg.replace(/\D/g, "");
                    if (digits.length === 10 && digits.startsWith("0")) {
                        digits = "94" + digits.slice(1);
                    }
                    if (!digits || digits.length < 9) {
                        await sock.sendMessage(chatId, { text: "⚠️ Usage: /testwelcome 0762068122" }, { quoted: msg });
                        continue;
                    }
                    const targetSwNet = digits + "@s.whatsapp.net";
                    await sendWelcomeInboxToUsers(sock, [{
                        jid: targetSwNet,
                        phoneNumber: digits,
                        digits: digits,
                        groupId: chatId.endsWith("@g.us") ? chatId : null
                    }], null);
                    await sock.sendMessage(chatId, { text: "✅ Test welcome DM triggered for: " + targetSwNet }, { quoted: msg });
                    continue;
                }

                
                if (isVoiceStickerMessage(msg)) {
                    const __vsAlt2 = (msg && msg.key && (msg.key.participantAlt || msg.key.remoteJidAlt)) || "";
                    if ((msg && msg.key && msg.key.fromMe) || (typeof isGroupAdminOrBot === "function" && await isGroupAdminOrBot(sock, chatId, senderJid, __vsAlt2))) {
                        continue;
                    }
                    console.log("🚫 [VOICE STICKER BLOCKED] chatId=" + chatId + " sender=" + senderJid);
                    try {
                        if (chatId && chatId.endsWith("@g.us") && msg.key) {
                            await sock.sendMessage(chatId, { delete: msg.key });
                        }
                    } catch (_) {}
                    try {
                        global.__ifslsVoiceStickerReplyCd = global.__ifslsVoiceStickerReplyCd || new Map();
                        const lastCd = global.__ifslsVoiceStickerReplyCd.get(chatId) || 0;
                        if (chatId && chatId.endsWith("@g.us") && Date.now() - lastCd > 5000) {
                            global.__ifslsVoiceStickerReplyCd.set(chatId, Date.now());
                            await sock.sendMessage(chatId, { text: "හා හා voice sticker වලින් group එක ඇතුලෙ කෑ ගහන්න නං බැ ළමයි sorry ආ ❤️🥹" }, { quoted: msg });
                        }
                    } catch (_) {}
                    continue;
                }

                
                if (chatId === "120363431402119738@g.us" && !msg.key?.fromMe && msg.message) {
                    const topKeys = Object.keys(msg.message || {});
                    const mci = msg.message?.messageContextInfo;
                    const mciKeys = mci ? Object.keys(mci) : [];
                    const sm = msg.message?.stickerMessage;
                    const smKeys = sm ? Object.keys(sm) : [];
                    if (topKeys.length <= 2 || smKeys.length > 0) {
                        console.log("🧪 [TEST_VS_INSPECT] topKeys=" + topKeys.join(",") + " mciKeys=" + mciKeys.join(",") + " smKeys=" + smKeys.join(","));
                    }
                }

                const trimmedForCmd = text.replace(/^\s+/, "");
                if (trimmedForCmd.startsWith("/") && trimmedForCmd.length > 1) {

                const __cmdToken = trimmedForCmd.trim().split(/\s+/)[0].toLowerCase();
                if (__cmdToken === "/cutoff" || __cmdToken === "/zcheck") {
                    if (typeof chatId === "string" && chatId.endsWith("@g.us") && !new Set(["120363432175899527@g.us", "120363432480567113@g.us"]).has(chatId)) {
                        continue;
                    }
                }

                    const senderJid = msg.key?.participantPn || msg.key?.participant || msg.participant || "";
                    const senderNum = String(senderJid).split("@")[0].split(":")[0].replace(/\D/g, "");
                    const mentionLine = senderNum ? `@${senderNum}\n` : "";
                    const suggestions = __suggestCommands(trimmedForCmd);
                    const suggestionText = suggestions.length > 0
                        ? suggestions.map((c) => `• ${c}`).join("\n") + `\n\n📋 *සියලුම Commands:* /menu`
                        : `📋 *සියලුම Commands බලන්න:* /menu`;
                    await sock.sendMessage(
                        chatId,
                        {
                            text: `${mentionLine}ඔයා type කරපු command එකනම් අපි ලඟ නැ ළමයෝ ඔයා අදහස් කරපු command එක මේකද බලන්න  😊❤️\n\n${suggestionText}`,
                            mentions: senderJid ? [senderJid] : []
                        },
                        { quoted: msg }
                    );
                    continue;
                }
            } catch (err) {
                console.error("❌ Error handling Baileys message:", err);
            }
        }
    });
}

startBot();
