# lead-enrich

Turn a list of company domains into a researched prospect list. Give it a CSV,
get back tech stack, funding filings, hiring signals, and contact links for
every company — from public sources, with no API keys and no dependencies.

Built by [Graham Connell](https://grahamconnell.net) with Claude Code.

## Why

Prospecting research is the least enjoyable part of business development and the
easiest to do badly. You end up with fifty browser tabs, and by the time you
reach the bottom of the list you have forgotten what you learned at the top.

This does the mechanical part. What it cannot tell you is whether a company is
worth calling — that is still the job.

## Usage

Requires Node 18 or newer. There is nothing to install.

```
node enrich.js companies.csv -o enriched.csv
```

You can also pass domains directly:

```
node enrich.js stripe.com figma.com --no-funding
```

Input is a CSV or text file with one domain per line; a header row and extra
columns are ignored.

| Flag | Effect |
| --- | --- |
| `-o`, `--out` | Write results to a CSV file |
| `--no-funding` | Skip SEC lookups (faster) |

## What it finds

**Tech stack** — fingerprinted from the homepage's markup and response headers,
covering CRM and marketing automation, live chat, analytics, commerce, CMS,
front-end framework, and hosting. The `sales_stack` column narrows this to the
CRM and chat tools, which are the ones that actually shape an outreach strategy:
knowing a prospect runs HubSpot rather than Marketo changes the conversation.

**Funding** — from SEC EDGAR. US companies raising private capital under
Regulation D file a Form D, which is public and states the offering size. That
makes EDGAR a free and authoritative funding source for a large share of
venture-backed US companies. Every result links back to the filing so you can
check it yourself.

**Hiring signals** — whether the company has a careers page, and a count of open
roles where the page uses a recognisable job board. A company hiring 48 people
is in a different buying position than one hiring nobody.

**Contact links** — the company's LinkedIn page and any email address published
on their own site.

## Accuracy

Funding matching errs on the side of silence. Investors routinely raise
dedicated vehicles named after the company they are investing in — a search for
Stord turns up `Stord 2026 a Series of Anchor Capital GP II LLC`, whose filing
describes the fund, not Stord. Filings are therefore only accepted when the
filer's own name matches the company, and pooled investment funds are discarded.
The result is that some companies show no funding when a filing exists. A blank
cell is better than a wrong number in front of a prospect.

Everything is a signal, not a fact. Verify before you put a number in an email.

## Scope

It reads public company homepages and public SEC filings, identifies itself in
its user agent, limits concurrency, and stays inside the SEC's published rate
limits. It does not scrape LinkedIn or any site that prohibits it, and it does
not touch private or personal data.

Headcount is deliberately absent. There is no reliable free source for it, and a
made-up number is worse than none — the open-roles count is the honest
substitute.
