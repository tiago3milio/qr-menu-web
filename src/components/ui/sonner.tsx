"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from "lucide-react";

export function Toaster({ ...props }: ToasterProps) {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      position="bottom-right"
      closeButton
      duration={3800}
      icons={{
        success: <CircleCheckIcon className="size-4 text-emerald-700" />,
        info: <InfoIcon className="size-4 text-[#1f3d32]" />,
        warning: <TriangleAlertIcon className="size-4 text-amber-700" />,
        error: <OctagonXIcon className="size-4 text-rose-700" />,
        loading: <Loader2Icon className="size-4 animate-spin text-[#1f3d32]" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-2xl !border !border-[rgba(31,61,50,0.16)] !bg-[#faf7f2] !text-[#122b22] !shadow-[0_14px_34px_rgba(18,43,34,0.16)] !px-4 !py-3 !text-sm !font-medium",
          title: "!text-[#122b22] !font-medium",
          description: "!text-[#3d5246] !text-xs",
          closeButton:
            "!border !border-[rgba(31,61,50,0.14)] !bg-white !text-[#3d5246] hover:!bg-[#f5f0e6] hover:!text-[#122b22]",
          success: "!border-l-4 !border-l-emerald-600",
          error: "!border-l-4 !border-l-rose-600",
          info: "!border-l-4 !border-l-[#1f3d32]",
          warning: "!border-l-4 !border-l-amber-500",
        },
      }}
      {...props}
    />
  );
}
