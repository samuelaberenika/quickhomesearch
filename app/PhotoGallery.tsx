"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, X } from "lucide-react";

/**
 * The photos, on the page — no trip to another site to look at them.
 * Click outside or press Escape to close; arrow keys move; F goes fullscreen.
 */
export default function PhotoGallery({
  photos,
  thumbs,
  title,
  index,
  onIndex,
  onClose,
}: {
  photos: string[];
  /** Small versions for the strip — the stage's files are far too heavy for thumbnails. */
  thumbs?: string[];
  title: string;
  index: number;
  onIndex: (next: number) => void;
  onClose: () => void;
}) {
  const strip = thumbs ?? photos;
  const root = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  // Where the Fullscreen API is unavailable or refused (an iframe without the
  // permission, older iOS Safari), this fills the viewport with CSS instead.
  const [cinema, setCinema] = useState(false);

  const toggleFull = useCallback(() => {
    const node = root.current;
    if (!node) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
      return;
    }
    const el = node as HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> };
    const request = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el);
    if (!request) {
      setCinema((value) => !value);
      return;
    }
    try {
      Promise.resolve(request()).catch(() => setCinema((value) => !value));
    } catch {
      setCinema((value) => !value);
    }
  }, []);

  const big = full || cinema;

  useEffect(() => {
    function onFullscreenChange() {
      setFull(!!document.fullscreenElement);
    }
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        // In fullscreen the browser takes Escape for itself; it exits, then this fires.
        if (document.fullscreenElement) return;
        onClose();
      }
      if (event.key === "ArrowRight") onIndex((index + 1) % photos.length);
      if (event.key === "ArrowLeft") onIndex((index - 1 + photos.length) % photos.length);
      if (event.key.toLowerCase() === "f") toggleFull();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [index, photos.length, onClose, onIndex, toggleFull]);

  // Leaving fullscreen by any route should leave the gallery open and visible.
  useEffect(() => {
    return () => {
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);

  return (
    <div
      className={`gallery${cinema ? " is-cinema" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Photos of ${title}`}
      ref={root}
    >
      <button type="button" className="gallery-backdrop" aria-label="Close" onClick={onClose} />

      <div className="gallery-tools">
        <button
          type="button"
          className="gallery-tool"
          onClick={toggleFull}
          aria-pressed={big}
          title={big ? "Leave fullscreen (F)" : "Fullscreen (F)"}
        >
          {big ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          <span>{big ? "Exit fullscreen" : "Fullscreen"}</span>
        </button>
        <button type="button" className="gallery-tool" onClick={onClose} title="Close (Esc)">
          <X size={16} />
          <span>Close</span>
        </button>
      </div>

      <figure className="gallery-stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photos[index]}
          alt={`${title} — photo ${index + 1} of ${photos.length}`}
          onDoubleClick={toggleFull}
        />
        <figcaption>
          <strong>{title}</strong>
          <span>
            {index + 1} / {photos.length}
          </span>
        </figcaption>
      </figure>

      <button
        type="button"
        className="gallery-nav gallery-prev"
        aria-label="Previous photo"
        onClick={() => onIndex((index - 1 + photos.length) % photos.length)}
      >
        ‹
      </button>
      <button
        type="button"
        className="gallery-nav gallery-next"
        aria-label="Next photo"
        onClick={() => onIndex((index + 1) % photos.length)}
      >
        ›
      </button>

      <div className="gallery-strip" role="tablist" aria-label="Photos">
        {photos.map((photo, i) => (
          <button
            key={photo}
            type="button"
            role="tab"
            aria-selected={i === index}
            aria-label={`Photo ${i + 1}`}
            className={i === index ? "is-active" : undefined}
            onClick={() => onIndex(i)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={strip[i]} alt="" loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
}
