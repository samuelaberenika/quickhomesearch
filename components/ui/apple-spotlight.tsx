"use client";

import { cn } from "@/lib/utils";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, Loader2, Search } from "lucide-react";
import React, { useCallback, useEffect, useRef, useState } from "react";

/**
 * Apple-style spotlight (command palette), from the shadcn registry component
 * `apple-spotlight`. Kept structurally as supplied — the SVG blob filter, the
 * spring opening, the hover-revealed shortcuts, the animated placeholder — but
 * data-driven: the results come from `search()` instead of a hardcoded list, and
 * an item either runs `onSelect()` or opens `link`.
 */

export type SpotlightItem = {
  id: string;
  label: string;
  description: string;
  icon?: React.ReactNode;
  onSelect?: () => void;
  link?: string;
};

export type SpotlightShortcut = {
  label: string;
  icon: React.ReactNode;
  onSelect?: () => void;
  link?: string;
};

const SVGFilter = () => {
  return (
    <svg width="0" height="0">
      <filter id="blob">
        <feGaussianBlur stdDeviation="10" in="SourceGraphic" />
        <feColorMatrix
          values="
      1 0 0 0 0
      0 1 0 0 0
      0 0 1 0 0
      0 0 0 18 -9
    "
          result="blob"
        />
        <feBlend in="SourceGraphic" in2="blob" />
      </filter>
    </svg>
  );
};

/** An item is a button when it acts, a link when it goes somewhere. */
function Actuator({
  onSelect,
  link,
  className,
  children,
}: {
  onSelect?: () => void;
  link?: string;
  className?: string;
  children: React.ReactNode;
}) {
  // NOTE: this app does not load Tailwind Preflight (it would rewrite the site's own
  // hand-written CSS), so the browser's default button chrome is stripped here.
  const base = "appearance-none border-0 bg-transparent p-0 m-0";
  if (link) {
    return (
      <a href={link} target="_blank" rel="noopener noreferrer" className={cn(base, className)}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" onClick={onSelect} className={cn(base, "text-left", className)}>
      {children}
    </button>
  );
}

const ShortcutButton = ({ icon, onSelect, link }: SpotlightShortcut) => {
  return (
    <Actuator onSelect={onSelect} link={link}>
      <div className="rounded-full cursor-pointer hover:shadow-lg opacity-30 hover:opacity-100 transition-[opacity,shadow] duration-200">
        <div className="size-16 aspect-square flex items-center justify-center">{icon}</div>
      </div>
    </Actuator>
  );
};

const SpotlightPlaceholder = ({ text, className }: { text: string; className?: string }) => {
  return (
    <motion.div
      layout
      className={cn("absolute text-gray-500 flex items-center pointer-events-none z-10", className)}
    >
      <AnimatePresence mode="popLayout">
        <motion.p
          layoutId={`placeholder-${text}`}
          key={`placeholder-${text}`}
          initial={{ opacity: 0, y: 10, filter: "blur(5px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -10, filter: "blur(5px)" }}
          transition={{ duration: 0.2, ease: "easeOut" }}
        >
          {text}
        </motion.p>
      </AnimatePresence>
    </motion.div>
  );
};

const SpotlightInput = ({
  placeholder,
  hidePlaceholder,
  value,
  onChange,
  placeholderClassName,
  busy,
}: {
  placeholder: string;
  hidePlaceholder: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholderClassName?: string;
  busy?: boolean;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className="flex items-center w-full justify-start gap-2 px-6 h-16">
      <motion.div layoutId="search-icon" className="text-neutral-500">
        {busy ? <Loader2 className="animate-spin" /> : <Search />}
      </motion.div>
      <div className="flex-1 relative text-2xl">
        {!hidePlaceholder && (
          <SpotlightPlaceholder text={placeholder} className={placeholderClassName} />
        )}

        <motion.input
          ref={inputRef}
          layout="position"
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent outline-none ring-none border-0 p-0 m-0"
          autoComplete="off"
          spellCheck={false}
        />
      </div>
    </div>
  );
};

const SearchResultCard = ({
  icon,
  label,
  description,
  onSelect,
  link,
  isLast,
}: SpotlightItem & { isLast: boolean }) => {
  return (
    <Actuator onSelect={onSelect} link={link} className="overflow-hidden w-full group/card block">
      <div
        className={cn(
          "flex items-center text-black justify-start hover:bg-white gap-3 py-2 px-2 rounded-xl hover:shadow-md w-full",
          isLast && "rounded-b-3xl",
        )}
      >
        <div className="size-8 [&_svg]:stroke-[1.5] [&_svg]:size-6 aspect-square flex items-center justify-center text-neutral-500">
          {icon}
        </div>
        <div className="flex flex-col">
          <p className="font-medium">{label}</p>
          <p className="text-xs opacity-50">{description}</p>
        </div>
        <div className="flex-1 flex items-center justify-end opacity-0 group-hover/card:opacity-100 transition-opacity duration-200">
          <ChevronRight className="size-6" />
        </div>
      </div>
    </Actuator>
  );
};

const SearchResultsContainer = ({
  searchResults,
  onHover,
}: {
  searchResults: SpotlightItem[];
  onHover: (index: number | null) => void;
}) => {
  return (
    <motion.div
      layout
      onMouseLeave={() => onHover(null)}
      className="px-2 border-t flex flex-col bg-neutral-100 max-h-96 overflow-y-auto w-full py-2"
    >
      {searchResults.map((result, index) => {
        return (
          <motion.div
            key={`search-result-${result.id}`}
            onMouseEnter={() => onHover(index)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              delay: index * 0.05,
              duration: 0.2,
              ease: "easeOut",
            }}
          >
            <SearchResultCard
              {...result}
              isLast={index === searchResults.length - 1}
            />
          </motion.div>
        );
      })}
    </motion.div>
  );
};

export interface AppleSpotlightProps {
  shortcuts?: SpotlightShortcut[];
  isOpen?: boolean;
  handleClose?: () => void;
  placeholder?: string;
  /** Returns the results for a query. Called on a short debounce. */
  search?: (query: string) => Promise<SpotlightItem[]>;
}

export const AppleSpotlight = ({
  shortcuts = [],
  isOpen = true,
  handleClose = () => {},
  placeholder = "Search",
  search,
}: AppleSpotlightProps) => {
  const [hovered, setHovered] = useState(false);
  const [hoveredSearchResult, setHoveredSearchResult] = useState<number | null>(null);
  const [hoveredShortcut, setHoveredShortcut] = useState<number | null>(null);
  const [searchValue, setSearchValue] = useState("");
  const [results, setResults] = useState<SpotlightItem[]>([]);
  const [busy, setBusy] = useState(false);

  const reset = useCallback(() => {
    setSearchValue("");
    setResults([]);
    setHovered(false);
    setHoveredSearchResult(null);
    setHoveredShortcut(null);
  }, []);

  const close = useCallback(() => {
    reset();
    handleClose();
  }, [handleClose, reset]);

  // Debounced query, aborted on the next keystroke.
  useEffect(() => {
    if (!isOpen || !search) return;
    const q = searchValue.trim();
    if (!q) {
      setResults([]);
      setBusy(false);
      return;
    }
    setBusy(true);
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      search(q)
        .then((found) => {
          if (!controller.signal.aborted) setResults(found);
        })
        .catch(() => undefined)
        .finally(() => {
          if (!controller.signal.aborted) setBusy(false);
        });
    }, 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [searchValue, search, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [isOpen, close]);

  return (
    <AnimatePresence mode="wait">
      {isOpen && (
        <motion.div
          initial={{
            opacity: 0,
            filter: "blur(20px) url(#blob)",
            scaleX: 1.3,
            scaleY: 1.1,
            y: -10,
          }}
          animate={{
            opacity: 1,
            filter: "blur(0px) url(#blob)",
            scaleX: 1,
            scaleY: 1,
            y: 0,
          }}
          exit={{
            opacity: 0,
            filter: "blur(20px) url(#blob)",
            scaleX: 1.3,
            scaleY: 1.1,
            y: 10,
          }}
          transition={{
            stiffness: 550,
            damping: 50,
            type: "spring",
          }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center"
          onClick={close}
        >
          <div className="absolute inset-0 bg-black/40" aria-hidden />
          <SVGFilter />

          <div
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => {
              setHovered(false);
              setHoveredShortcut(null);
            }}
            onClick={(e) => e.stopPropagation()}
            style={{ filter: "url(#blob)" }}
            className={cn(
              "w-full flex items-center justify-end gap-4 z-20 group",
              "[&>div]:bg-neutral-100 [&>div]:text-black [&>div]:rounded-full [&>div]:backdrop-blur-xl",
              "[&_svg]:size-7 [&_svg]:stroke-[1.4]",
              "max-w-3xl px-4",
            )}
          >
            <AnimatePresence mode="popLayout">
              <motion.div
                layoutId="search-input-container"
                transition={{
                  layout: {
                    duration: 0.5,
                    type: "spring",
                    bounce: 0.2,
                  },
                }}
                style={{
                  borderRadius: "30px",
                }}
                className="h-full flex-1 min-w-0 flex flex-col items-center justify-start z-10 relative shadow-lg overflow-hidden border"
              >
                <SpotlightInput
                  placeholder={
                    hoveredShortcut !== null
                      ? shortcuts[hoveredShortcut].label
                      : hoveredSearchResult !== null
                        ? results[hoveredSearchResult]?.label ?? placeholder
                        : placeholder
                  }
                  placeholderClassName={
                    hoveredSearchResult !== null ? "text-black bg-white" : "text-gray-500"
                  }
                  hidePlaceholder={!(hoveredSearchResult !== null || !searchValue)}
                  value={searchValue}
                  onChange={setSearchValue}
                  busy={busy}
                />

                {searchValue.trim() && (
                  <SearchResultsContainer
                    searchResults={results}
                    onHover={setHoveredSearchResult}
                  />
                )}
              </motion.div>
              {hovered &&
                !searchValue &&
                shortcuts.map((shortcut, index) => (
                  <motion.div
                    key={`shortcut-${index}`}
                    onMouseEnter={() => setHoveredShortcut(index)}
                    layout
                    initial={{ scale: 0.7, x: -1 * (64 * (index + 1)) }}
                    animate={{ scale: 1, x: 0 }}
                    exit={{
                      scale: 0.7,
                      x:
                        1 *
                        (16 * (shortcuts.length - index - 1) + 64 * (shortcuts.length - index - 1)),
                    }}
                    transition={{
                      duration: 0.8,
                      type: "spring",
                      bounce: 0.2,
                      delay: index * 0.05,
                    }}
                    className="rounded-full cursor-pointer shrink-0 max-sm:hidden"
                  >
                    <ShortcutButton {...shortcut} />
                  </motion.div>
                ))}
            </AnimatePresence>
          </div>

          <p className="z-20 mt-4 text-xs text-white/60">Esc closes</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export { SVGFilter };
