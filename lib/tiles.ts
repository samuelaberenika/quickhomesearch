/**
 * A single OpenStreetMap tile centred on a point, used as the honest fallback
 * when no licensed photo of a property exists. One tile per card is roughly the
 * volume of one normal map pan, which is what the tile usage policy expects.
 */
export function osmTile(lat: number, lon: number, zoom = 16): string {
  const n = 2 ** zoom;
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n,
  );
  const clamp = (v: number) => Math.min(n - 1, Math.max(0, v));
  return `https://tile.openstreetmap.org/${zoom}/${clamp(x)}/${clamp(y)}.png`;
}

export const TILE_ATTRIBUTION = "© OpenStreetMap contributors";
