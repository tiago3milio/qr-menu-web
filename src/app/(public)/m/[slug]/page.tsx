import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerMenu } from "@/components/customer-menu";

export const metadata: Metadata = {
  title: "Ementa",
  description: "A ementa desta mesa, com preços e pedido no telemóvel.",
  robots: { index: false, follow: false },
};

export default function PublicMenuPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center bg-white text-sm text-gray-500">A abrir o menu…</div>}>
      <CustomerMenu />
    </Suspense>
  );
}
