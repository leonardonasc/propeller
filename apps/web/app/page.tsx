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

function LandingPropeller() {
  return (
    <svg viewBox="0 0 120 120" fill="none" aria-hidden="true" className="landing-rotor">
      <path d="M26 16A49 49 0 0 1 103 31" className="landing-rotor-orbit" />
      <g className="landing-rotor-blades">
        <path d="M56 54C51 44 41 31 39 20C37 10 43 5 50 11C60 19 64 38 63 53L56 54Z" className="landing-rotor-blade" />
        <path d="M56 54C51 44 41 31 39 20C37 10 43 5 50 11C60 19 64 38 63 53L56 54Z" transform="rotate(120 60 60)" className="landing-rotor-blade" />
        <path d="M56 54C51 44 41 31 39 20C37 10 43 5 50 11C60 19 64 38 63 53L56 54Z" transform="rotate(240 60 60)" className="landing-rotor-blade" />
        <path d="M57 53C53 42 46 29 44 18" className="landing-rotor-detail" />
        <path d="M57 53C53 42 46 29 44 18" transform="rotate(120 60 60)" className="landing-rotor-detail" />
        <path d="M57 53C53 42 46 29 44 18" transform="rotate(240 60 60)" className="landing-rotor-detail" />
      </g>
      <circle cx="60" cy="60" r="8" className="landing-rotor-hub" />
      <circle cx="60" cy="60" r="2" className="landing-rotor-pin" />
    </svg>
  );
}

function LandingScribble() {
  return (
    <svg className="landing-hero-scribble" viewBox="0 0 440 28" fill="none" aria-hidden="true">
      <path d="M5 18C53 8 75 10 112 14C160 20 195 21 241 13C298 3 350 4 435 10" />
    </svg>
  );
}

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

        <section id="inicio" aria-labelledby="hero-title" className="landing-hero px-5 pb-24 pt-16 sm:px-8 sm:pb-28 sm:pt-20 lg:px-10 lg:pb-32 lg:pt-28">
          <div className="landing-hero-type mx-auto max-w-[1440px]">
            <div className="landing-hero-copy relative mx-auto flex max-w-5xl flex-col items-center text-center">
              <p className="landing-mono mb-7 text-[10px] font-medium tracking-[0.19em] text-muted-foreground sm:mb-8 sm:text-[11px]">O TRABALHO EM MOVIMENTO</p>
              <h1 id="hero-title" className="landing-hero-title relative font-semibold text-foreground">
                <span className="block">Deixe suas ideias</span>
                <span className="landing-hero-title-accent relative block text-primary">decolarem.<LandingScribble /></span>
              </h1>
              <LandingPropeller />
              <p className="mt-8 max-w-xl text-base leading-7 text-muted-foreground sm:mt-9 sm:text-lg sm:leading-8">
                Organize projetos. Conecte pessoas. Faça acontecer.
              </p>
              <div className="mt-8 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
                <LandingStartButton variant="hero" />
                <a href="#demo-produto" className="landing-hero-secondary inline-flex h-12 w-full items-center justify-center px-5 text-sm font-medium sm:w-auto">
                  Explore o produto
                </a>
              </div>
              <p className="mt-5 text-xs text-muted-foreground">Seu próximo projeto começa aqui.</p>
            </div>
          </div>

          <div id="demo-produto" className="mx-auto mt-20 w-full max-w-[1200px] scroll-mt-24 sm:mt-24 lg:mt-24">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-border pb-2">
              <p className="text-sm font-medium text-foreground">Estúdio Horizonte <span className="px-1.5 text-muted-foreground">/</span> Coleção de inverno</p>
              <p className="landing-mono text-[9px] tracking-[0.1em] text-muted-foreground">QUADRO DEMONSTRATIVO</p>
            </div>
            <LandingReveal className="landing-demo-frame min-w-0">
              <ProductPreview />
            </LandingReveal>
            <p className="mt-3 text-xs text-muted-foreground">Arraste uma tarefa para acompanhar o trabalho entre etapas.</p>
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
