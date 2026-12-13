"use client";

import { useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { resolveLogoUrl } from "@/lib/logo-url";

const FALLBACK = "#0b1220";

export function qrForeground(color: string | null | undefined) {
  if (!color || !/^#[0-9a-fA-F]{6}$/.test(color)) return FALLBACK;
  const red = Number.parseInt(color.slice(1, 3), 16);
  const green = Number.parseInt(color.slice(3, 5), 16);
  const blue = Number.parseInt(color.slice(5, 7), 16);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  return luminance > 0.55 ? FALLBACK : color;
}

export function QrImage({
  value,
  caption,
  fgColor,
  accentColor,
  logoUrl,
  displaySize = 208,
  onReady,
}: {
  value: string;
  caption: string;
  fgColor?: string | null;
  accentColor?: string | null;
  logoUrl?: string | null;
  displaySize?: number;
  onReady?: (dataUrl: string) => void;
}) {
  const fg = qrForeground(fgColor);
  const frame = accentColor && /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : "#10b981";
  const resolvedLogo = resolveLogoUrl(logoUrl);
  const [loadedLogo, setLoadedLogo] = useState<string | null>(null);
  const embedLogo = resolvedLogo && loadedLogo === resolvedLogo ? resolvedLogo : null;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    if (!resolvedLogo) return;
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      if (!cancelled) setLoadedLogo(resolvedLogo);
    };
    image.onerror = () => {
      if (!cancelled) setLoadedLogo(null);
    };
    image.src = resolvedLogo;
    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
    };
  }, [resolvedLogo]);

  useEffect(() => {
    let cancelled = false;
    const publish = () => {
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;
      try {
        onReadyRef.current?.(canvas.toDataURL("image/png"));
      } catch {
        onReadyRef.current?.("");
      }
    };
    const first = window.requestAnimationFrame(publish);
    const later = window.setTimeout(publish, 400);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(first);
      window.clearTimeout(later);
    };
  }, [fg, embedLogo, value]);

  const compact = displaySize < 170;

  return (
    <div
      className={`inline-flex ${compact ? "rounded-2xl p-1.5" : "rounded-3xl p-2"}`}
      style={{ backgroundColor: frame }}
    >
      <div className={`${compact ? "rounded-xl p-1.5" : "rounded-2xl p-2"} bg-white`}>
        <QRCodeCanvas
          ref={canvasRef}
          value={value}
          size={512}
          marginSize={2}
          level="H"
          bgColor="#ffffff"
          fgColor={fg}
          title={caption}
          style={{ width: displaySize, height: displaySize }}
          imageSettings={
            embedLogo
              ? {
                  src: embedLogo,
                  height: 96,
                  width: 96,
                  excavate: true,
                  crossOrigin: "anonymous",
                }
              : undefined
          }
        />
      </div>
    </div>
  );
}