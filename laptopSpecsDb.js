const LAPTOP_SPECS_DB = {
  "dell latitude 5410": "Dell Latitude 5410 (Used, ~80k-105k LKR): Intel 10th Gen i5/i7 U-series, Intel UHD, 2x DDR4 SODIMM (upgradeable), NVMe SSD, 14\" FHD, ~1.48kg.",
  "dell latitude 5420": "Dell Latitude 5420 (Used, ~95k-140k LKR): Intel 11th Gen i5/i7 U-series, Iris Xe, 2x DDR4 SODIMM (upgradeable), NVMe SSD, 14\" FHD, ~1.37kg, Thunderbolt 4.",
  "dell latitude 5511": "Dell Latitude 5511 (Used, ~110k-165k LKR): Intel 10th Gen i5/i7 H-series (45W), UHD 630 (rare MX250), 2x DDR4 SODIMM (upgradeable), NVMe SSD, 15.6\" FHD, ~1.89kg.",
  "dell latitude 7410": "Dell Latitude 7410 (Used, ~110k-155k LKR): Intel 10th Gen i5/i7 U-series, Iris Xe/UHD, check RAM layout per SKU, NVMe SSD, 14\" FHD, ~1.33kg.",
  "dell inspiron 15 3520": "Dell Inspiron 15 3520 (Brand-New, ~180k-260k LKR): Intel 12th/13th Gen i3/i5 U-series, 2x DDR4 SODIMM (upgradeable), NVMe SSD, 15.6\" FHD, ~1.65kg.",
  "dell alienware 16 aurora": "Dell Alienware 16 Aurora (Upper Gaming, ~430k-600k LKR): 16\" gaming chassis, RTX 4050/50-series SKUs (verify SKU/TGP), heavy campus carry.",
  "hp elitebook 840 g7": "HP EliteBook 840 G7 (Used, ~85k-125k LKR): Intel 10th Gen i5/i7 U-series, UHD, 2x DDR4 SODIMM (upgradeable), NVMe SSD, 14\" FHD aluminum, ~1.33kg.",
  "hp elitebook 840 g8": "HP EliteBook 840 G8 (Used, ~95k-155k LKR): Intel 11th Gen i5/i7 U-series, Iris Xe, 2x DDR4 SODIMM (upgradeable), NVMe SSD, 14\" FHD aluminum, ~1.32kg.",
  "hp probook 450 g8": "HP ProBook 450 G8 (Used, ~110k-165k LKR): Intel 11th Gen i5/i7 U-series, Iris Xe (Ryzen 5000 is 455 G8), 2x DDR4 SODIMM (upgradeable), NVMe SSD, 15.6\" FHD, ~1.74kg.",
  "hp probook 440 g11": "HP ProBook 440 G11 (Brand-New, ~350k-420k LKR): Intel Core Ultra 5/7, DDR5 (verify slot count), NVMe SSD, 14\" business chassis.",
  "hp 15": "HP Laptop 15 / 15s (Brand-New, ~185k-300k LKR): Intel 12th/13th Gen or Core Ultra/Core 7 SKUs (verify SKU), check RAM slots, 15.6\" FHD, ~1.6-1.7kg.",
  "hp victus 15": "HP Victus 15 (Gaming, ~275k-380k LKR): Ryzen/Intel H-series + RTX 2050/3050/4050 (verify TGP & dual-channel RAM), 15.6\" FHD.",
  "hp victus 16": "HP Victus 16 (Gaming, ~340k-480k LKR): 16.1\" gaming chassis, Intel/AMD H-series + RTX SKUs (verify SKU).",
  "hp omen transcend 14": "HP Omen Transcend 14 (Upper Gaming/Creator, ~550k-600k LKR): Compact 14\" RTX-class SKU (verify exact GPU/RAM).",
  "thinkpad l13": "Lenovo ThinkPad L13 (Used, ~80k-115k LKR): Intel 10th/11th Gen U-series, 13.3\" compact, often soldered RAM (verify SKU), NVMe SSD.",
  "thinkpad t14 gen 2": "Lenovo ThinkPad T14 Gen 2 (Used, ~120k-180k LKR): Intel 11th Gen or Ryzen 5000 PRO, 1x soldered + 1x SODIMM (verify), 14\" FHD, ~1.47kg.",
  "lenovo v15 g4": "Lenovo V15 G4 (Brand-New, ~195k-240k LKR): Intel 13th Gen i5/i7 (verify SKU), 15.6\" FHD IPS.",
  "lenovo v15 g5": "Lenovo V15 G5 (Brand-New, ~220k-360k LKR): Intel 13th/14th Gen/Core H SKUs (verify SKU), 15.6\" FHD.",
  "lenovo thinkbook 16 g6": "Lenovo ThinkBook 16 G6 (Brand-New, ~290k-360k LKR): Ryzen/Intel SKUs, 16\" 16:10 display.",
  "lenovo loq 15": "Lenovo LOQ 15 (Gaming, ~280k-600k LKR): RTX 3050/4050/5050/5060 SKUs (verify SKU), 2x SODIMM, 2x M.2, ~2.4kg.",
  "lenovo loq essential 15": "Lenovo LOQ Essential 15 (Gaming, ~350k-505k LKR): Ryzen/Intel + RTX SKUs (verify SKU).",
  "lenovo legion slim 5": "Lenovo Legion Slim 5 (Upper Gaming, ~475k-600k LKR): Slimmer Legion chassis, RTX 4050 class SKUs (verify SKU).",
  "asus vivobook 15": "ASUS Vivobook 15 (Brand-New, ~200k-360k LKR): Intel 12th/13th Gen or Core 5/i7 SKUs (verify SKU & RAM slots), 15.6\" FHD.",
  "asus expertbook b1503": "ASUS ExpertBook B1503 (Brand-New, ~190k-260k LKR): Entry/mid business uni laptop.",
  "asus tuf gaming f16": "ASUS TUF Gaming F16 (Gaming, ~365k-600k LKR): 16\" 16:10 gaming, RTX SKUs (verify SKU & TGP).",
  "asus tuf gaming a16": "ASUS TUF Gaming A16 (Gaming, ~450k-600k LKR): AMD Ryzen/RTX SKUs (verify SKU).",
  "acer aspire 3": "Acer Aspire 3 (Brand-New, ~180k-230k LKR): Entry uni/office laptop, check RAM/SSD config.",
  "acer aspire spin 14": "Acer Aspire Spin 14 (Brand-New, ~280k-340k LKR): 14\" 2-in-1 Core Ultra 5 SKU, 16GB DDR5.",
  "acer nitro v 15": "Acer Nitro V 15 (Gaming, ~345k-480k LKR): RTX 3050/4050/5060 SKUs (verify SKU & fan noise).",
  "acer nitro v 16": "Acer Nitro V 16 (Gaming, ~290k-480k LKR): 16\" 16:10 gaming SKU (verify GPU/RAM).",
  "msi modern 14": "MSI Modern 14 (Used/New, ~135k-230k LKR): Slim 14\" uni laptop, check RAM upgradeability.",
  "msi thin 15": "MSI Thin 15 (Gaming, ~340k-420k LKR): Thin entry gaming (verify SKU TGP & thermals).",
  "msi katana 15": "MSI Katana 15 (Gaming, ~480k-600k LKR): Higher-tier RTX SKUs (verify SKU & cooling).",
  "macbook air m1": "Apple MacBook Air M1 (Used/Refurb, ~175k-245k LKR): 8-core CPU, 8/16GB unified RAM (NOT upgradeable), 12-15hr battery.",
  "macbook air m2": "Apple MacBook Air M2 (Used/Refurb, ~190k-310k LKR): M2 chip, MagSafe, RAM/SSD NOT upgradeable.",
  "honor magicbook x16": "HONOR MagicBook X16 (Brand-New, ~330k-400k LKR): Core Ultra 5 125H class, 16\" slim uni laptop."
};

function splitModelsForLookup(userArgs) {
  return String(userArgs || "")
    .split(/\bvs\.?\b|,|\/|\band\b/i)
    .map(s => s.trim())
    .filter(s => s.length >= 3);
}

function getVerifiedSpecsContext(userArgs) {
  const lower = String(userArgs || "").toLowerCase();
  const hits = [];
  for (const [key, val] of Object.entries(LAPTOP_SPECS_DB)) {
    if (lower.includes(key)) hits.push("- " + val);
  }
  return hits.length
    ? "VERIFIED SRI LANKA 2026 HARDWARE FACTS (LKR 80k-600k; do NOT contradict):\n" + hits.join("\n")
    : "";
}

async function fetchDuckDuckGoSnippets(modelName) {
  const query = encodeURIComponent(`${modelName} laptop specs CPU GPU RAM`);
  const url = `https://html.duckduckgo.com/html/?q=${query}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; LaptopGuideBot/1.0)"
      }
    });
    if (!res.ok) return [];
    const html = await res.text();
    const matches = [...html.matchAll(/class="result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/g)];
    return matches
      .slice(0, 3)
      .map(m =>
        m[1]
          .replace(/<[^>]+>/g, " ")
          .replace(/&quot;/g, '"')
          .replace(/&#x27;/g, "'")
          .replace(/&amp;/g, "&")
          .replace(/\s+/g, " ")
          .trim()
      )
      .filter(Boolean);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function getSpecsContextWithWebFallback(userArgs) {
  const localCtx = getVerifiedSpecsContext(userArgs);
  const lower = String(userArgs || "").toLowerCase();
  const parts = splitModelsForLookup(userArgs);

  const missingModels = parts.filter(name => {
    const n = name.toLowerCase();
    return !Object.keys(LAPTOP_SPECS_DB).some(k => n.includes(k) || k.includes(n));
  });

  if (!missingModels.length) return localCtx;

  const webLines = [];
  for (const model of missingModels.slice(0, 2)) {
    const snippets = await fetchDuckDuckGoSnippets(model);
    if (snippets.length) {
      webLines.push(`- ${model} (ONLINE SEARCH SNIPPETS — verify exact SKU): ${snippets.join(" | ")}`);
    } else {
      webLines.push(`- ${model} (ONLINE SEARCH: NO VERIFIED MATCH FOUND — mark as unverified/unknown; do NOT invent specs).`);
    }
  }

  return [
    localCtx,
    "LIVE WEB FALLBACK FOR MODELS NOT IN DB:",
    ...webLines
  ].filter(Boolean).join("\n");
}

module.exports = {
  LAPTOP_SPECS_DB,
  getVerifiedSpecsContext,
  getSpecsContextWithWebFallback
};
