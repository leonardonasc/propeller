"use client";

import { ArrowRight } from "lucide-react";
import { useLandingSession } from "./landing-session";

export default function LandingStartButton({
  variant = "primary",
  intent = "start",
}: {
  variant?: "primary" | "outline";
  intent?: "start" | "free-plan";
}) {
  const { session, isPending, start } = useLandingSession();
  const isPlanStatus = intent === "free-plan" && Boolean(session);
  const label = isPlanStatus
    ? session?.user.plan === "premium"
      ? "Plano base"
      : "Plano atual"
    : session
      ? "Abrir dashboard"
      : "Comece gratuitamente";
  const className = variant === "outline"
    ? "group inline-flex h-12 w-full items-center justify-center gap-2 rounded-md border border-border text-sm font-semibold text-foreground transition-colors hover:border-muted-foreground hover:bg-card disabled:opacity-60"
    : "group inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary/90 disabled:opacity-60 sm:w-auto";
  return <button
    type="button"
    onClick={isPlanStatus ? undefined : start}
    disabled={isPending || isPlanStatus}
    aria-disabled={isPlanStatus}
    className={className}
  >
    {label}
    {!isPlanStatus && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
  </button>;
}
