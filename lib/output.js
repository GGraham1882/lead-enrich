// CSV writing and terminal reporting.

export const COLUMNS = [
  "domain",
  "company",
  "status",
  "description",
  "tech_stack",
  "sales_stack",
  "funding_amount",
  "funding_filed",
  "funding_industry",
  "hiring",
  "open_roles",
  "linkedin",
  "email",
  "filing_url"
];

export function toCsv(rows) {
  const lines = [COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(COLUMNS.map((col) => escapeCell(row[col])).join(","));
  }
  return lines.join("\n") + "\n";
}

function escapeCell(value) {
  if (value == null || value === "") return "";
  const text = String(value).replace(/\r?\n/g, " ").trim();
  return /[",]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function parseCsvInput(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.split(",")[0].trim()) // first column only
    .filter((cell) => cell && !/^(domain|company|website|url)$/i.test(cell)) // drop header
    .map(normalizeDomain)
    .filter(Boolean);
}

export function normalizeDomain(input) {
  let value = input.trim().toLowerCase();
  if (!value) return null;
  value = value.replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(value) ? value : null;
}

export function money(n) {
  if (n == null) return "";
  return "$" + n.toLocaleString("en-US");
}

// --- terminal output ---

// Colour only when writing to a real terminal. Redirecting to a file or piping
// into another command gets clean text instead of escape codes.
const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;

const paint = (code) => (s) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : String(s));

const c = {
  dim: paint(2),
  bold: paint(1),
  green: paint(32),
  yellow: paint(33),
  red: paint(31),
  cyan: paint(36)
};

export function reportRow(row, index, total) {
  const counter = c.dim(`[${String(index + 1).padStart(String(total).length)}/${total}]`);

  if (row.status !== "ok") {
    console.log(`${counter} ${c.bold(row.domain.padEnd(24))} ${c.red(row.status)}`);
    return;
  }

  const bits = [];
  if (row.sales_stack) {
    bits.push(c.cyan(row.sales_stack));
  } else if (row.tech_stack) {
    // No CRM or chat to report, but say what was found rather than look empty.
    const some = row.tech_stack.split(", ").slice(0, 3).join(", ");
    bits.push(c.dim(some));
  }
  if (row.funding_amount) bits.push(c.green(row.funding_amount));
  if (row.hiring === "yes") {
    bits.push(c.yellow(row.open_roles ? `hiring (${row.open_roles})` : "hiring"));
  }

  console.log(
    `${counter} ${c.bold(row.domain.padEnd(24))} ${bits.join(c.dim(" · ")) || c.dim("nothing detected")}`
  );
}

export function summarize(rows) {
  const ok = rows.filter((r) => r.status === "ok");
  const withFunding = ok.filter((r) => r.funding_amount);
  const withCrm = ok.filter((r) => r.sales_stack);
  const hiring = ok.filter((r) => r.hiring === "yes");

  console.log("");
  console.log(c.bold("  Summary"));
  console.log(`  ${String(ok.length).padStart(3)} of ${rows.length} companies enriched`);
  console.log(`  ${String(withCrm.length).padStart(3)} with a detectable CRM or chat tool`);
  console.log(`  ${String(withFunding.length).padStart(3)} with a public funding filing`);
  console.log(`  ${String(hiring.length).padStart(3)} showing hiring activity`);
  console.log("");
}
