import Link from "next/link";

export function AuthCard({
  title,
  lead,
  wide = false,
  children,
}: {
  title: string;
  lead?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={wide ? "auth-card auth-card-wide" : "auth-card"}>
      <Link href="/" className="auth-kicker">
        QR Menu
      </Link>
      <h1 className="display auth-title">{title}</h1>
      {lead ? <p className="auth-lead">{lead}</p> : null}
      <div className="auth-body">{children}</div>
    </section>
  );
}
