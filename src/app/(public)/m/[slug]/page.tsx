import { Suspense } from "react";
import { CustomerMenu } from "@/components/customer-menu";

export default function PublicMenuPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center bg-white text-sm text-gray-500">A abrir o menu…</div>}>
      <CustomerMenu />
    </Suspense>
  );
}
