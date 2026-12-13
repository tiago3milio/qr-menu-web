import { useEffect, useState } from "react";

export const resendWaitSeconds = 30;

export function useResendWait(initial = 0) {
  const [wait, setWait] = useState(initial);
  const active = wait > 0;

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      setWait((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [active]);

  return {
    wait,
    start() {
      setWait(resendWaitSeconds);
    },
  };
}
