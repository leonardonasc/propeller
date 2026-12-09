import type { Metadata } from "next";
import LandingNav from "../components/landing/landing-nav";
import LandingStartButton from "../components/landing/landing-start-button";
import { LandingSessionProvider } from "../components/landing/landing-session";
import LandingReveal from "../components/landing/landing-reveal";
import ProductPreview from "../components/landing/product-preview";
import {
  CollaborationSection,
  FinalCallToAction,
  PlanningSection,
  ProjectManagementSection,
} from "../components/landing/landing-sections";
import { PricingSection } from "../components/landing/pricing-section";
import PublicFooter from "../components/public-footer";

export const metadata: Metadata = {
  title: "Deixe suas ideias decolarem do papel",
  description:
    "Organize projetos, conecte sua equipe e transforme ideias em resultados com o Propeller.",
};

export default function HomePage() {
  return (
    <LandingSessionProvider>
      <main
        className="landing-page min-h-screen overflow-x-clip"
      >
        <LandingNav />

        <section
          id="inicio"
          aria-labelledby="hero-title"
          className="px-5 pb-16 pt-24 sm:px-8 sm:pb-20 sm:pt-32 lg:px-10 lg:pb-24 lg:pt-36"
        >
          <div className="mx-auto max-w-6xl text-center">
            <p className="landing-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground sm:text-xs">
              Projetos, tarefas e ideias em movimento
            </p>
            <div className="landing-hero-title-wrap relative mx-auto mt-7">
              <div className="landing-paper-plane-track" aria-hidden="true">
                <svg className="landing-paper-plane" viewBox="0 0 78 28" fill="none" focusable="false">
                  <defs>
                    <linearGradient id="landing-plane-trail" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0" stopColor="var(--primary)" stopOpacity="0.08" />
                      <stop offset="1" stopColor="var(--primary)" stopOpacity="0.75" />
                    </linearGradient>
                  </defs>
                  <path d="M2 17C14 12 28 18 48 12" stroke="url(#landing-plane-trail)" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="1 5" />
                  <path d="M53 9C58 5 69 3 75 2C73 8 68 18 62 22L61 15L56 13C61 12 67 8 71 5" stroke="var(--primary)" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <h1
                id="hero-title"
                className="landing-hero-title landing-display relative z-[1] mx-auto max-w-5xl text-[clamp(3.25rem,10.4vw,8rem)] font-bold leading-[0.88] tracking-[-0.075em] text-foreground"
              >
                <span className="landing-hero-line landing-hero-line-one block">
                  <span className="landing-hero-first-phrase relative inline-block">
                    Deixe suas ideias
                    <svg className="landing-hero-propeller" viewBox="0 0 60 60" fill="none" aria-hidden="true" focusable="false">
                      <path d="M11 18L5 15M13 12L8 8" stroke="var(--primary)" strokeWidth="1.8" strokeLinecap="round" />
                      <g className="landing-hero-propeller-blade">
                        <path d="M29 28C24 20 18 15 12 12C7 9 6 5 9 2C16 3 22 8 26 14C29 19 31 24 31 28" />
                      </g>
                      <g className="landing-hero-propeller-blade" transform="rotate(120 30 30)">
                        <path d="M29 28C24 20 18 15 12 12C7 9 6 5 9 2C16 3 22 8 26 14C29 19 31 24 31 28" />
                      </g>
                      <g className="landing-hero-propeller-blade" transform="rotate(240 30 30)">
                        <path d="M29 28C24 20 18 15 12 12C7 9 6 5 9 2C16 3 22 8 26 14C29 19 31 24 31 28" />
                      </g>
                      <path className="landing-hero-propeller-hub" d="M32.2 30C32.2 31.22 31.22 32.2 30 32.2C28.78 32.2 27.8 31.22 27.8 30C27.8 28.78 28.78 27.8 30 27.8C31.22 27.8 32.2 28.78 32.2 30Z" />
                    </svg>
                  </span>
                </span>

                <span className="landing-hero-line landing-hero-line-two block text-primary">
                  decolarem
                </span>

                <span className="landing-hero-line block text-muted-foreground">
                  <span className="landing-hero-scribble-wrap">
                    <span className="landing-hero-scribble-text">
                      do papel.
                    </span>

                    <svg
                      className="landing-hero-scribble"
                      viewBox="0 0 430 28"
                      fill="none"
                      aria-hidden="true"
                      focusable="false"
                    >
                      <path d="M5 19C74 24 143 9 212 14C276 19 345 22 424 7" />
                    </svg>
                  </span>
                </span>
              </h1>
            </div>
            <p className="mx-auto mt-7 max-w-xl text-base leading-7 text-muted-foreground sm:mt-8 sm:text-lg sm:leading-8">
              Organize projetos, conecte sua equipe e transforme ideias em resultados.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <LandingStartButton />
              <a
                href="#produto"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-md border border-border px-5 text-sm font-medium text-foreground transition-colors hover:border-muted-foreground hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                Conheça o produto
              </a>
            </div>
          </div>

          <div className="mx-auto mt-16 max-w-[1440px] border-t border-border pt-4 sm:mt-20 lg:mt-24">
            <p className="landing-mono text-[10px] uppercase tracking-[0.16em] text-primary">Experimente o Propeller</p>
            <p className="mt-2 text-sm text-muted-foreground">Interaja com as tarefas abaixo e veja como é simples organizar seus projetos.</p>
          </div>
          <LandingReveal className="mx-auto mt-4 max-w-[1440px]">
            <ProductPreview />
          </LandingReveal>
          <div className="mx-auto mt-5 flex max-w-[1440px] justify-between border-t border-border pt-3">
            <p className="landing-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground sm:text-[10px]">
              Demonstração do produto · Dados ilustrativos
            </p>
            <p className="landing-mono text-[9px] uppercase tracking-[0.16em] text-muted-foreground sm:text-[10px]">
              01 / Visão geral
            </p>
          </div>
        </section>

        <LandingReveal>
          <ProjectManagementSection />
        </LandingReveal>
        <LandingReveal>
          <CollaborationSection />
        </LandingReveal>
        <LandingReveal>
          <PlanningSection />
        </LandingReveal>
        <LandingReveal>
          <PricingSection />
        </LandingReveal>
        <LandingReveal>
          <FinalCallToAction />
        </LandingReveal>
        <PublicFooter variant="landing" />
      </main>
    </LandingSessionProvider>
  );
}
