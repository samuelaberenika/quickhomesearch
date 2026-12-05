export type WikidataInfo = {
  label?: string;
  description?: string;
  website?: string;
  /** Commons filename from P18, e.g. "Duke of Cornwall Hotel 3a.jpg" */
  imageFile?: string;
  inception?: string;
};

type Claim = { mainsnak?: { datavalue?: { value?: unknown } } };

function claimValue(claims: Record<string, Claim[]>, pid: string): unknown {
  const value = claims[pid]?.[0]?.mainsnak?.datavalue?.value;
  return value;
}

function asString(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "text" in value) {
    return String((value as { text: unknown }).text);
  }
  return undefined;
}

/** One request for every place that carries a wikidata tag, which was 7 of 31 in a sample town. */
export async function wikidataFor(
  qids: string[],
  signal?: AbortSignal,
): Promise<Map<string, WikidataInfo>> {
  const out = new Map<string, WikidataInfo>();
  const ids = [...new Set(qids.filter(Boolean))].slice(0, 50);
  if (!ids.length) return out;

  const url = new URL("https://www.wikidata.org/w/api.php");
  url.searchParams.set("action", "wbgetentities");
  url.searchParams.set("ids", ids.join("|"));
  url.searchParams.set("props", "claims|labels|descriptions");
  url.searchParams.set("languages", "en");
  url.searchParams.set("format", "json");
  url.searchParams.set("origin", "*");

  const res = await fetch(url, { signal });
  if (!res.ok) return out;
  const json = (await res.json()) as {
    entities?: Record<
      string,
      {
        labels?: Record<string, { value?: string }>;
        descriptions?: Record<string, { value?: string }>;
        claims?: Record<string, Claim[]>;
      }
    >;
  };

  for (const [qid, entity] of Object.entries(json.entities ?? {})) {
    const claims = entity.claims ?? {};
    const time = claimValue(claims, "P571") as { time?: string } | undefined;
    out.set(qid, {
      label: entity.labels?.en?.value,
      description: entity.descriptions?.en?.value,
      website: asString(claimValue(claims, "P856")),
      imageFile: asString(claimValue(claims, "P18")),
      inception: time?.time?.replace(/^\+/, "").slice(0, 4),
    });
  }
  return out;
}
