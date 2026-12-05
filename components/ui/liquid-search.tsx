"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Loader2, MapPin, Search } from "lucide-react";
import { suggest, type Suggestion } from "../../lib/suggest";
import { Button } from "@/components/ui/button";

/**
 * The site's one search box.
 *
 * This replaces both the old "Where" field and the Spotlight command palette: the
 * palette was a modal overlay, which hid the results behind it and left its animated
 * placeholder stuck below the bar. This is a plain, always-visible field in the page
 * flow — no layout animation, so nothing can stick — with the type-ahead list as a
 * glass panel beneath it.
 *
 * The result list is the Photon type-ahead, which fires from the first letter and
 * carries coordinates, so choosing a suggestion skips the geocode entirely.
 */
export default function LiquidSearch({
  value,
  onChange,
  onPick,
  busy = false,
  towns = [],
  onTown,
}: {
  value: string;
  onChange: (value: string) => void;
  onPick: (picked: Suggestion) => void;
  busy?: boolean;
  towns?: string[];
  onTown?: (town: string) => void;
}) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [looking, setLooking] = useState(false);
  const listId = useId();
  const inFlight = useRef<AbortController | null>(null);
  const skipNext = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const run = useCallback((query: string) => {
    inFlight.current?.abort();
    const controller = new AbortController();
    inFlight.current = controller;
    return suggest(query, controller.signal)
      .then((found) => {
        setItems(found);
        setOpen(found.length > 0);
        setActive(-1);
      })
      .catch(() => {
        /* aborted or offline: leave what is shown */
      })
      .finally(() => setLooking(false));
  }, []);

  useEffect(() => {
    if (skipNext.current) {
      skipNext.current = false;
      return;
    }
    const q = value.trim();
    if (q.length < 1) {
      setItems([]);
      setOpen(false);
      return;
    }
    setLooking(true);
    const timer = window.setTimeout(() => void run(q), 300);
    return () => window.clearTimeout(timer);
  }, [value, run]);

  useEffect(() => {
    function onDown(event: MouseEvent) {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  // ⌘K / Ctrl+K / "/" put the cursor in the box — it is always on screen now.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") || (event.key === "/" && !typing)) {
        event.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function choose(item: Suggestion) {
    skipNext.current = true;
    onChange(item.short);
    onPick(item);
    setOpen(false);
    setItems([]);
    setActive(-1);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open && items.length) setOpen(true);
      setActive((i) => (i + 1) % Math.max(1, items.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (event.key === "Enter" && open && active >= 0) {
      event.preventDefault(); // choose the highlighted place instead of submitting
      choose(items[active]);
    } else if (event.key === "Enter") {
      setOpen(false); // submit: the list must not sit over the results
      setActive(-1);
    } else if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div className="hero">
      <div className="liquid-bar" ref={box}>
        <span className="liquid-icon" aria-hidden>
          {busy || looking ? <Loader2 className="spin" size={22} /> : <Search size={22} />}
        </span>

        <input
          ref={input}
          id="place"
          className="liquid-input"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          aria-label="Where do you want to stay?"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => setOpen(false)}
          onFocus={() => {
            if (items.length) setOpen(true);
            else if (value.trim().length >= 1) void run(value.trim());
          }}
          placeholder="Where to? A town, postcode or landmark…"
          autoComplete="off"
          spellCheck={false}
          required
        />

        <Button className="btn btn-search" type="submit" disabled={busy}>
          {busy ? "Searching…" : "Search"}
        </Button>

        {open && items.length > 0 && (
          <ul className="suggest" id={listId} role="listbox" aria-label="Place suggestions">
            {items.map((item, index) => (
              <li
                key={item.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? "is-active" : undefined}
                onMouseEnter={() => setActive(index)}
                onMouseDown={(e) => {
                  e.preventDefault(); // keep focus in the input
                  choose(item);
                }}
              >
                <MapPin size={16} aria-hidden />
                <span className="suggest-short">{item.short}</span>
                <span className="suggest-detail">{item.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {towns.length > 0 && (
        <div className="town-chips">
          <span className="town-label">Popular right now</span>
          {towns.map((town) => (
            <Button
              key={town}
              type="button"
              className="chip"
              onClick={() => onTown?.(town)}
            >
              {town}
            </Button>
          ))}
          <span className="town-hint">
            or press <kbd>⌘K</kbd>
          </span>
        </div>
      )}
    </div>
  );
}
