"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { suggest, type Suggestion } from "../lib/suggest";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onPick: (picked: Suggestion) => void;
};

/**
 * Photon is a free, key-less service with no published rate limit, but we keep
 * the debounce, the abort and the "one in flight" rule so a fast typist does
 * not fire a request per keystroke. The list starts from the very first letter,
 * which is why the delay is short.
 */
export default function WhereInput({ value, onChange, onPick }: Props) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [busy, setBusy] = useState(false);
  const listId = useId();
  const inFlight = useRef<AbortController | null>(null);
  const skipNext = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  const runSuggest = useCallback((query: string) => {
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
        /* aborted or offline: keep whatever is shown */
      })
      .finally(() => setBusy(false));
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
    setBusy(true);
    const timer = window.setTimeout(() => void runSuggest(q), 300);
    return () => window.clearTimeout(timer);
  }, [value, runSuggest]);

  useEffect(() => {
    function onDown(event: MouseEvent) {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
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
      event.preventDefault(); // pick the highlighted place instead of submitting
      choose(items[active]);
    } else if (event.key === "Enter") {
      // Submitting: the list must not sit over the results the search is about to show.
      setOpen(false);
      setActive(-1);
    } else if (event.key === "Escape") {
      setOpen(false);
      setActive(-1);
    }
  }

  return (
    <div className="field where" ref={box}>
      <label htmlFor="place">Where</label>
      <input
        id="place"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        onFocus={() => {
          // Coming back to a filled field should show suggestions again.
          if (items.length) setOpen(true);
          else if (value.trim().length >= 1) void runSuggest(value.trim());
        }}
        placeholder="London, Manchester, Birmingham…"
        autoComplete="off"
        spellCheck={false}
        required
      />
      <span className="field-hint">
        {busy ? "Looking for places…" : "Town, postcode or landmark"}
      </span>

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
              <span className="suggest-short">{item.short}</span>
              <span className="suggest-detail">{item.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
