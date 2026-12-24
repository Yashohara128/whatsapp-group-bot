const ALLOWED_CUTOFF_INTAKE12_JIDS = new Set([
  "120363432175899527@g.us",
  "120363432480567113@g.us"
]);

const CUTOFF_INTAKE12_ONLY_MSG =
  "⚠️ *This feature (/cutoff & /zcheck) is only available for upcoming IFSLS Intake 12 groups. Please don't use this command in this group.*";

const DEFAULT_SHEET_CSV_URL =
  "https://docs.google.com/spreadsheets/d/1rjCnH2ShBhf4Ze8QmXzu4jmBVCt-t6QT1_AjMxHcV1Y/gviz/tq?tqx=out:csv&sheet=Form%20Responses%201";

let cachedRows = null;
let lastFetchTime = 0;
const CACHE_MS = 10 * 1000;

function parseCsvRows(csvText) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const text = String(csvText || "").replace(/^\uFEFF/, "");

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (quoted) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((v) => v !== "")) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    if (row.some((v) => v !== "")) rows.push(row);
  }

  return rows;
}

function toNumber(val) {
  if (val === undefined || val === null) return null;
  let cleaned = String(val).replace(",", ".").trim();
  if (!cleaned || /^(n\/a|na|null|none|-|—)$/i.test(cleaned)) return null;
  cleaned = cleaned.replace(/[^0-9.+-]/g, "");
  if (!cleaned || cleaned === "." || cleaned === "-" || cleaned === "+") return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function isYesValue(val) {
  if (!val) return false;
  const v = String(val).trim().toLowerCase();
  return v === "yes" || v === "y" || v === "true" || v === "1" || v.startsWith("yes");
}

function findBestFieldValue(headers, row, predicate, { allowYesNo = false } = {}) {
  const matches = [];
  for (let i = 0; i < headers.length; i++) {
    if (!predicate(headers[i], i)) continue;
    const raw = (row[i] || "").trim();
    if (!raw || /^(n\/a|na|null|none|-|—)$/i.test(raw)) continue;
    if (!allowYesNo && /^(yes|no)$/i.test(raw)) continue;
    const isOld = headers[i].includes("old");
    matches.push({ raw, isOld, i });
  }

  const fresh = matches.find((m) => !m.isOld);
  if (fresh) return fresh.raw;
  const old = matches.find((m) => m.isOld);
  return old ? old.raw : "";
}

function calcZStats(zList) {
  const valid = zList.filter((z) => typeof z === "number" && Number.isFinite(z));
  if (valid.length === 0) return null;
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const avg = valid.reduce((acc, v) => acc + v, 0) / valid.length;
  return { count: valid.length, min, max, avg };
}

function formatDiff(diff) {
  const sign = diff >= 0 ? "+" : "";
  return `${sign}${diff.toFixed(4)}`;
}

function evaluateDegreeEligibility(studentZ, dStats) {
  if (studentZ === null || studentZ === undefined) return null;
  if (!dStats) {
    return {
      eligible: false,
      statusLine: "⚪ *Status:* No Z-score records yet for comparison"
    };
  }

  const diffFromMin = studentZ - dStats.min;
  const diffFromAvg = studentZ - dStats.avg;

  if (studentZ >= dStats.avg) {
    return {
      eligible: true,
      statusLine: `✅ *Status:* *OK — Strong Match* (${formatDiff(diffFromAvg)} vs degree avg)`
    };
  }
  if (studentZ >= dStats.min) {
    return {
      eligible: true,
      statusLine: `✅ *Status:* *OK — Eligible* (${formatDiff(diffFromMin)} above recorded min)`
    };
  }
  if (diffFromMin >= -0.05) {
    return {
      eligible: false,
      statusLine: `🟡 *Status:* *Borderline* (${formatDiff(diffFromMin)} below recorded min)`
    };
  }
  return {
    eligible: false,
    statusLine: `❌ *Status:* *Below Recorded Min* (${formatDiff(diffFromMin)} vs min)`
  };
}

function getChoiceSummary(rows) {
  if (!rows || rows.length === 0) {
    return {
      total: 0,
      yesCount: 0,
      noCount: 0,
      yesPct: "0.0",
      noPct: "0.0",
      yesStats: null,
      noStats: null
    };
  }

  const yesRows = rows.filter((r) => r.isFirstChoice);
  const noRows = rows.filter((r) => !r.isFirstChoice);
  const total = rows.length;

  return {
    total,
    yesCount: yesRows.length,
    noCount: noRows.length,
    yesPct: ((yesRows.length / total) * 100).toFixed(1),
    noPct: ((noRows.length / total) * 100).toFixed(1),
    yesStats: calcZStats(yesRows.map((r) => r.zScore)),
    noStats: calcZStats(noRows.map((r) => r.zScore))
  };
}

function buildCampusDegreeBlocks(rows, studentZ) {
  const degreeMap = new Map();

  for (const r of rows) {
    const rawDegree = (r.degree || "").trim();
    const degreeLabel =
      rawDegree && rawDegree.toLowerCase() !== "n/a" ? rawDegree : "Unspecified Degree";
    const degreeKey = degreeLabel.toLowerCase();

    if (!degreeMap.has(degreeKey)) {
      degreeMap.set(degreeKey, {
        degree: degreeLabel,
        records: [],
        zList: [],
        streams: new Set(),
        campuses: new Set()
      });
    }

    const entry = degreeMap.get(degreeKey);
    entry.records.push(r);

    if (typeof r.zScore === "number" && Number.isFinite(r.zScore)) {
      entry.zList.push(r.zScore);
    }
    if (r.stream && r.stream.toLowerCase() !== "n/a") {
      entry.streams.add(r.stream.trim());
    }
    if (r.campus && r.campus.toLowerCase() !== "n/a") {
      entry.campuses.add(r.campus.trim());
    }
  }

  const blocks = [];
  let eligibleCount = 0;
  let index = 1;

  for (const degEntry of degreeMap.values()) {
    const dStats = calcZStats(degEntry.zList);
    const choiceInfo = getChoiceSummary(degEntry.records);
    const streamsList =
      degEntry.streams.size > 0 ? [...degEntry.streams].join(", ") : "Not specified";

    const lines = [`*${index}. ${degEntry.degree}* _(n = ${degEntry.records.length})_`];

    if (degEntry.campuses.size > 1) {
      lines.push(`   • *Campuses:* ${[...degEntry.campuses].join(", ")}`);
    }

    if (studentZ !== null && studentZ !== undefined) {
      const evalRes = evaluateDegreeEligibility(studentZ, dStats);
      if (evalRes.eligible) eligibleCount++;
      lines.push(`   • ${evalRes.statusLine}`);
    }

    lines.push(`   • *Streams:* ${streamsList}`);

    if (dStats) {
      lines.push(
        `   • *Avg:* \`${dStats.avg.toFixed(4)}\` | *Min:* \`${dStats.min.toFixed(4)}\` | *Max:* \`${dStats.max.toFixed(4)}\``
      );
    } else {
      lines.push("   • *Avg:* `N/A` | *Min:* `N/A` | *Max:* `N/A`");
    }

    lines.push(
      `   • *1st Choice:* ✅ \`${choiceInfo.yesPct}%\` (${choiceInfo.yesCount}/${choiceInfo.total}) | *Other:* ⚠️ \`${choiceInfo.noPct}%\` (${choiceInfo.noCount}/${choiceInfo.total})`
    );

    blocks.push(lines.join("\n"));
    index++;
  }

  return {
    blocks,
    totalDegrees: degreeMap.size,
    eligibleCount
  };
}

function extractDegreeAndChoice(headers, row) {
  const firstChoiceFlagIdx = headers.findIndex(
    (h) =>
      h.includes("first choice") ||
      h.includes("1st choice") ||
      h.includes("is this your first") ||
      h.includes("first preference") ||
      h.includes("1st preference")
  );

  const selectedDegree =
    findBestFieldValue(
      headers,
      row,
      (h) => h.includes("degree") || h.includes("course") || h.includes("programme")
    ) || "N/A";

  const flagRaw = firstChoiceFlagIdx >= 0 ? (row[firstChoiceFlagIdx] || "").trim() : "";
  const hasExplicitFlag = firstChoiceFlagIdx >= 0 && flagRaw.length > 0;
  const isFirstChoice = hasExplicitFlag ? isYesValue(flagRaw) : true;

  return {
    degree: selectedDegree,
    isFirstChoice,
    hasExplicitFlag
  };
}

function extractCampusLocation(row, idxCampus, idxLocation) {
  const campusVal = idxCampus >= 0 ? (row[idxCampus] || "").trim() : "";
  const locVal =
    idxLocation >= 0 && idxLocation !== idxCampus ? (row[idxLocation] || "").trim() : "";

  if (campusVal && locVal && !campusVal.toLowerCase().includes(locVal.toLowerCase())) {
    return `${campusVal} - ${locVal}`;
  }
  return campusVal || locVal || "N/A";
}

function csvToRecords(csvText) {
  const matrix = parseCsvRows(csvText);
  if (matrix.length < 2) return [];

  const headers = matrix[0].map((h) => h.toLowerCase().replace(/\s+/g, " ").trim());
  const idxCampus = headers.findIndex(
    (h) => h.includes("campus") || h.includes("institute") || h.includes("university")
  );
  const idxLocation = headers.findIndex(
    (h) => h.includes("location") || h.includes("branch") || h.includes("city")
  );

  const records = [];

  for (let i = 1; i < matrix.length; i++) {
    const row = matrix[i];
    const { degree, isFirstChoice, hasExplicitFlag } = extractDegreeAndChoice(headers, row);
    const stream = findBestFieldValue(headers, row, (h) => h.includes("stream")) || "N/A";
    const year = findBestFieldValue(headers, row, (h) => h.includes("year")) || "N/A";
    const intake = findBestFieldValue(headers, row, (h) => h.includes("intake")) || "N/A";
    const zRaw = findBestFieldValue(
      headers,
      row,
      (h) => h.includes("z-score") || h.includes("z score")
    );
    const zScore = toNumber(zRaw);
    if (zScore === null) continue;

    const campus = extractCampusLocation(row, idxCampus, idxLocation);
    records.push({
      degree,
      isFirstChoice,
      hasExplicitFlag,
      stream,
      year,
      intake,
      zScore,
      campus
    });
  }

  return records;
}

async function getStudentRecords(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedRows && now - lastFetchTime < CACHE_MS) {
    return cachedRows;
  }

  const baseCsvUrl = (process.env.GOOGLE_SHEET_CSV_URL || DEFAULT_SHEET_CSV_URL).trim();
  const separator = baseCsvUrl.includes("?") ? "&" : "?";
  const realtimeUrl = `${baseCsvUrl}${separator}_t=${now}`;

  try {
    const res = await fetch(realtimeUrl, {
      cache: "no-store",
      redirect: "follow",
      headers: {
        "Cache-Control": "no-cache",
        Pragma: "no-cache"
      }
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const csvText = await res.text();
    cachedRows = csvToRecords(csvText);
    lastFetchTime = now;
    return cachedRows;
  } catch (err) {
    console.error("[cutoffFeature] Failed to fetch CSV:", err.message);
    return cachedRows || [];
  }
}

function parseQuery(input) {
  const text = String(input || "").trim();
  if (!text) return { keyword: "", zScore: null };

  const wholeZ = toNumber(text);
  if (wholeZ !== null && /^[+-]?\d+([.,]\d+)?$/.test(text)) {
    return { keyword: "", zScore: wholeZ };
  }

  const parts = text.split(/\s+/);
  const lastToken = parts[parts.length - 1];
  const lastZ = toNumber(lastToken);

  if (parts.length > 1 && lastZ !== null && /^[+-]?\d+([.,]\d+)?$/.test(lastToken)) {
    return {
      keyword: parts.slice(0, -1).join(" ").toLowerCase(),
      zScore: lastZ
    };
  }

  return { keyword: text.toLowerCase(), zScore: null };
}

function resolveCampusTitle(keyword, filtered) {
  const rawCampuses = [
    ...new Set(filtered.map((r) => r.campus).filter((c) => c && c.toLowerCase() !== "n/a"))
  ];
  if (keyword) {
    const upperKw = keyword.toUpperCase();
    const matchedPrefixes = rawCampuses.filter((c) => c.toUpperCase().includes(upperKw));
    if (matchedPrefixes.length > 1) {
      const firstWordMatches = matchedPrefixes.map((c) => c.split(/[\s-]+/)[0]).filter(Boolean);
      const uniqueFirst = [...new Set(firstWordMatches.map((w) => w.toUpperCase()))];
      if (uniqueFirst.length === 1) {
        return uniqueFirst[0];
      }
    }
  }
  return rawCampuses.length > 0
    ? rawCampuses.join(", ")
    : keyword
    ? keyword.toUpperCase()
    : "All Campuses";
}

async function buildCutoffReply(rawArgs) {
  const { keyword, zScore } = parseQuery(rawArgs);

  if (!keyword && zScore === null) {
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

  const records = await getStudentRecords(true);
  if (records.length === 0) {
    return "📭 Sheet එකෙන් දත්ත ලබාගන්න බැරි වුණා හෝ valid Z-Score submissions නැහැ.";
  }

  const allIslandStats = calcZStats(records.map((r) => r.zScore));

  let filtered = records;
  if (keyword) {
    filtered = records.filter((r) =>
      [r.campus, r.degree, r.stream, r.year, r.intake]
        .join(" ")
        .toLowerCase()
        .includes(keyword)
    );
  }

  if (filtered.length === 0) {
    return `❌ *"${String(rawArgs || "").trim()}"* සඳහා records හමු වුණේ නැහැ.\n\n⚠️ _Realtime peer-submitted data reference only; not an official cutoff._`;
  }

  const campusTitle = resolveCampusTitle(keyword, filtered);
  const campusStats = calcZStats(filtered.map((r) => r.zScore));
  const choiceSummary = getChoiceSummary(filtered);
  const { blocks: degreeBlocks, totalDegrees, eligibleCount } = buildCampusDegreeBlocks(
    filtered,
    zScore
  );

  const intakes = [
    ...new Set(filtered.map((r) => r.intake).filter((i) => i && i.toLowerCase() !== "n/a"))
  ];
  const intakeLabel = intakes.length > 0 ? intakes.join(", ") : "N/A";

  const sections = [
    [
      "🎓 *IFSLS Z-Score & Campus Cutoff Analytics*",
      "━━━━━━━━━━━━━━━━━━━━━━",
      `🏫 *Campus / Filter:* ${campusTitle}`,
      zScore !== null
        ? `📌 *Intake:* ${intakeLabel} | 🧮 *Your Z-Score:* \`${zScore.toFixed(4)}\``
        : `📌 *Intake:* ${intakeLabel} | 👥 *Total Records:* ${filtered.length}`
    ].join("\n"),
    [
      `🏛️ *${keyword ? "Campus / Selection" : "Overall"} Z-Score Summary (All Degrees):*`,
      `• *Average Z-Score:* \`${campusStats ? campusStats.avg.toFixed(4) : "N/A"}\``,
      `• *Minimum Z-Score:* \`${campusStats ? campusStats.min.toFixed(4) : "N/A"}\``,
      `• *Maximum Z-Score:* \`${campusStats ? campusStats.max.toFixed(4) : "N/A"}\``,
      `• *All-Island Peer Average:* \`${allIslandStats ? allIslandStats.avg.toFixed(4) : "N/A"}\` _(n = ${allIslandStats ? allIslandStats.count : 0})_`
    ].join("\n"),
    [
      "📚 *Degrees & Peer Z-Score Breakdown:*",
      "━━━━━━━━━━━━━━━━━━━━━━",
      degreeBlocks.length > 0 ? degreeBlocks.join("\n\n") : "   ◦ No degree records found"
    ].join("\n"),
    [
      "🎯 *First Choice Insights:*",
      `• *1st Choice Selection:* ✅ \`${choiceSummary.yesPct}%\` (${choiceSummary.yesCount}/${choiceSummary.total} came as 1st Choice)${choiceSummary.yesStats ? ` | Avg: \`${choiceSummary.yesStats.avg.toFixed(4)}\`` : ""}`,
      `• *Alternative Choice:* ⚠️ \`${choiceSummary.noPct}%\` (${choiceSummary.noCount}/${choiceSummary.total} came as 2nd+ Choice)${choiceSummary.noStats ? ` | Avg: \`${choiceSummary.noStats.avg.toFixed(4)}\`` : ""}`
    ].join("\n")
  ];

  if (zScore !== null && campusStats) {
    const diffCampusAvg = zScore - campusStats.avg;
    const compareText =
      diffCampusAvg >= 0
        ? `✅ *Above Overall Average* (\`${formatDiff(diffCampusAvg)}\` higher than avg)`
        : `⚠️ *Below Overall Average* (\`${formatDiff(diffCampusAvg)}\` vs avg)`;

    const eligibilitySummary =
      eligibleCount > 0
        ? `🥇 *OK — Eligible for ${eligibleCount} out of ${totalDegrees} degree(s) shown*`
        : `❌ *Currently below recorded minimum for all ${totalDegrees} degree(s) shown*`;

    sections.push(
      [
        `🧭 *Your Status (Z-Score: ${zScore.toFixed(4)}):*`,
        `• ${compareText}`,
        `• ${eligibilitySummary}`
      ].join("\n")
    );
  }

  sections.push(
    "⚠️ _Combined Old + New peer-submitted Google Sheet data. Always verify with official MOHE/IFSLS guidelines._"
  );

  const out = sections.join("\n\n");
  return out.length > 3900 ? out.slice(0, 3850) + "\n... (truncated for WhatsApp limit)" : out;
}

async function buildZCheckReply(rawZ) {
  const z = toNumber(rawZ);
  if (z === null) {
    return "Usage: `/zcheck <z-score>` (e.g. `/zcheck 1.2450`)";
  }

  const records = await getStudentRecords(true);
  if (!records.length) {
    return "📭 Sheet එකෙන් දත්ත ලබාගන්න බැරි වුණා හෝ valid Z-Score submissions නැහැ.";
  }

  const below = records.filter((r) => r.zScore <= z).length;
  const pct = ((below / records.length) * 100).toFixed(1);
  const stats = calcZStats(records.map((r) => r.zScore));

  return [
    "📈 *IFSLS Z-Score Peer Check*",
    "━━━━━━━━━━━━━━━━━━━━━━",
    `• *Your Z-Score:* \`${z.toFixed(4)}\``,
    `• *Percentile (vs peers):* \`${pct}%\` (${below}/${records.length})`,
    `• *All-Island Avg:* \`${stats.avg.toFixed(4)}\` (Min \`${stats.min.toFixed(4)}\`, Max \`${stats.max.toFixed(4)}\`)`
  ].join("\n");
}

async function handleCutoffFeature(arg1, arg2, arg3, arg4 = {}) {
  // Support index.js style: handleCutoffFeature({ body, reply, chatId, jid })
  if (arg1 && typeof arg1 === "object" && !arg2 && ("body" in arg1 || "text" in arg1)) {
    const body = String(arg1.body ?? arg1.text ?? "").trim();
    const reply = typeof arg1.reply === "function" ? arg1.reply : null;
    const chatId = String(arg1.chatId || arg1.jid || "");

    if (chatId.endsWith("@g.us") && !ALLOWED_CUTOFF_INTAKE12_JIDS.has(chatId)) {
      if (reply) await reply(CUTOFF_INTAKE12_ONLY_MSG);
      return true;
    }

    if (/^\/cutoff(?:\s+([\s\S]*))?$/i.test(body)) {
      const query = (body.match(/^\/cutoff(?:\s+([\s\S]*))?$/i)?.[1] || "").trim();
      const out = await buildCutoffReply(query);
      if (reply) await reply(out);
      return true;
    }

    if (/^\/zcheck(?:\s+([\s\S]*))?$/i.test(body)) {
      const rawZ = (body.match(/^\/zcheck(?:\s+([\s\S]*))?$/i)?.[1] || "").trim();
      const out = await buildZCheckReply(rawZ);
      if (reply) await reply(out);
      return true;
    }

    return false;
  }

  // Support (sock, msg, text, ctx) style
  const sock = arg1;
  const msg = arg2;
  const trimmed = String(arg3 || "").trim();
  const chatId = String(arg4.chatId || msg?.key?.remoteJid || "");

  const sendReply = async (out) => {
    if (typeof arg4.sendText === "function") {
      return arg4.sendText(chatId, out, { quoted: msg });
    }
    return sock.sendMessage(chatId, { text: out }, { quoted: msg });
  };

  if (chatId.endsWith("@g.us") && !ALLOWED_CUTOFF_INTAKE12_JIDS.has(chatId)) {
    await sendReply(CUTOFF_INTAKE12_ONLY_MSG);
    return true;
  }

  if (/^\/cutoff(?:\s+([\s\S]*))?$/i.test(trimmed)) {
    const query = (trimmed.match(/^\/cutoff(?:\s+([\s\S]*))?$/i)?.[1] || "").trim();
    await sendReply(await buildCutoffReply(query));
    return true;
  }

  if (/^\/zcheck(?:\s+([\s\S]*))?$/i.test(trimmed)) {
    const rawZ = (trimmed.match(/^\/zcheck(?:\s+([\s\S]*))?$/i)?.[1] || "").trim();
    await sendReply(await buildZCheckReply(rawZ));
    return true;
  }

  return false;
}

module.exports = {
  handleCutoffFeature,
  buildCutoffReply,
  buildZCheckReply
};
