"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/** Refreshes the current server-rendered dashboard on an interval. */
export function WidgetRefresh({
  seconds,
  children,
}: {
  seconds?: number;
  children: ReactNode;
}) {
  const router = useRouter();
  useEffect(() => {
    if (!seconds || seconds <= 0) return;
    const timer = window.setInterval(() => router.refresh(), seconds * 1000);
    return () => window.clearInterval(timer);
  }, [router, seconds]);
  return <>{children}</>;
}
