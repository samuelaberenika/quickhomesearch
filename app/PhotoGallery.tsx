"use client";

import { useEffect } from "react";

/**
 * The photos, on the page — no trip to another site to look at them.
 * Click outside or press Escape to close; arrow keys move.
 */
export default function PhotoGallery({
  photos,
  title,
  index,
  onIndex,
  onClose,
}: {
  photos: string[];
  title: string;
  index: number;
  onIndex: (next: number) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") onIndex((index + 1) % photos.length);
      if (event.key === "ArrowLeft") onIndex((index - 1 + photos.length) % photos.length);
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [index, photos.length, onClose, onIndex]);

  return (
    <div className="gallery" role="dialog" aria-modal="true" aria-label={`Photos of ${title}`}>
      <button type="button" className="gallery-backdrop" aria-label="Close" onClick={onClose} />
      <figure className="gallery-stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photos[index]} alt={`${title} — photo ${index + 1} of ${photos.length}`} />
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
            <img src={photo} alt="" loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
}
