import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { QueryProvider } from "@/components/query-provider";
import { Toaster } from "@/components/ui/sonner";
import { siteUrl } from "@/lib/site";
import { ToastViewport } from "@/lib/toast";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const description = "O cliente lê a ementa no telemóvel. O pedido aparece na cozinha. O estabelecimento fica na tua área.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: {
    default: "QR Menu",
    template: "%s · QR Menu",
  },
  description,
  openGraph: {
    title: "QR Menu",
    description,
    locale: "pt_PT",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full bg-[#070b14] text-slate-100">
        <QueryProvider>
          {children}
          <Toaster />
          <ToastViewport />
        </QueryProvider>
      </body>
    </html>
  );
}
