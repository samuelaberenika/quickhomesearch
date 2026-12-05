import { fileName, imageDetails, nearbyPhotos, type Photo } from "./commons";
import { wikidataFor, type WikidataInfo } from "./wikidata";
import type { Property } from "./overpass";

export type Enrichment = { photos: Photo[]; wikidata?: WikidataInfo };

/**
 * Photos for the whole result set:
 *  1. one Wikidata request for every place carrying a wikidata tag,
 *  2. one batched Commons request for those places' P18 images,
 *  3. Commons proximity for the rest, three at a time, accepting a file only when
 *     its name actually matches the property.
 * Every step is best-effort: no photo is a normal outcome, not an error.
 */
export async function enrichRows(
  rows: Property[],
  apply: (id: string, patch: Enrichment) => void,
  signal?: AbortSignal,
): Promise<void> {
  const qids = rows.map((r) => r.tags.wikidata).filter((q): q is string => Boolean(q));
  const wd = await wikidataFor(qids, signal);

  const statedImage = new Map<string, WikidataInfo>();
  const files: string[] = [];
  for (const row of rows) {
    const info = row.tags.wikidata ? wd.get(row.tags.wikidata) : undefined;
    if (!info) continue;
    statedImage.set(row.id, info);
    const file = fileName(info.imageFile);
    if (file) files.push(file);
  }

  const details = files.length ? await imageDetails(files, signal) : new Map<string, Photo>();
  for (const [id, info] of statedImage) {
    const file = fileName(info.imageFile);
    const photo = file ? details.get(file) : undefined;
    apply(id, { photos: photo ? [photo] : [], wikidata: info });
  }

  const remaining = rows.filter((row) => !fileName(statedImage.get(row.id)?.imageFile));
  const queue = [...remaining];
  await Promise.all(
    [0, 1, 2].map(async () => {
      while (queue.length) {
        const row = queue.shift();
        if (!row) return;
        try {
          const photos = await nearbyPhotos(row, signal);
          if (photos.length) apply(row.id, { photos, wikidata: statedImage.get(row.id) });
        } catch {
          /* offline or rate-limited: leave the tile fallback in place */
        }
      }
    }),
  );
}
