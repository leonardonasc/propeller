"use client";

import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useLandingSession } from "./landing-session";

export default function LandingStartButton({
  variant = "primary",
  intent = "start",
}: {
  variant?: "primary" | "outline" | "hero";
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
  const className = variant === "hero"
    ? "app-button button-hero-primary group inline-flex h-12 w-full items-center justify-center gap-2 px-5 sm:w-auto"
    : variant === "outline"
      ? "app-button button-secondary group inline-flex h-12 w-full items-center justify-center gap-2 px-5"
      : "app-button button-primary group inline-flex h-12 w-full items-center justify-center gap-2 px-5 sm:w-auto";
  return <button
    type="button"
    onClick={isPlanStatus ? undefined : start}
    disabled={isPending || isPlanStatus}
    aria-disabled={isPlanStatus}
    className={className}
  >
    {label}
    {!isPlanStatus && (variant === "hero"
      ? <ArrowUpRight size={16} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      : <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />)}
  </button>;
}
