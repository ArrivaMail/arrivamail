"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Checks for new email every 10 seconds while the page is in view. */
export function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => document.visibilityState === "visible" && router.refresh(), 10_000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
