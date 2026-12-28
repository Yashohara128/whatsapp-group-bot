const DEFAULT_SHEET_CSV_URL = process.env.GOOGLE_SHEET_CSV_URL || "https://docs.google.com/spreadsheets/d/1rjCnH2ShBhf4Ze8QmXzu4jmBVCt-t6QT1_AjMxHcV1Y/export?format=csv&gid=69149175";

const CACHE_TTL_MS = 30 * 1000;

let cache = {
  fetchedAt: 0,
  records: [],
  meta: null,
};

function normalizeHeader(h) {
  return String(h || "")
    .replace(/^\uFEFF/, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function parseCsvRfc4180(text) {
  const clean = String(text || "").replace(/^\uFEFF/, "");
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      if (row.some((v) => String(v).trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((v) => String(v).trim() !== "")) rows.push(row);
  }
  return rows;
}

function toNumberOrNull(val) {
  if (val === null || val === undefined) return null;
  const s = String(val).replace(/,/g, "").trim();
  if (!s || /^(n\/a|na|null|none|-|—)$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function normalizeCampusName(raw) {
  const s = String(raw || "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  if (/^SLITT\b/i.test(s)) return s.replace(/^SLITT\b/i, "SLIIT").replace(/\s*-\s*/g, " - ");
  return s.replace(/\s*-\s*/g, " - ");
  return s;
}

function pickByHeaders(headers, row, names) {
  for (const target of names) {
    const idx = headers.findIndex((h) => h === target);
    if (idx >= 0) {
      const v = String(row[idx] || "").trim();
      if (v) return v;
    }
  }
  return "";
}

function pickFirstMatch(headers, row, predicate) {
  for (let i = 0; i < headers.length; i++) {
    if (predicate(headers[i], i)) {
      const v = String(row[i] || "").trim();
      if (v) return v;
    }
  }
  return "";
}

function extractDegrees(headers, row) {
  const degrees = [];
  for (let i = 0; i < headers.length; i++) {
    if (headers[i].includes("degree")) {
      const val = String(row[i] || "").trim();
      if (val && !degrees.includes(val)) degrees.push(val);
    }
  }
  return degrees;
}

function parseFirstChoice(raw) {
  const s = String(raw || "").trim().toLowerCase();
  if (!s) return null;
  if (/^(yes|y|true|1|first|1st)$/i.test(s)) return true;
  if (/^(no|n|false|0|other|2nd|second)$/i.test(s)) return false;
  return null;
}

function rowsToRecords(matrix) {
  if (!Array.isArray(matrix) || matrix.length < 2) return [];
  const headers = matrix[0].map(normalizeHeader);
  const records = [];

  for (let r = 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row || !row.some((v) => String(v || "").trim() !== "")) continue;

    const zRaw =
      pickByHeaders(headers, row, ["z-score value", "z score", "z score old"]) ||
      pickFirstMatch(headers, row, (h) => h.includes("z score") || h.includes("z-score"));
    let zScore = toNumberOrNull(zRaw);
    if (zScore !== null && (zScore < -3 || zScore > 3)) zScore = null;

    const instituteNew = pickByHeaders(headers, row, ["selected institute"]);
    const campusOld = pickByHeaders(headers, row, ["selected campus"]);
    const rawCampus =
      instituteNew ||
      campusOld ||
      pickFirstMatch(headers, row, (h) => h.includes("campus") || h.includes("institute"));
    const campus = normalizeCampusName(rawCampus) || "N/A";

    const degrees = extractDegrees(headers, row);
    const degree = degrees.length > 0 ? degrees.join(" | ") : "N/A";

    const stream =
      pickByHeaders(headers, row, ["a/l stream", "stream"]) ||
      pickFirstMatch(headers, row, (h) => h.includes("stream"));
    const intake = (
      pickByHeaders(headers, row, ["ifsls intake", "ifsls intake old"]) ||
      pickFirstMatch(headers, row, (h) => h.includes("intake"))
    ).replace(/\s+/g, " ");
    const choiceRaw =
      pickByHeaders(headers, row, ["did you come first choice", "did you come first choice old"]) ||
      pickFirstMatch(headers, row, (h) => h.includes("first choice"));

    records.push({
      stream,
      intake,
      campus,
      instituteNew,
      campusOld,
      degrees,
      degree,
      zScore,
      firstChoice: parseFirstChoice(choiceRaw),
    });
  }
  return records;
}

function calcStats(rows) {
  const vals = rows.map((r) => r.zScore).filter((n) => typeof n === "number" && Number.isFinite(n));
  if (!vals.length) return { count: 0, avg: null, min: null, max: null };
  const sum = vals.reduce((a, b) => a + b, 0);
  return {
    count: vals.length,
    avg: sum / vals.length,
    min: Math.min(...vals),
    max: Math.max(...vals),
  };
}

function fmt(n) {
  return typeof n === "number" && Number.isFinite(n) ? n.toFixed(4) : "N/A";
}

async function fetchRecords(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cache.records.length > 0 && now - cache.fetchedAt < CACHE_TTL_MS) {
    return { records: cache.records, meta: cache.meta };
  }

  const url =
    DEFAULT_SHEET_CSV_URL +
    (DEFAULT_SHEET_CSV_URL.includes("?") ? "&" : "?") +
    "_rt=" +
    Date.now();

  try {
    const res = await fetch(url, { redirect: "follow" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const csv = await res.text();
    const matrix = parseCsvRfc4180(csv);
    const records = rowsToRecords(matrix);
    const meta = {
      fetchedAt: new Date().toISOString(),
      rowCount: records.length,
      headerCount: matrix[0] ? matrix[0].length : 0,
      stale: false,
    };
    cache = { fetchedAt: now, records, meta };
    console.log("[cutoffFeature] synced sheet:", meta);
    return { records, meta };
  } catch (err) {
    if (cache.records.length > 0) {
      return { records: cache.records, meta: { ...(cache.meta || {}), stale: true, error: err.message } };
    }
    throw err;
  }
}


function buildZOnlyReply(z, records) {
  const valid = records.filter((r) => typeof r.zScore === "number" && Number.isFinite(r.zScore));
  const stats = calcStats(valid);
  const below = valid.filter((r) => r.zScore <= z).length;
  const pct = valid.length ? ((below / valid.length) * 100).toFixed(1) : "0.0";
  const byCampus = new Map();
  for (const r of valid) {
    if (!byCampus.has(r.campus)) byCampus.set(r.campus, []);
    byCampus.get(r.campus).push(r);
  }
  const lines = [...byCampus.entries()]
    .map(([campus, rows]) => ({ campus, rows, st: calcStats(rows) }))
    .sort((a, b) => b.rows.length - a.rows.length)
    .map(({ campus, rows, st }) => {
      const mark = z >= st.avg ? "✅" : z >= st.min ? "🟡" : "❌";
      return `• ${mark} *${campus}* _(n = ${rows.length})_ Avg: \`${fmt(st.avg)}\` | Min: \`${fmt(st.min)}\``;
    });
  return [
    "📈 *IFSLS Z-Score Peer Check*",
    "━━━━━━━━━━━━━━━━━━━━━━",
    `• *Your Z-Score:* \`${fmt(z)}\``,
    `• *Percentile (vs peers):* \`${pct}%\` (${below}/${valid.length} records below or equal)`,
    `• *All-Island Avg:* \`${fmt(stats.avg)}\` | *Min:* \`${fmt(stats.min)}\` | *Max:* \`${fmt(stats.max)}\``,
    "",
    "🏫 *Campus Comparison:*",
    "✅ above avg | 🟡 above min | ❌ below min",
    ...lines,
    "",
    "⚠️ _Live peer-submitted Google Sheet data. Always verify with official MOHE/IFSLS guidelines._",
  ].join("\n");
}

async function buildCutoffReply(query = "") {
  const qRaw = String(query || "").trim();
  if (!qRaw) {
    return [
      "🎓 *IFSLS Z-Score & Campus Cutoff Analytics*",
      "",
      "• *By Campus:* `/cutoff sliit` or `/cutoff cinec`",
      "• *By Z-Score:* `/cutoff 1.5420` or `/zcheck 1.5420`",
      "• *Campus + Z-Score:* `/cutoff cinec 1.5420`",
      "",
      "⚠️ _Realtime peer-submitted data reference only; not an official cutoff._"
    ].join("\n");
  }
  let q = String(query || "").trim().toLowerCase();
  let studentZ = null;
  const zMatch = q.match(/^(.*?)[\s,]+([+-]?\d+(?:[.,]\d+)?)$/) || q.match(/^([+-]?\d+(?:[.,]\d+)?)$/);
  if (zMatch) {
    const maybeZ = toNumberOrNull(String(zMatch[zMatch.length - 1]).replace(",", "."));
    if (maybeZ !== null && maybeZ >= -3 && maybeZ <= 3) {
      studentZ = maybeZ;
      q = zMatch.length > 2 ? zMatch[1].trim() : "";
    }
  }
  const { records, meta } = await fetchRecords(true);
  if (studentZ !== null && !q) return buildZOnlyReply(studentZ, records);

  const norm = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const filtered = q
    ? records.filter((r) =>
        norm([r.campus, r.instituteNew, r.campusOld, r.degree, r.stream, r.intake].filter(Boolean).join(" ")).includes(norm(q))
      )
    : records;

  if (!filtered.length) {
    const campuses = [...new Set(records.map((r) => r.campus).filter((c) => c && c !== "N/A"))];
    return [
      `❌ *"${query}"* සඳහා live sheet records හමු වුණේ නැහැ.`,
      campuses.length ? `📌 *Sheet Campuses:* ${campuses.slice(0, 12).join(", ")}` : "",
      `🕒 _Synced: ${meta?.fetchedAt || "now"} (rows: ${records.length})_`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  const allStats = calcStats(records);
  const fStats = calcStats(filtered);
  const intakeLabel = filtered.find((r) => r.intake)?.intake || "N/A";
  const campusLabel = q ? q.toUpperCase() : "All Live Records";

  const byDegree = new Map();
  const branchNames = [...new Set(filtered.map((r) => r.campus).filter(Boolean))];
  const multiBranch = branchNames.length > 1;
  for (const r of filtered) {
    const key = multiBranch ? `${r.campus} — ${r.degree || "N/A"}` : (r.degree || "N/A");
    if (!byDegree.has(key)) byDegree.set(key, []);
    byDegree.get(key).push(r);
  }

  const degreeLines = [...byDegree.entries()]
    .sort((a, b) => multiBranch ? (a[0].localeCompare(b[0]) || b[1].length - a[1].length) : b[1].length - a[1].length)
    .map(([deg, rows], idx) => {
      const st = calcStats(rows);
      const streams = [...new Set(rows.map((r) => r.stream).filter(Boolean))];
      const yes = rows.filter((r) => r.firstChoice === true).length;
      const other = rows.length - yes;
      const yesPct = ((yes / rows.length) * 100).toFixed(1);
      const otherPct = ((other / rows.length) * 100).toFixed(1);
      return [
        `*${idx + 1}. ${deg}* _(n = ${rows.length})_`,
        ...(studentZ !== null ? [`   • *Status:* ${studentZ >= st.avg ? "✅ *OK — Strong Match*" : studentZ >= st.min ? "✅ *OK — Eligible*" : studentZ >= st.min - 0.05 ? "🟡 *Borderline*" : "❌ *Below Recorded Min*"}`] : []),
        `   • *Streams:* ${streams.join(", ") || "Not specified"}`,
        `   • *Avg:* \`${fmt(st.avg)}\` | *Min:* \`${fmt(st.min)}\` | *Max:* \`${fmt(st.max)}\``,
        `   • *1st Choice:* ✅ \`${yesPct}%\` (${yes}/${rows.length}) | *Other:* ⚠️ \`${otherPct}%\` (${other}/${rows.length})`,
      ].join("\n");
    });

  const branchLines = multiBranch ? branchNames.sort().map((campus) => {
    const rows = filtered.filter((r) => r.campus === campus);
    const st = calcStats(rows);
    const yes = rows.filter((r) => r.firstChoice === true).length;
    return [
      `*${campus}* _(n = ${rows.length})_`,
      `   • *Avg:* \`${fmt(st.avg)}\` | *Min:* \`${fmt(st.min)}\` | *Max:* \`${fmt(st.max)}\``,
      `   • *1st Choice:* ✅ \`${((yes / rows.length) * 100).toFixed(1)}%\` (${yes}/${rows.length})`,
    ].join("\n");
  }) : [];
  const totalYes = filtered.filter((r) => r.firstChoice === true).length;
  const totalOther = filtered.length - totalYes;
  const yesStats = calcStats(filtered.filter((r) => r.firstChoice === true));
  const otherStats = calcStats(filtered.filter((r) => r.firstChoice !== true));
  const totalYesPct = ((totalYes / filtered.length) * 100).toFixed(1);
  const totalOtherPct = ((totalOther / filtered.length) * 100).toFixed(1);

  const out = [
    "🎓 *IFSLS Z-Score & Campus Cutoff Analytics*",
    "━━━━━━━━━━━━━━━━━━━━━━",
    `🏫 *Campus / Filter:* ${campusLabel}`,
    `📌 *Intake:* ${intakeLabel} | 👥 *Total Records:* ${filtered.length}${studentZ !== null ? ` | 🧮 *Your Z-Score:* \`${fmt(studentZ)}\`` : ""}`,
    "",
    "🏛️ *Campus / Selection Z-Score Summary (All Degrees):*",
    `• *Average Z-Score:* \`${fmt(fStats.avg)}\``,
    `• *Minimum Z-Score:* \`${fmt(fStats.min)}\``,
    `• *Maximum Z-Score:* \`${fmt(fStats.max)}\``,
    `• *All-Island Peer Average:* \`${fmt(allStats.avg)}\` _(n = ${allStats.count})_`,
    ...(multiBranch ? ["", "🏢 *Branch Breakdown:*", "━━━━━━━━━━━━━━━━━━━━━━", branchLines.join("\n\n")] : []),
    "",
    "📚 *Degrees & Peer Z-Score Breakdown:*",
    "━━━━━━━━━━━━━━━━━━━━━━",
    degreeLines.join("\n\n"),
    "",
    "🎯 *First Choice Insights:*",
    `• *1st Choice Selection:* ✅ \`${totalYesPct}%\` (${totalYes}/${filtered.length} came as 1st Choice) | Avg: \`${fmt(yesStats.avg)}\``,
    `• *Alternative Choice:* ⚠️ \`${totalOtherPct}%\` (${totalOther}/${filtered.length} came as 2nd+ Choice) | Avg: \`${fmt(otherStats.avg)}\``,
    "",
    "⚠️ _Live peer-submitted Google Sheet data. Always verify with official MOHE/IFSLS guidelines._",
  ].join("\n");

  return out.length > 12000 ? out.slice(0, 11900) + "\n... (truncated for WhatsApp limit)" : out;
}

async function buildZCheckReply(rawZ) {
  const z = toNumberOrNull(rawZ);
  if (z === null) {
    return "Usage: `/zcheck <z-score>` (e.g. `/zcheck 1.2450`)";
  }
  const { records, meta } = await fetchRecords(true);
  if (!records.length) return "No live sheet records available.";

  return buildZOnlyReply(z, records);
  const below = records.filter((r) => r.zScore <= z).length;
  const pct = ((below / records.length) * 100).toFixed(1);
  const stats = calcStats(records);

  return [
    "📈 *IFSLS Z-Score Peer Check*",
    "━━━━━━━━━━━━━━━━━━━━━━",
    `• *Your Z-Score:* \`${fmt(z)}\``,
    `• *Percentile (vs peers):* \`${pct}%\` (${below}/${records.length})`,
    `• *All-Island Avg:* \`${fmt(stats.avg)}\` (Min \`${fmt(stats.min)}\`, Max \`${fmt(stats.max)}\`)`,
    `🕒 _Live synced: ${meta?.fetchedAt || "now"}_`,
  ].join("\n");
}

module.exports = {
  fetchRecords,
  buildCutoffReply,
  buildZCheckReply,
};

async function handleCutoffFeature(arg1, arg2, arg3, arg4 = {}) {
  // Support index.js call style: handleCutoffFeature({ body, reply })
  if (arg1 && typeof arg1 === "object" && !arg2 && ("body" in arg1 || "text" in arg1)) {
    const body = String(arg1.body ?? arg1.text ?? "").trim();
    const reply = typeof arg1.reply === "function" ? arg1.reply : null;
    if (!body) return false;

    if (/^\/cutoff(?:\s+([\s\S]*))?$/i.test(body)) {
      const m = body.match(/^\/cutoff(?:\s+([\s\S]*))?$/i);
      const query = (m && m[1] ? m[1] : "").trim();
      const out = await buildCutoffReply(query);
      if (reply) await reply(out);
      return true;
    }

    if (/^\/zcheck(?:\s+([\s\S]*))?$/i.test(body)) {
      const m = body.match(/^\/zcheck(?:\s+([\s\S]*))?$/i);
      const rawZ = (m && m[1] ? m[1] : "").trim();
      const out = await buildZCheckReply(rawZ);
      if (reply) await reply(out);
      return true;
    }

    return false;
  }

  // Support (sock, msg, text, ctx) call style
  const sock = arg1;
  const msg = arg2;
  const trimmed = String(arg3 || "").trim();
  const chatId = arg4.chatId || msg?.key?.remoteJid;
  if (!chatId) return false;

  const sendReply = async (out) => {
    if (typeof arg4.sendText === "function") return arg4.sendText(chatId, out, { quoted: msg });
    return sock.sendMessage(chatId, { text: out }, { quoted: msg });
  };

  if (/^\/cutoff(?:\s+([\s\S]*))?$/i.test(trimmed)) {
    const m = trimmed.match(/^\/cutoff(?:\s+([\s\S]*))?$/i);
    const query = (m && m[1] ? m[1] : "").trim();
    await sendReply(await buildCutoffReply(query));
    return true;
  }

  if (/^\/zcheck(?:\s+([\s\S]*))?$/i.test(trimmed)) {
    const m = trimmed.match(/^\/zcheck(?:\s+([\s\S]*))?$/i);
    const rawZ = (m && m[1] ? m[1] : "").trim();
    await sendReply(await buildZCheckReply(rawZ));
    return true;
  }

  return false;
}

module.exports.handleCutoffFeature = handleCutoffFeature;
