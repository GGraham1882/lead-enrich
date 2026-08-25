// Pulls company facts out of a homepage: name, description, social profiles,
// published contact email, and whether they appear to be hiring.

const CAREERS_PATTERN = /href=["']([^"']*(careers?|jobs|join-?us|we-?re-?hiring|work-with-us)[^"']*)["']/gi;

export function extractCompany(html, finalUrl) {
  return {
    // Page <title> is usually a marketing tagline ("The Leading AI Revenue
    // Orchestration Platform"), so it is deliberately not used as the name.
    // Structured data and og:site_name are what sites use for their actual name.
    name: jsonLdOrgName(html) || meta(html, "og:site_name") || null,
    tagline: cleanTitle(title(html)),
    description: meta(html, "description") || meta(html, "og:description") || null,
    linkedin: firstMatch(html, /https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/company\/[A-Za-z0-9_%-]+/i),
    twitter: firstMatch(html, /https?:\/\/(?:www\.)?(?:twitter|x)\.com\/(?!share|intent)[A-Za-z0-9_]{2,15}/i),
    email: publishedEmail(html),
    careersUrl: careersLink(html, finalUrl)
  };
}

const ENTITIES = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'", "#x27": "'"
};

function decode(text) {
  return text
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, code) => {
      const key = code.toLowerCase();
      if (ENTITIES[key]) return ENTITIES[key];
      if (key.startsWith("#x")) return String.fromCharCode(parseInt(key.slice(2), 16));
      if (key.startsWith("#")) return String.fromCharCode(parseInt(key.slice(1), 10));
      return whole;
    })
    .replace(/\s+/g, " ");
}

function title(html) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? decode(m[1].trim()) : null;
}

// Homepage titles are usually "Company | Tagline" — keep the company half.
function cleanTitle(t) {
  if (!t) return null;
  const [first] = t.split(/\s+[|–—-]\s+/);
  return (first || t).trim().slice(0, 80) || null;
}

// Many sites publish a schema.org Organization block, which carries the real
// legal or brand name rather than a marketing line.
function jsonLdOrgName(html) {
  const blocks = html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );

  for (const block of blocks) {
    let data;
    try {
      data = JSON.parse(block[1].trim());
    } catch {
      continue;
    }

    const found = findOrgName(data);
    if (found) return decode(found).slice(0, 80);
  }
  return null;
}

function findOrgName(node, depth = 0) {
  if (!node || depth > 4) return null;

  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findOrgName(item, depth + 1);
      if (found) return found;
    }
    return null;
  }

  if (typeof node !== "object") return null;

  const type = node["@type"];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((t) => typeof t === "string" && /^(Organization|Corporation|LocalBusiness)$/i.test(t))) {
    if (typeof node.name === "string" && node.name.trim()) return node.name.trim();
  }

  for (const key of ["@graph", "publisher", "provider", "author"]) {
    const found = findOrgName(node[key], depth + 1);
    if (found) return found;
  }
  return null;
}

// "salesloft.com" -> "Salesloft"
export function nameFromDomain(domain) {
  const label = domain.split(".")[0].replace(/-/g, " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function meta(html, key) {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, "i")
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m) return decode(m[1].trim()).slice(0, 300);
  }
  return null;
}

function firstMatch(html, re) {
  const m = html.match(re);
  return m ? m[0] : null;
}

function publishedEmail(html) {
  const m = html.match(/mailto:([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/i);
  if (!m) return null;
  const email = m[1].toLowerCase();
  // Skip image-ish false positives and obvious placeholders.
  if (/\.(png|jpe?g|gif|svg|webp)$/.test(email)) return null;
  if (/example\.(com|org)$/.test(email)) return null;
  return email;
}

function careersLink(html, finalUrl) {
  CAREERS_PATTERN.lastIndex = 0;
  const match = CAREERS_PATTERN.exec(html);
  if (!match) return null;
  try {
    return new URL(match[1], finalUrl).href;
  } catch {
    return null;
  }
}

// A rough count of open roles listed on a careers page. Job boards vary wildly,
// so this counts links that point at a specific posting on the common platforms
// plus same-page listing patterns. Treated as a signal, not a precise number.
export function countOpenRoles(html) {
  const patterns = [
    /href=["'][^"']*boards\.greenhouse\.io\/[^"']+\/jobs\/\d+/gi,
    /href=["'][^"']*jobs\.lever\.co\/[^"']+\/[a-f0-9-]{8,}/gi,
    /href=["'][^"']*ashbyhq\.com\/[^"']+\/[a-f0-9-]{8,}/gi,
    /href=["'][^"']*workable\.com\/j\/[A-Z0-9]+/gi,
    /href=["'][^"']*myworkdayjobs\.com\/[^"']*\/job\/[^"']+/gi,
    /href=["'][^"']*\/(careers?|jobs)\/[a-z0-9][a-z0-9-]{6,}["']/gi
  ];

  const seen = new Set();
  for (const re of patterns) {
    for (const m of html.matchAll(re)) seen.add(m[0]);
  }
  return seen.size;
}
