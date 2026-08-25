// Funding lookups against SEC EDGAR full-text search.
//
// US companies raising private capital under Regulation D file a Form D, which
// is public and lists the offering size. That makes EDGAR a free, authoritative
// funding source for a large share of venture-backed US companies — no API key,
// no vendor. Companies that never filed (bootstrapped, foreign, or funded only
// through instruments that do not trigger a filing) simply return no result.
//
// SEC asks automated clients to identify themselves and stay under ~10 req/sec.

import { get, sleep } from "./http.js";

const SEARCH = "https://efts.sec.gov/LATEST/search-index";
const ARCHIVE = "https://www.sec.gov/Archives/edgar/data";
const SEC_HEADERS = { "accept": "application/json" };

// Tries each candidate name in turn (site name, then the name implied by the
// domain) and returns the first real filing found.
export async function lookupFunding(names) {
  const candidates = [...new Set([].concat(names).filter(Boolean))];

  for (const name of candidates) {
    const found = await searchFilings(name);
    if (found) return found;
    await sleep(150);
  }
  return null;
}

async function searchFilings(companyName) {
  if (!companyName) return null;

  const query = `${SEARCH}?q=${encodeURIComponent(`"${companyName}"`)}&forms=D`;
  const res = await get(query, { headers: SEC_HEADERS });
  if (!res.ok) return null;

  let hits;
  try {
    hits = JSON.parse(res.body)?.hits?.hits ?? [];
  } catch {
    return null;
  }
  if (hits.length === 0) return null;

  // Filings come back best-match first; keep the ones actually filed by this
  // company and work backwards from the most recent.
  const candidates = hits
    .map((h) => ({
      cik: h._source?.ciks?.[0],
      accession: h._source?.adsh,
      filed: h._source?.file_date,
      filer: h._source?.display_names?.[0] || "",
      state: h._source?.biz_states?.[0] || null
    }))
    .filter((c) => c.cik && c.accession && nameMatches(c.filer, companyName))
    .sort((a, b) => (b.filed || "").localeCompare(a.filed || ""));

  for (const candidate of candidates.slice(0, 3)) {
    await sleep(150); // stay well under SEC's rate limit
    const detail = await fetchFormD(candidate.cik, candidate.accession);

    // Investors often raise a dedicated vehicle to buy into a round and name it
    // after the company. Those filings report the fund's size, not the
    // company's raise, so skip them.
    if (detail.industry === "Pooled Investment Fund") continue;
    if (detail.amountSold == null && detail.offeringAmount == null) continue;

    return {
      filer: candidate.filer.replace(/\s*\(CIK.*\)$/, "").trim(),
      filed: candidate.filed,
      state: candidate.state,
      filingUrl: `${ARCHIVE}/${Number(candidate.cik)}/${candidate.accession.replace(/-/g, "")}/`,
      ...detail
    };
  }

  return null;
}

async function fetchFormD(cik, accession) {
  const url = `${ARCHIVE}/${Number(cik)}/${accession.replace(/-/g, "")}/primary_doc.xml`;
  const res = await get(url, { headers: { accept: "application/xml" } });
  if (!res.ok) return { amountSold: null, offeringAmount: null, industry: null };

  const num = (tag) => {
    const raw = tagValue(res.body, tag);
    if (raw == null || raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  };

  return {
    amountSold: num("totalAmountSold"),
    offeringAmount: num("totalOfferingAmount"),
    industry: tagValue(res.body, "industryGroupType")
  };
}

function tagValue(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}>([^<]*)</${tag}>`, "i"));
  return m ? m[1].trim() : null;
}

// EDGAR full-text search matches the phrase anywhere in a filing, so hits
// include unrelated filers that merely mention the name — most often investor
// vehicles like "Acme 2026 a Series of Some Capital LLC". Requiring the filer's
// name to match exactly once suffixes are stripped keeps those out. This trades
// a little recall for precision, which is the right way round: a wrong funding
// number is worse than a blank one.
function nameMatches(filer, companyName) {
  const a = normalizeName(filer);
  const b = normalizeName(companyName);
  if (!a || !b) return false;
  if (a === b) return true;

  // Allow one plain descriptor after the name ("Terminus Software"), but never
  // the multi-word tails that mark an investor vehicle.
  const rest = a.startsWith(b + " ") ? a.slice(b.length + 1) : null;
  return rest != null && DESCRIPTORS.has(rest);
}

const DESCRIPTORS = new Set([
  "software", "systems", "solutions", "sciences", "health", "digital",
  "brands", "studios", "media", "networks", "robotics", "analytics"
]);

function normalizeName(s) {
  return s
    .toLowerCase()
    .replace(/\s*\(cik.*\)$/, "")
    .replace(/[.,]/g, "")
    .replace(/\b(inc|llc|lp|ltd|corp|corporation|co|company|holdings|group|technologies|technology|labs)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
