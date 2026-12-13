import Link from "next/link";
import type { ReactNode } from "react";

export function AuthCard({
  title,
  lead,
  wide = false,
  badge,
  headerAction,
  children,
}: {
  title: string;
  lead?: string;
  wide?: boolean;
  badge?: string;
  headerAction?: ReactNode;
  children: React.ReactNode;
}) {
  const intro = (
    <>
      {badge ? (
        <p className="auth-badge">{badge}</p>
      ) : (
        <Link href="/" className="auth-kicker">
          QR Menu
        </Link>
      )}
      <h1 className="display auth-title">{title}</h1>
      {lead ? <p className="auth-lead">{lead}</p> : null}
    </>
  );

  return (
    <section className={wide ? "auth-card auth-card-wide" : "auth-card"}>
      {headerAction ? (
        <div className="auth-card-head">
          <div className="auth-card-intro">{intro}</div>
          <div className="auth-card-action">{headerAction}</div>
        </div>
      ) : (
        intro
      )}
      <div className="auth-body">{children}</div>
    </section>
  );
}
