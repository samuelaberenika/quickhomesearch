"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { TILE_ATTRIBUTION } from "../lib/tiles";

export type MapPin = { id: string; lat: number; lon: number; label: string };

type Props = {
  center: { lat: number; lon: number };
  pins: MapPin[];
  activeId: string | null;
  onSelect: (id: string) => void;
};

export default function MapPanel({ center, pins, activeId, onSelect }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const L = useRef<any>(null);
  const layer = useRef<any>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  // Leaflet loads asynchronously, so the pin effect needs a reason to run again.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (map.current || !holder.current) return;
      const leaflet = (await import("leaflet")).default;
      if (cancelled || !holder.current) return;
      L.current = leaflet;
      map.current = L.current.map(holder.current, {
        center: [center.lat, center.lon],
        zoom: 14,
        scrollWheelZoom: true,
        attributionControl: true,
      });
      L.current
        .tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: TILE_ATTRIBUTION,
        })
        .addTo(map.current);
      layer.current = L.current.layerGroup().addTo(map.current);
      setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [center.lat, center.lon]);

  // Redraw pins whenever the result set changes.
  useEffect(() => {
    const leaflet = L.current;
    const instance = map.current;
    if (!ready || !leaflet || !instance || !layer.current) return;
    layer.current.clearLayers();

    pins.forEach((pin, index) => {
      const marker = leaflet
        .marker([pin.lat, pin.lon], {
          icon: leaflet.divIcon({
            className: "",
            html: `<div class="pin-marker${pin.id === activeId ? " active" : ""}">${index + 1}</div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          }),
          title: pin.label,
          keyboard: true,
          alt: pin.label,
        })
        .on("click", () => onSelectRef.current(pin.id));
      marker.addTo(layer.current);
    });

    if (pins.length) {
      const bounds = leaflet.latLngBounds(pins.map((p) => [p.lat, p.lon] as [number, number]));
      instance.fitBounds(bounds.pad(0.15), { maxZoom: 16, animate: false });
    } else {
      instance.setView([center.lat, center.lon], 14);
    }
  }, [pins, activeId, center.lat, center.lon, ready]);

  return <div ref={holder} className="map-canvas" role="application" aria-label="Map of results" />;
}
