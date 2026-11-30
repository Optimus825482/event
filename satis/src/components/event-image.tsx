"use client";

import { useEffect, useRef, useState } from "react";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const VIDEO_EXTENSION = ".webm";

/**
 * Görsel; yüklenemezse yedeğe düşer. `stillSrc` verilirse `src` hareketli kabul edilir: azaltılmış hareket
 * tercihinde tarayıcı JS'siz olarak `<picture>` kaynağından sabit görseli seçer. Hareketli görsel
 * yüklenemezse önce sabit görsele, o da yüklenemezse yedeğe düşülür.
 *
 * `src` WebM ise (yalnızca hero) sessiz, döngülü `<video>` çizilir; `stillSrc` poster olur. Video normalde
 * otomatik oynar; azaltılmış hareket tercihinde ise `stillSrc` varsa video yerine sabit görsel çizilir
 * (`stillSrc` yoksa video yine oynar). Sekme gizlenince video duraklar, görünür olunca devam eder.
 */
export function EventImage({
  src,
  stillSrc,
  alt,
  fallback,
  className,
  priority,
}: {
  src: string | null;
  stillSrc?: string | null;
  alt: string;
  fallback: React.ReactNode;
  className?: string;
  priority?: boolean;
}): React.JSX.Element {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const [reducedMotion, setReducedMotion] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const isVideo = src !== null && src.endsWith(VIDEO_EXTENSION);
  const motionOk = src !== null && !failed.includes(src);
  const still = stillSrc && !failed.includes(stillSrc) ? stillSrc : null;
  const current = motionOk ? src : still;
  const showVideo = current === src && isVideo && !(reducedMotion && stillSrc);

  const markFailed = (path: string) => setFailed((prev) => (prev.includes(path) ? prev : [...prev, path]));

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(REDUCED_MOTION);
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const el = imgRef.current;
    if (current && el && el.complete && el.naturalWidth === 0) {
      setFailed((prev) => (prev.includes(current) ? prev : [...prev, current]));
    }
  }, [current]);

  useEffect(() => {
    const v = videoRef.current;
    if (!showVideo || current === null || !v || typeof v.play !== "function") return;
    v.defaultMuted = true;
    v.muted = true;
    const sync = () => {
      if (document.visibilityState === "hidden") {
        v.pause();
        return;
      }
      const p = v.play();
      if (p && typeof p.catch === "function") void p.catch(() => undefined);
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [current, showVideo]);

  if (current === null) {
    return <>{fallback}</>;
  }

  if (current === src && isVideo) {
    if (reducedMotion && stillSrc) {
      return still ? (
        // eslint-disable-next-line @next/next/no-img-element -- azaltılmış harekette sabit kapak; video oynatılmaz
        <img
          src={still}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          fetchPriority={priority ? "high" : undefined}
          className={className}
          onError={() => markFailed(still)}
        />
      ) : (
        <>{fallback}</>
      );
    }
    return (
      <video
        ref={videoRef}
        key={current}
        src={current}
        poster={still ?? undefined}
        aria-label={alt}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        className={className}
        onError={() => markFailed(current)}
      />
    );
  }

  const img = (
    // eslint-disable-next-line @next/next/no-img-element -- /api/gorsel vekil rotası; hareketli WebP optimize edilmemeli
    <img
      ref={imgRef}
      src={current}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
      className={className}
      onError={() => markFailed(current)}
    />
  );

  if (current === src && still) {
    return (
      <picture className="contents">
        <source media={REDUCED_MOTION} srcSet={still} />
        {img}
      </picture>
    );
  }
  return img;
}
