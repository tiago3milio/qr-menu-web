"use client";

import { useState, type ReactNode } from "react";
import { Store } from "lucide-react";
import { resolveLogoUrl } from "@/lib/logo-url";

const sizeClass = {
  xs: "size-8 text-xs",
  sm: "size-9 text-xs",
  md: "size-10 text-sm",
  lg: "size-12 text-base",
  xl: "size-16 text-xl",
} as const;

export function EstablishmentLogo({
  name,
  logoUrl,
  size = "md",
  className = "",
  rounded = "lg",
  primaryColor,
  tone = "light",
  fallbackIcon,
}: {
  name: string;
  logoUrl?: string | null;
  size?: keyof typeof sizeClass;
  className?: string;
  rounded?: "lg" | "xl" | "full";
  primaryColor?: string | null;
  tone?: "light" | "dark";
  fallbackIcon?: ReactNode;
}) {
  const src = resolveLogoUrl(logoUrl);
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const broken = Boolean(src && brokenSrc === src);

  const roundClass = rounded === "full" ? "rounded-full" : rounded === "xl" ? "rounded-xl" : "rounded-lg";
  const initial = name.trim().charAt(0).toUpperCase() || "R";
  const forest = primaryColor && /^#[0-9a-fA-F]{6}$/.test(primaryColor) ? primaryColor : "#1f3d32";
  const fallbackBg =
    tone === "dark"
      ? "bg-[rgba(244,247,242,0.12)] text-[#f4f7f2]"
      : "bg-[rgba(31,61,50,0.08)] text-[var(--forest,#1f3d32)]";
  const label = name.trim() ? `Logótipo de ${name.trim()}` : "Logótipo do estabelecimento";

  if (src && !broken) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={label}
        loading="lazy"
        decoding="async"
        onError={() => setBrokenSrc(src)}
        className={`${sizeClass[size]} ${roundClass} shrink-0 object-cover ${className}`}
        style={tone === "light" ? { backgroundColor: `${forest}14` } : undefined}
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={label}
      className={`${sizeClass[size]} ${roundClass} flex shrink-0 items-center justify-center font-semibold ${fallbackBg} ${className}`}
      style={tone === "light" && forest ? { color: forest, backgroundColor: `${forest}14` } : undefined}
    >
      {fallbackIcon ?? (name.trim() ? initial : <Store className="size-[45%]" aria-hidden />)}
    </div>
  );
}