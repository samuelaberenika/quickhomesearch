export type RedwoodListing = {
  slug: string;
  name: string;
  town?: string;
  url: string;
  hero?: string;
  photos: string[];
  sleeps?: number;
  bedrooms?: number;
  bathrooms?: number;
  blurb?: string;
  bookingUrl?: string;
};

const SITEMAP = "https://www.redwoodstays.com/sitemap.xml";
const SITE = "https://www.redwoodstays.com";
/** the site's own logo, which appears on every page and is not a property photo */
const LOGO_ID = "c64ba2_e494ef34c8f74428877ff4bfba082d9e";
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
};

function first(html: string, re: RegExp): string | undefined {
  const m = html.match(re);
  return m?.[1];
}

function decode(value?: string): string | undefined {
  if (!value) return undefined;
  return value
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function textOf(html: string): string {
  return decode(
    html
      .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " "),
  ) ?? "";
}

/**
 * Wix serves one photo at many widths, so the same image appears several times.
 * Group by the media id and keep the largest variant.
 */
/** Wix URLs carry raw spaces in the filename ("2nd Bedroom.png"), which a browser refuses. */
export function encodeImageUrl(url: string): string {
  return url.replace(/[^\x21-\x7E]/g, (char) => encodeURIComponent(char));
}

/**
 * Ask Wix for a card-sized version. The page's own URLs request 1280px PNGs —
 * 2.4 MB each, so a 23-card block was ~55 MB. w_480,h_360,q_80 is 360 KB.
 * "crop" segments are left alone: they describe the source window, not the output.
 */
export function downsizeWixImage(url: string, width = 480, height = 360): string {
  const marker = "/v1/";
  const at = url.indexOf(marker);
  if (!url.includes("static.wixstatic.com/media/") || at < 0) return url;

  const head = url.slice(0, at + marker.length);
  const rest = url.slice(at + marker.length);
  const lastSlash = rest.lastIndexOf("/");
  if (lastSlash < 0) return url;

  const chain = rest.slice(0, lastSlash).split("/");
  if (chain.length % 2 !== 0) return url; // unexpected shape: leave it alone

  // Wix chains steps off one /v1/: "crop/x_48,y_0,w_521,h_200/fill/w_162,h_62,al_c,q_90".
  // Only crop describes the source window; every other step sets the output size.
  const rewritten: string[] = [];
  for (let i = 0; i < chain.length; i += 2) {
    const operation = chain[i];
    const params = chain[i + 1];
    rewritten.push(
      operation,
      operation === "crop"
        ? params
        : params
            .replace(/w_\d+/, `w_${width}`)
            .replace(/h_\d+/, `h_${height}`)
            .replace(/q_\d+/, "q_80"),
    );
  }

  return `${head}${rewritten.join("/")}/${rest.slice(lastSlash + 1)}`;
}

export function collectPhotos(html: string): string[] {
  const seen = new Map<string, { url: string; width: number }>();
  const re =
    /https:\/\/static\.wixstatic\.com\/media\/([A-Za-z0-9_~.\-]+\.(?:jpg|jpeg|png|webp))(\/v1\/[^"'\s\\]*)?/g;

  for (const match of html.matchAll(re)) {
    const [, file, transform = ""] = match;
    if (file.startsWith(LOGO_ID)) continue;
    const id = file.replace(/\.(jpg|jpeg|png|webp)$/i, "");
    const width = Number(transform.match(/w_(\d+)/)?.[1] ?? 0);
    const url = encodeImageUrl(
      `https://static.wixstatic.com/media/${file}${transform.split(",")[0] ? transform : ""}`,
    );
    const best = seen.get(id);
    const sized = downsizeWixImage(url);
    if (!best || width > best.width) seen.set(id, { url: sized, width });
  }

  return [...seen.values()]
    .filter((p) => p.width === 0 || p.width >= 400)
    .map((p) => p.url)
    .slice(0, 12);
}

export function parseRedwoodPage(html: string, slug: string): RedwoodListing {
  const rawTitle = decode(first(html, /<title>([^<]*)<\/title>/i)) ?? slug;
  const name = rawTitle.replace(/\s*\|\s*Redwood.*$/i, "").trim();

  const body = textOf(html);
  const blurbStart = body.indexOf("About this property");
  const blurbEnd = body.indexOf("The Space", blurbStart + 1);
  const blurb =
    blurbStart >= 0
      ? body.slice(blurbStart + "About this property".length, blurbEnd > 0 ? blurbEnd : blurbStart + 420).trim()
      : undefined;

  // "… BOOK NOW The Forbury Reading EXPLORE PROPERTY" — the town is the run of
  // Title-case words immediately before the call to action. The page title also
  // appears in the body, so every occurrence of the name has to go, and ALL-CAPS
  // navigation words must stop the walk backwards.
  const town = (() => {
    const i = body.indexOf("EXPLORE PROPERTY");
    if (i < 0) return undefined;
    const before = body.slice(Math.max(0, i - 160), i).split(name).join(" ");
    const words = before.split(/\s+/).filter(Boolean);
    const collected: string[] = [];
    for (let w = words.length - 1; w >= 0; w -= 1) {
      if (/^[A-Z][a-z]/.test(words[w])) collected.unshift(words[w]);
      else break;
    }
    return collected.slice(-2).join(" ") || undefined;
  })();

  // Pages phrase this three ways: "sleeps 6", "maximum of 4 adults", "can accommodate 4 guests".
  const guests =
    first(body, /sleeps\s+(\d+)/i) ??
    first(body, /(?:maximum of|accommodat\w*\s*(?:a maximum of)?)\s*(\d+)\s*(?:adults|guests|people)/i) ??
    first(body, /(\d+)\s*(?:adults|guests)\b/i);
  const bedrooms = first(body, /(\d+)\s*bedrooms?/i);
  const bathrooms = first(body, /(\d+)\s*bathrooms?/i);
  const hero = downsizeWixImage(
    encodeImageUrl(decode(first(html, /<meta property="og:image" content="([^"]+)"/i)) ?? ""),
  );
  const bookingUrl = first(
    html,
    /href="(https:\/\/[^"]*(?:guesty|book|availability)[^"]*)"/i,
  );

  return {
    slug,
    name,
    town,
    url: `${SITE}/properties/${slug}`,
    hero: hero || undefined,
    photos: collectPhotos(html),
    sleeps: guests ? Number(guests) : undefined,
    bedrooms: bedrooms ? Number(bedrooms) : undefined,
    bathrooms: bathrooms ? Number(bathrooms) : undefined,
    blurb,
    bookingUrl,
  };
}

export function slugsFromSitemap(index: string): string[] {
  const properties = index.match(/https:\/\/[^\s<]*dynamic-properties[^\s<]*\.xml/)?.[0];
  return properties ? [properties] : [];
}

export function propertySlugs(sitemap: string): string[] {
  return [...sitemap.matchAll(/<loc>https:\/\/www\.redwoodstays\.com\/properties\/([^<]+)<\/loc>/g)]
    .map((m) => m[1])
    .filter(Boolean);
}

/** 23 pages, three at a time: they are a small operator and this is a courtesy. */
export async function redwoodListings(): Promise<RedwoodListing[]> {
  const index = await fetch(SITEMAP, { headers: HEADERS, signal: AbortSignal.timeout(20000) }).then(
    (r) => r.text(),
  );
  const sitemapUrls = slugsFromSitemap(index);
  if (!sitemapUrls.length) return [];

  const propertiesXml = await fetch(sitemapUrls[0], {
    headers: HEADERS,
    signal: AbortSignal.timeout(20000),
  }).then((r) => r.text());
  const slugs = propertySlugs(propertiesXml);

  const out: RedwoodListing[] = [];
  const queue = [...slugs];

  async function worker() {
    while (queue.length) {
      const slug = queue.shift();
      if (!slug) return;
      try {
        const html = await fetch(`${SITE}/properties/${slug}`, {
          headers: HEADERS,
          signal: AbortSignal.timeout(25000),
        }).then((r) => (r.ok ? r.text() : ""));
        if (html) out.push(parseRedwoodPage(html, slug));
      } catch {
        /* one broken page must not sink the rest */
      }
    }
  }

  await Promise.all([worker(), worker(), worker()]);
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
