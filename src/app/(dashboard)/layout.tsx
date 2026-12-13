import type { Metadata } from "next";
import { Fraunces, Outfit } from "next/font/google";
import { Suspense } from "react";
import { ImpersonationBanner } from "@/components/impersonation-banner";
import { SessionGate } from "@/components/session-gate";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display" });
const sans = Outfit({ subsets: ["latin"], variable: "--font-marketing" });

export const metadata: Metadata = {
  title: "Área do restaurante",
  robots: { index: false, follow: false },
};

export const instant = false;

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${display.variable} ${sans.variable} min-h-screen`}>
      <Suspense fallback={<div className="grid min-h-screen place-items-center text-sm text-[var(--ink-soft)]">A abrir…</div>}>
        <SessionGate>
          <ImpersonationBanner />
          {children}
        </SessionGate>
      </Suspense>
    </div>
  );
}
