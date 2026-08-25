// Polite HTTP: identifies itself, times out, retries once, and never throws.

const USER_AGENT =
  "lead-enrich/1.0 (+https://grahamconnell.net; contact grahamconnell2170@gmail.com)";

export async function get(url, { timeout = 12000, retries = 1, headers = {} } = {}) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(url, {
        redirect: "follow",
        signal: controller.signal,
        headers: { "user-agent": USER_AGENT, accept: "*/*", ...headers }
      });
      const body = await res.text();
      return { ok: res.ok, status: res.status, url: res.url, headers: res.headers, body };
    } catch (err) {
      if (attempt === retries) {
        return { ok: false, status: 0, url, headers: new Headers(), body: "", error: describe(err) };
      }
      await sleep(600);
    } finally {
      clearTimeout(timer);
    }
  }
}

function describe(err) {
  if (err.name === "AbortError") return "timed out";
  return (err.cause && err.cause.code) || err.message || "request failed";
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Runs tasks with a concurrency cap so we never hammer anyone.
export async function mapWithLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function run() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}
