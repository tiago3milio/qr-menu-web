"use client";

import type { ReactNode } from "react";
import { MoreVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const actionTone = {
  sky: "text-sky-200 data-[highlighted]:bg-sky-500/15 data-[highlighted]:text-sky-100",
  slate: "text-slate-100 data-[highlighted]:bg-white/10 data-[highlighted]:text-slate-50",
  emerald: "text-emerald-200 data-[highlighted]:bg-emerald-500/15 data-[highlighted]:text-emerald-100",
  amber: "text-amber-100 data-[highlighted]:bg-amber-500/15 data-[highlighted]:text-amber-50",
  violet: "text-violet-100 data-[highlighted]:bg-violet-500/15 data-[highlighted]:text-violet-50",
  rose: "text-rose-200 data-[highlighted]:bg-rose-500/15 data-[highlighted]:text-rose-100",
} as const;

export function MenuAction({
  tone,
  disabled,
  onClick,
  children,
}: {
  tone: keyof typeof actionTone;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <DropdownMenuItem
      disabled={disabled}
      variant={tone === "rose" ? "destructive" : "default"}
      className={`cursor-pointer focus:bg-transparent focus:text-inherit ${actionTone[tone]}`}
      onSelect={() => onClick()}
    >
      {children}
    </DropdownMenuItem>
  );
}

export function MenuDivider() {
  return <DropdownMenuSeparator className="bg-white/10" />;
}

export function RowMenu({ busy = false, children }: { busy?: boolean; children: ReactNode }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          disabled={busy}
          aria-label="Mostrar opções"
          className="text-slate-400 hover:bg-white/5 hover:text-slate-100"
        >
          {busy ? (
            <span className="size-3.5 animate-spin rounded-full border border-slate-400 border-t-transparent" aria-hidden />
          ) : (
            <MoreVertical className="size-4" />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-48 border-white/10 bg-[#162033] p-1.5 text-slate-100 shadow-xl ring-1 ring-white/10"
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
