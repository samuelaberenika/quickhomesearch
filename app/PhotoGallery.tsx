"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * The photos, on the page — no trip to another site to look at them.
 *
 * A shadcn Dialog, so the trapping of focus, the Escape key, the scroll lock and the
 * aria wiring are Radix's rather than ours; what is left here is the part Radix cannot
 * know — the arrows, F for fullscreen, and the strip.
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
      // Escape is Radix's (it closes the dialog); in fullscreen the browser takes it first.
      if (event.key === "ArrowRight") onIndex((index + 1) % photos.length);
      if (event.key === "ArrowLeft") onIndex((index - 1 + photos.length) % photos.length);
      if (event.key.toLowerCase() === "f") toggleFull();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [index, photos.length, onIndex, toggleFull]);

  // Leaving fullscreen by any route should leave the gallery open and visible.
  useEffect(() => {
    return () => {
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        ref={root}
        showCloseButton={false}
        aria-describedby={undefined}
        className={`gallery${cinema ? " is-cinema" : ""}`}
      >
        <DialogTitle className="sr-only">Photos of {title}</DialogTitle>
        <DialogDescription className="sr-only">
          Photo {index + 1} of {photos.length}
        </DialogDescription>

        <div className="gallery-tools">
          <Button
            type="button"
            className="gallery-tool"
            onClick={toggleFull}
            aria-pressed={big}
            title={big ? "Leave fullscreen (F)" : "Fullscreen (F)"}
          >
            {big ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            <span>{big ? "Exit fullscreen" : "Fullscreen"}</span>
          </Button>
          <Button type="button" className="gallery-tool" onClick={onClose} title="Close (Esc)">
            <X size={16} />
            <span>Close</span>
          </Button>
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

        <Button
          type="button"
          className="gallery-nav gallery-prev"
          aria-label="Previous photo"
          onClick={() => onIndex((index - 1 + photos.length) % photos.length)}
        >
          ‹
        </Button>
        <Button
          type="button"
          className="gallery-nav gallery-next"
          aria-label="Next photo"
          onClick={() => onIndex((index + 1) % photos.length)}
        >
          ›
        </Button>

        <div className="gallery-strip" role="tablist" aria-label="Photos">
          {photos.map((photo, i) => (
            <Button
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
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
