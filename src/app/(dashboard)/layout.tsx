import { Suspense } from "react";
import { ImpersonationBanner } from "@/components/impersonation-banner";
import { SessionGate } from "@/components/session-gate";

export const instant = false;

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dark min-h-screen">
      <Suspense fallback={<div className="grid min-h-screen place-items-center text-sm text-slate-400">A abrir…</div>}>
        <SessionGate>
          <ImpersonationBanner />
          {children}
        </SessionGate>
      </Suspense>
    </div>
  );
}
