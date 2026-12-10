import { Loader2 } from "lucide-react";

export function SubmitLabel({
  loading,
  idle,
  busy,
}: {
  loading: boolean;
  idle: string;
  busy: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {loading ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
      {loading ? busy : idle}
    </span>
  );
}
