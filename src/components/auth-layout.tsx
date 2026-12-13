import Link from "next/link";
import { Fraunces, Outfit } from "next/font/google";

const display = Fraunces({ subsets: ["latin"], variable: "--font-display" });
const sans = Outfit({ subsets: ["latin"], variable: "--font-marketing" });

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${display.variable} ${sans.variable}`}>
      <main className="auth">
        <div className="auth-top">
          <Link href="/" className="auth-back">
            ← Voltar ao início
          </Link>
        </div>
        <div className="auth-stage">{children}</div>
      </main>
    </div>
  );
}
