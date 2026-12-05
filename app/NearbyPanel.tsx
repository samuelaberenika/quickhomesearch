"use client";

import { Bus, Coffee, Fuel, Landmark, MapPin, Pill, School, ShoppingBasket, Stethoscope, Store, TrainFront, Trees, UtensilsCrossed, Wallet } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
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
 *
 * The panel is a shadcn Accordion and the categories are a shadcn ToggleGroup, so the
 * open/close and the multi-select are Radix's rather than ours; the app's own classes
 * (.nearby, .chip, .btn) still paint them.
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
    <Accordion
      type="single"
      collapsible
      defaultValue="nearby"
      role="region"
      className="nearby"
      aria-labelledby="nearby-heading"
    >
      <AccordionItem value="nearby">
        <AccordionTrigger>
          <span className="flex flex-1 flex-wrap items-baseline justify-between gap-2.5">
            <span id="nearby-heading">How close is it to…</span>
            <span className="field-hint">within {radiusKm} km of {subject}</span>
          </span>
        </AccordionTrigger>

        <AccordionContent>
          <ToggleGroup
            type="multiple"
            className="chips nearby-chips"
            role="group"
            aria-label="Nearby categories"
            value={selected}
            onValueChange={(next) => {
              const added = next.find((id) => !selected.includes(id));
              const removed = selected.find((id) => !next.includes(id));
              if (added !== undefined) onToggle(added);
              else if (removed !== undefined) onToggle(removed);
            }}
          >
            {NEARBY_CATEGORIES.map((cat) => (
              <ToggleGroupItem key={cat.id} value={cat.id} className="chip">
                {cat.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          <Button
            type="button"
            className="btn nearby-go"
            onClick={onRun}
            disabled={busy || !selected.length}
          >
            {busy ? "Checking…" : "Check distances"}
          </Button>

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
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
