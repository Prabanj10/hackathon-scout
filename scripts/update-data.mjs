#!/usr/bin/env node
// Builds site/data/hackathons.json from Devpost's public hackathon listing.
// Reads only the public listing JSON (no hackathon pages, no logins), filters out hackathons
// that are not genuine, and merges hand-checked facts from data/verified.json.
//
//   node scripts/update-data.mjs            fetch and write
//   node scripts/update-data.mjs --offline  rebuild from data/devpost-raw.json
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const API = "https://devpost.com/api/hackathons?status[]=open&challenge_type[]=online";
const UA = "hackathon-scout/1.0 (open agentic web demo; reads the public listing once a day)";
const RAW = path.join(ROOT, "data", "devpost-raw.json");
const VERIFIED = path.join(ROOT, "data", "verified.json");
const OUT = path.join(ROOT, "site", "data", "hackathons.json");

// Rough rates, only to compare prizes. Not exchange-rate accurate.
const TO_USD = { $: 1, USD: 1, "€": 1.08, EUR: 1.08, "£": 1.27, GBP: 1.27, "₹": 0.012, INR: 0.012, CAD: 0.73, AUD: 0.66, SGD: 0.74, "¥": 0.0067, JPY: 0.0067 };
const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const GENERIC_HOST = /^(test|tbd|n\/?a|nil+|null|none|admin|unknown|hackathon|organi[sz]er|me|personal|xyz|abc)$/i;
const MEMBERS_HINT = /\b(university|college|school|students?|teens?|kids|high school|campus|iit|nit|poly|universidad|club|association|society|chapter|acm|ieee|gdsc)\b/i;

/** Fetch JSON with retries and a polite timeout. */
async function getJson(url) {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.json();
    } catch (error) {
      last = error;
      await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
    }
  }
  throw last;
}

/** Fetch every page of the open online listing. */
async function fetchDevpost() {
  const first = await getJson(`${API}&page=1`);
  const per = first.meta?.per_page || 9;
  const pages = Math.min(Math.ceil((first.meta?.total_count ?? first.hackathons.length) / per), 40);
  const all = [...first.hackathons];
  for (let p = 2; p <= pages; p++) {
    await new Promise((r) => setTimeout(r, 400));
    all.push(...((await getJson(`${API}&page=${p}`)).hackathons || []));
  }
  return all;
}

/** "$30,000" | "₹ 1,000" | "$CAD 1,050" -> {text, usd}. */
export function parsePrize(raw) {
  const text = String(raw || "").replace(/<[^>]+>/g, "").trim();
  const m = text.match(/^([^\d\s]*)\s*([\d,.]+)/);
  if (!m) return { text: text || "—", usd: 0 };
  const sym = m[1] || "$";
  const rate = TO_USD[sym.toUpperCase().replace(/\$/g, "") || "$"] ?? TO_USD[sym] ?? 1;
  return { text, usd: Math.round((Number(m[2].replace(/,/g, "")) || 0) * rate) };
}

/**
 * The listing gives only the end date ("Oct 27 - Dec 22, 2026", "Dec 08 - 31, 2026",
 * "Nov 04, 2026 - Jun 26, 2027"). Estimate 5 pm US Eastern on that date.
 */
export function estimateDeadline(range) {
  if (!range) return null;
  const parts = String(range).split(/\s+-\s+/);
  const end = (parts[1] || parts[0]).trim();
  let m = end.match(/^([A-Z][a-z]{2})\s+(\d{1,2}),\s*(\d{4})$/);
  let y, mo, d;
  if (m) [y, mo, d] = [+m[3], MONTHS[m[1]], +m[2]];
  else {
    m = end.match(/^(\d{1,2}),\s*(\d{4})$/);
    const sm = parts[0].trim().match(/^([A-Z][a-z]{2})/);
    if (!m || !sm) return null;
    [y, mo, d] = [+m[2], MONTHS[sm[1]], +m[1]];
  }
  if (mo === undefined) return null;
  return new Date(Date.UTC(y, mo, d, 22, 0)).toISOString();
}

/** Turn one listing entry into the site's record, or null when it is not genuine. */
export function toRecord(h, verified, now) {
  const prize = parsePrize(h.prize_amount);
  const url = String(h.url || "").replace(/\/?$/, "/");
  const v = verified[url] || {};
  const host = String(h.organization_name || "").trim();
  const deadline = v.deadline || estimateDeadline(h.submission_period_dates);
  const fails = [];
  if (!host || host.length < 2 || GENERIC_HOST.test(host)) fails.push("no known host");
  if (prize.usd <= 0 && !(h.prizes_counts?.other > 0)) fails.push("no prize or stated outcome");
  if (!deadline || Date.parse(deadline) <= now) fails.push("deadline passed or unknown");
  if (h.invite_only) fails.push("invite only");
  if (fails.length) return { rejected: fails };

  const flags = [...(v.flags || [])];
  if (prize.usd > 0 && prize.usd < 100) flags.push(`Small prize (${prize.text}).`);
  if (prize.usd === 0) flags.push("No cash prize; non-cash prizes only.");
  if ((h.registrations_count ?? 0) < 25) flags.push(`Only ${h.registrations_count ?? 0} people registered.`);
  if (!v.eligibility && MEMBERS_HINT.test(`${h.title} ${host}`)) flags.push("May be limited to students or members: read the eligibility rules.");

  return {
    id: String(h.id),
    name: String(h.title || "").trim(),
    url,
    rulesUrl: `${url}rules`,
    host,
    themes: (h.themes || []).map((t) => t.name),
    prizeText: prize.text,
    prizeUsd: prize.usd,
    cashPrizeCount: h.prizes_counts?.cash ?? 0,
    otherPrizeCount: h.prizes_counts?.other ?? 0,
    cashNote: v.cashNote || "",
    participants: h.registrations_count ?? null,
    period: h.submission_period_dates || "",
    deadline,
    deadlineChecked: Boolean(v.deadline),
    eligibility: v.eligibility || "",
    requirements: v.requirements || [],
    checkedOn: v.checkedOn || "",
    managedByDevpost: Boolean(h.managed_by_devpost_badge),
    status: flags.length ? "check" : "genuine",
    flags,
  };
}

async function main() {
  const offline = process.argv.includes("--offline");
  await mkdir(path.dirname(RAW), { recursive: true });
  let raw;
  let fetchedAt = new Date().toISOString();
  if (offline) {
    ({ hackathons: raw, fetchedAt } = JSON.parse(await readFile(RAW, "utf8")));
  } else {
    raw = await fetchDevpost();
    await writeFile(RAW, JSON.stringify({ fetchedAt, hackathons: raw }));
  }
  const verified = JSON.parse(await readFile(VERIFIED, "utf8")).hackathons;
  const now = Date.now();
  const seen = new Set();
  const records = [];
  let rejected = 0;
  for (const h of raw) {
    if (seen.has(h.id)) continue;
    seen.add(h.id);
    const r = toRecord(h, verified, now);
    if (r.rejected) rejected++;
    else records.push(r);
  }
  records.sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline));
  const out = {
    updatedAt: fetchedAt,
    source: "Devpost public hackathon listing (open, online)",
    sourceUrl: "https://devpost.com/hackathons",
    rejectedCount: rejected,
    deadlineNote: "Where a deadline is not marked as checked, it is an estimate: the listing gives only the end date, so it assumes 5 pm US Eastern. Confirm on the hackathon's page.",
    hackathons: records,
  };
  await mkdir(path.dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(out, null, 1) + "\n");
  console.log(`Wrote ${records.length} hackathons (${rejected} rejected) to ${path.relative(ROOT, OUT)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    const code = String(error?.cause?.code || error?.code || "");
    console.error(`Update failed: ${error.message}${/ENOTFOUND|EAI_AGAIN/.test(code) ? " (DNS lookup failed: try 8.8.8.8 or secure DNS)" : ""}`);
    process.exit(1);
  });
}
