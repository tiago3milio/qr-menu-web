"use client";

import { useEffect, useRef } from "react";
import { QRCodeCanvas } from "qrcode.react";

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
  onReady,
}: {
  value: string;
  caption: string;
  fgColor?: string | null;
  accentColor?: string | null;
  logoUrl?: string | null;
  onReady?: (dataUrl: string) => void;
}) {
  const fg = qrForeground(fgColor);
  const frame = accentColor && /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : "#10b981";
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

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
  }, [fg, logoUrl, value]);

  return (
    <div className="inline-flex rounded-3xl p-2" style={{ backgroundColor: frame }}>
      <div className="rounded-2xl bg-white p-2">
        <QRCodeCanvas
          ref={canvasRef}
          value={value}
          size={512}
          marginSize={2}
          level="H"
          bgColor="#ffffff"
          fgColor={fg}
          title={caption}
          style={{ width: 208, height: 208 }}
          imageSettings={
            logoUrl
              ? {
                  src: logoUrl,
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
