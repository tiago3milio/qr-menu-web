export function ResetPasswordCard({
  title,
  lead,
  children,
}: {
  title: string;
  lead: string;
  children: React.ReactNode;
}) {
  return (
    <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#12261e] p-7 shadow-2xl shadow-black/30">
      <p className="text-xs tracking-[0.18em] text-emerald-300 uppercase">QR Menu</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm leading-6 text-slate-300">{lead}</p>
      <div className="mt-6">{children}</div>
    </div>
  );
}
