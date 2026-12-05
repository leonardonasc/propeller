"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, X } from "lucide-react";
import PropellerIcon from "../propeller-icon";
import { useLandingSession } from "./landing-session";

const navigation = [
  { label: "Produto", href: "/#produto" },
  { label: "Funcionalidades", href: "/#funcionalidades" },
  { label: "Planos", href: "/#precos" },
];

export default function LandingNav() {
  const { session, isPending, start } = useLandingSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileMenuOpen]);

  const startLabel = session ? "Abrir produto" : "Começar gratuitamente";

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background">
      <nav
        aria-label="Navegação principal"
        className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-10"
      >
        <Link href="/" className="flex items-center gap-2.5 text-foreground">
          <span className="grid size-8 place-items-center rounded-sm bg-primary text-white">
            <PropellerIcon size={17} />
          </span>
          <span className="text-[15px] font-semibold tracking-[-0.04em]">Propeller</span>
        </Link>

        <div className="hidden items-center gap-8 md:flex">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-[13px] text-muted-foreground transition-colors hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </div>

        <div className="hidden items-center gap-5 md:flex">
          {!session && (
            <button
              type="button"
              onClick={start}
              className="text-[13px] text-muted-foreground transition-colors hover:text-foreground"
            >
              Entrar
            </button>
          )}
          <button
            type="button"
            onClick={start}
            disabled={isPending}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-[13px] font-semibold text-white transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5F4EF] disabled:opacity-60"
          >
            {startLabel}
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((open) => !open)}
          className="grid size-10 place-items-center rounded-md text-foreground transition-colors hover:bg-card md:hidden"
          aria-label={mobileMenuOpen ? "Fechar menu" : "Abrir menu"}
          aria-expanded={mobileMenuOpen}
          aria-controls="landing-mobile-menu"
        >
          {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
        </button>
      </nav>

      {mobileMenuOpen && (
        <div id="landing-mobile-menu" className="border-t border-border px-5 pb-5 pt-3 md:hidden">
          <div className="mx-auto flex max-w-[1440px] flex-col">
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="border-b border-border py-3 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                {item.label}
              </Link>
            ))}
            {!session && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  start();
                }}
                className="border-b border-border py-3 text-left text-sm text-muted-foreground"
              >
                Entrar
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                start();
              }}
              disabled={isPending}
              className="mt-4 inline-flex h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-white disabled:opacity-60"
            >
              {startLabel}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
