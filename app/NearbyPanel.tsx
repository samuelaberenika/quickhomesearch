"use client";

import { Bus, Coffee, Fuel, Landmark, MapPin, Pill, School, ShoppingBasket, Stethoscope, Store, TrainFront, Trees, UtensilsCrossed, Wallet } from "lucide-react";
import { NEARBY_CATEGORIES, type NearbyHit } from "../lib/nearby";
import { formatMiles } from "../lib/distance";

const ICONS: Record<string, React.ReactNode> = {
  rail: <TrainFront size={15} />,
  bus_stop: <Bus size={15} />,
  bus_station: <Bus size={15} />,
  town_centre: <Landmark size={15} />,
  supermarket: <ShoppingBasket size={15} />,
  convenience: <Store size={15} />,
  fuel: <Fuel size={15} />,
  pharmacy: <Pill size={15} />,
  hospital: <Stethoscope size={15} />,
  restaurant: <UtensilsCrossed size={15} />,
  cafe: <Coffee size={15} />,
  park: <Trees size={15} />,
  atm: <Wallet size={15} />,
  post_office: <MapPin size={15} />,
  school: <School size={15} />,
};

/**
 * "How close is it to…", under the map.
 *
 * The subject is whichever result you are on — hover a card or tap a pin — or the place
 * you searched when nothing is selected. One lookup covers every ticked category.
 */
export default function NearbyPanel({
  subject,
  selected,
  onToggle,
  hits,
  busy,
  note,
  radiusKm,
  onRun,
}: {
  subject: string;
  selected: string[];
  onToggle: (id: string) => void;
  hits: NearbyHit[] | null;
  busy: boolean;
  note: string | null;
  radiusKm: number;
  onRun: () => void;
}) {
  return (
    <section className="nearby" aria-labelledby="nearby-heading">
      <div className="nearby-head">
        <h2 id="nearby-heading">How close is it to…</h2>
        <span className="field-hint">within {radiusKm} km of {subject}</span>
      </div>

      <div className="chips nearby-chips" role="group" aria-label="Nearby categories">
        {NEARBY_CATEGORIES.map((cat) => {
          const on = selected.includes(cat.id);
          return (
            <button
              key={cat.id}
              type="button"
              className="chip"
              aria-pressed={on}
              onClick={() => onToggle(cat.id)}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      <button type="button" className="btn nearby-go" onClick={onRun} disabled={busy || !selected.length}>
        {busy ? "Checking…" : "Check distances"}
      </button>

      {note && <p className="banner">{note}</p>}

      {hits && hits.length > 0 && (
        <ul className="nearby-list">
          {hits.map((hit) => (
            <li key={hit.categoryId}>
              <span className="nearby-icon" aria-hidden>
                {ICONS[hit.categoryId] ?? <MapPin size={15} />}
              </span>
              <span className="nearby-label">{hit.label}</span>
              <span className="nearby-name">{hit.name ?? "—"}</span>
              <span className="nearby-distance">{formatMiles(hit.distanceKm)}</span>
            </li>
          ))}
        </ul>
      )}

      {hits && hits.length === 0 && !busy && (
        <p className="field-hint">Nothing of that kind within {radiusKm} km.</p>
      )}
    </section>
  );
}
