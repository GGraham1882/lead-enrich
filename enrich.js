#!/usr/bin/env node
// lead-enrich — turn a list of company domains into a researched prospect list.
//
//   node enrich.js companies.csv
//   node enrich.js companies.csv -o enriched.csv
//   node enrich.js stripe.com figma.com --no-funding
//
// Everything it collects is public: the company's own homepage and SEC filings.

import { readFile, writeFile } from "node:fs/promises";
import { get, mapWithLimit } from "./lib/http.js";
import { detectTech, formatTech, salesSignals } from "./lib/tech.js";
import { extractCompany, countOpenRoles, nameFromDomain } from "./lib/site.js";
import { lookupFunding } from "./lib/edgar.js";
import {
  toCsv,
  parseCsvInput,
  normalizeDomain,
  money,
  reportRow,
  summarize
} from "./lib/output.js";

const CONCURRENCY = 4;

async function main() {
  const { inputs, output, withFunding } = parseArgs(process.argv.slice(2));

  const domains = await resolveDomains(inputs);
  if (domains.length === 0) {
    console.error("No valid domains found. Pass a CSV file or domains directly.\n");
    console.error("  node enrich.js companies.csv -o enriched.csv");
    process.exit(1);
  }

  const plural = domains.length === 1 ? "company" : "companies";
  console.log(`\n  Enriching ${domains.length} ${plural}\n`);

  const rows = await mapWithLimit(domains, CONCURRENCY, async (domain, i) => {
    const row = await enrich(domain, { withFunding });
    reportRow(row, i, domains.length);
    return row;
  });

  summarize(rows);

  if (output) {
    await writeFile(output, toCsv(rows), "utf8");
    console.log(`  Wrote ${output}\n`);
  }
}

async function enrich(domain, { withFunding }) {
  const base = { domain, company: "", status: "ok" };

  const res = await get(`https://${domain}`);
  if (!res.ok) {
    return { ...base, status: res.error || `http ${res.status}` };
  }

  const company = extractCompany(res.body, res.url);
  const fallbackName = nameFromDomain(domain);
  const tech = detectTech(res.body, res.headers);

  const row = {
    ...base,
    company: displayName(company.name, fallbackName),
    description: company.description || company.tagline || "",
    tech_stack: formatTech(tech),
    sales_stack: salesSignals(tech, domain).join(", "),
    linkedin: company.linkedin || "",
    email: company.email || "",
    hiring: company.careersUrl ? "yes" : "no",
    open_roles: "",
    funding_amount: "",
    funding_filed: "",
    funding_industry: "",
    filing_url: ""
  };

  if (company.careersUrl) {
    const careers = await get(company.careersUrl);
    if (careers.ok) {
      const count = countOpenRoles(careers.body);
      if (count > 0) row.open_roles = String(count);
    }
  }

  if (withFunding) {
    const funding = await lookupFunding([company.name, fallbackName]);
    if (funding) {
      row.funding_amount = money(funding.amountSold ?? funding.offeringAmount);
      row.funding_filed = funding.filed || "";
      row.funding_industry = funding.industry || "";
      row.filing_url = funding.filingUrl || "";
    }
  }

  return row;
}

// Some sites set og:site_name in lower case ("stord"). Prefer the domain-derived
// spelling when the two are the same word.
function displayName(siteName, fallbackName) {
  if (!siteName) return fallbackName;
  if (siteName === siteName.toLowerCase() && siteName.toLowerCase() === fallbackName.toLowerCase()) {
    return fallbackName;
  }
  return siteName;
}

async function resolveDomains(inputs) {
  const domains = [];

  for (const input of inputs) {
    if (/\.(csv|txt)$/i.test(input)) {
      try {
        domains.push(...parseCsvInput(await readFile(input, "utf8")));
      } catch {
        console.error(`  Could not read ${input}`);
      }
    } else {
      const domain = normalizeDomain(input);
      if (domain) domains.push(domain);
    }
  }

  return [...new Set(domains)];
}

function parseArgs(argv) {
  const inputs = [];
  let output = null;
  let withFunding = true;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-o" || arg === "--out") output = argv[++i];
    else if (arg === "--no-funding") withFunding = false;
    else if (!arg.startsWith("-")) inputs.push(arg);
  }

  return { inputs, output, withFunding };
}

main().catch((err) => {
  console.error(`\n  Failed: ${err.message}\n`);
  process.exit(1);
});
