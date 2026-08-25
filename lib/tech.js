// Tech-stack fingerprinting from a homepage's HTML and response headers.
//
// Ordered by sales relevance: what a prospect uses for CRM and marketing tells
// you more about how to sell to them than what framework their site is built on.

const SIGNATURES = [
  // --- CRM & marketing automation (the useful ones for outreach) ---
  { name: "HubSpot", category: "CRM", html: [/js\.hs-scripts\.com/i, /hs-analytics\.net/i, /hsforms\.(net|com)/i] },
  { name: "Salesforce Pardot", category: "CRM", html: [/pardot\.com/i, /pi\.pardot/i] },
  { name: "Marketo", category: "CRM", html: [/marketo\.(net|com)/i, /munchkin\.js/i] },
  { name: "Klaviyo", category: "CRM", html: [/klaviyo\.com/i] },
  { name: "Mailchimp", category: "CRM", html: [/chimpstatic\.com/i, /list-manage\.com/i] },
  { name: "ActiveCampaign", category: "CRM", html: [/activecampaign\.com/i, /trackcmp\.net/i] },

  // --- Chat & conversion (signals an active sales motion) ---
  { name: "Intercom", category: "Chat", html: [/widget\.intercom\.io/i, /intercomcdn\.com/i] },
  { name: "Drift", category: "Chat", html: [/js\.driftt\.com/i, /drift\.com/i] },
  { name: "Qualified", category: "Chat", html: [/qualified\.com/i] },
  { name: "Zendesk", category: "Chat", html: [/zdassets\.com/i, /zendesk\.com/i] },
  { name: "Crisp", category: "Chat", html: [/crisp\.chat/i] },
  { name: "Calendly", category: "Chat", html: [/calendly\.com/i] },

  // --- Analytics ---
  { name: "Google Analytics", category: "Analytics", html: [/googletagmanager\.com\/gtag/i, /google-analytics\.com/i] },
  { name: "Google Tag Manager", category: "Analytics", html: [/googletagmanager\.com\/gtm\.js/i, /GTM-[A-Z0-9]{4,}/] },
  { name: "Segment", category: "Analytics", html: [/cdn\.segment\.(com|io)/i] },
  { name: "Amplitude", category: "Analytics", html: [/amplitude\.com/i] },
  { name: "Mixpanel", category: "Analytics", html: [/mixpanel\.com/i] },
  { name: "Heap", category: "Analytics", html: [/heap(analytics)?\.com/i] },
  { name: "Hotjar", category: "Analytics", html: [/hotjar\.(com|io)/i] },
  { name: "Plausible", category: "Analytics", html: [/plausible\.io/i] },

  // --- Commerce & payments ---
  { name: "Shopify", category: "Commerce", html: [/cdn\.shopify\.com/i, /shopify\.com\/s\/files/i] },
  { name: "Stripe", category: "Commerce", html: [/js\.stripe\.com/i] },
  { name: "Braintree", category: "Commerce", html: [/braintreegateway\.com/i] },
  { name: "Paddle", category: "Commerce", html: [/paddle\.com/i] },

  // --- CMS & site platform ---
  { name: "WordPress", category: "Platform", html: [/wp-content/i, /wp-includes/i] },
  { name: "Webflow", category: "Platform", html: [/webflow\.(com|io)/i, /data-wf-page/i] },
  { name: "Squarespace", category: "Platform", html: [/squarespace\.com/i, /static1\.squarespace/i] },
  { name: "Wix", category: "Platform", html: [/wix\.com/i, /wixstatic\.com/i] },
  { name: "Contentful", category: "Platform", html: [/contentful\.com/i] },
  { name: "Sanity", category: "Platform", html: [/cdn\.sanity\.io/i] },

  // --- Front-end framework ---
  { name: "Next.js", category: "Framework", html: [/__NEXT_DATA__/, /\/_next\//] },
  { name: "Nuxt", category: "Framework", html: [/__NUXT__/, /\/_nuxt\//] },
  { name: "Gatsby", category: "Framework", html: [/__GATSBY/, /gatsby-/i] },
  { name: "SvelteKit", category: "Framework", html: [/__SVELTEKIT/, /\/_app\/immutable\//] },
  { name: "React", category: "Framework", html: [/data-reactroot/i, /react(-dom)?[.-]production/i] },
  { name: "Vue", category: "Framework", html: [/data-v-[a-f0-9]{8}/i, /vue(\.runtime)?\.min\.js/i] },
  { name: "Angular", category: "Framework", html: [/ng-version=/i] },

  // --- Hosting, CDN, monitoring ---
  { name: "Cloudflare", category: "Infra", header: ["cf-ray", "cf-cache-status"] },
  { name: "Vercel", category: "Infra", header: ["x-vercel-id", "x-vercel-cache"] },
  { name: "Netlify", category: "Infra", header: ["x-nf-request-id"] },
  { name: "AWS CloudFront", category: "Infra", header: ["x-amz-cf-id"] },
  { name: "Fastly", category: "Infra", header: ["x-served-by", "fastly-io-info"] },
  { name: "Sentry", category: "Infra", html: [/sentry-cdn\.com/i, /browser\.sentry/i] },
  { name: "Datadog", category: "Infra", html: [/datadoghq(-browser-agent)?\.com/i] }
];

// Category ordering — most sales-relevant first.
const CATEGORY_ORDER = ["CRM", "Chat", "Analytics", "Commerce", "Platform", "Framework", "Infra"];

export function detectTech(html, headers) {
  const found = [];

  for (const sig of SIGNATURES) {
    const htmlHit = sig.html && sig.html.some((re) => re.test(html));
    const headerHit =
      sig.header &&
      sig.header.some((h) => {
        const value = headers.get(h);
        if (h === "x-served-by") return value && /fastly/i.test(value);
        return value != null;
      });

    if (htmlHit || headerHit) found.push({ name: sig.name, category: sig.category });
  }

  found.sort(
    (a, b) =>
      CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category) ||
      a.name.localeCompare(b.name)
  );

  return found;
}

// "HubSpot, Intercom, Segment, Next.js" — flattened for a CSV cell.
export function formatTech(found) {
  return found.map((t) => t.name).join(", ");
}

// Just the categories a seller usually cares about. A vendor's own site will
// match its own signature (calendly.com embeds Calendly), which says nothing
// about who they buy from, so drop self-matches.
export function salesSignals(found, domain = "") {
  const self = domain.split(".")[0].toLowerCase();
  return found
    .filter((t) => t.category === "CRM" || t.category === "Chat")
    .filter((t) => t.name.toLowerCase().replace(/\s+/g, "") !== self)
    .map((t) => t.name);
}
