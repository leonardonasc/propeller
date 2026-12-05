"use client";

import LandingStartButton from "./landing-start-button";
import { useLandingSession } from "./landing-session";

const freeFeatures = [
  "Até 2 projetos ativos",
  "1 coluna personalizada por projeto",
  "Descrições de tarefas com até 2.000 caracteres",
  "Tarefas, comentários e calendário",
];

const premiumFeatures = [
  "Projetos ativos ilimitados",
  "Colunas personalizadas ilimitadas",
  "Descrições de tarefas com até 10.000 caracteres",
];

export function PricingSection() {
  const { session } = useLandingSession();
  const isPremium = session?.user.plan === "premium";

  return (
    <section
      id="precos"
      aria-labelledby="pricing-title"
      className="scroll-mt-20 border-y border-border bg-card px-5 py-20 sm:px-8 sm:py-24 lg:px-10"
    >
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <p className="landing-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Planos / 04</p>
          <h2 id="pricing-title" className="landing-display mt-4 text-4xl font-semibold tracking-[-0.055em] text-foreground sm:text-5xl">
            Comece leve. Amplie quando precisar.
          </h2>
        </div>

        <div className="mt-12 grid border-t border-border md:grid-cols-2">
          <article className="py-8 md:pr-12 md:py-10">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="landing-mono text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Plano 01</p>
                <h3 className="mt-2 text-xl font-semibold text-foreground">Free</h3>
              </div>
              <p className="text-right text-2xl font-semibold tracking-[-0.04em] text-foreground">
                R$ 0 <span className="text-xs font-normal text-muted-foreground">/ sempre</span>
              </p>
            </div>
            <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
              O espaço essencial para organizar seu trabalho e começar a avançar.
            </p>
            <ul className="mt-7 divide-y divide-border border-y border-border">
              {freeFeatures.map((feature) => (
                <li key={feature} className="py-3 text-sm text-secondary-foreground">{feature}</li>
              ))}
            </ul>
            <div className="mt-7 max-w-xs">
              <LandingStartButton variant="outline" intent="free-plan" />
            </div>
          </article>

          <article className="border-t border-border py-8 md:border-l md:border-t-0 md:pl-12 md:py-10">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="landing-mono text-[10px] uppercase tracking-[0.16em] text-primary">Plano 02</p>
                <h3 className="mt-2 text-xl font-semibold text-foreground">Premium</h3>
              </div>
              <p className="text-right text-2xl font-semibold tracking-[-0.04em] text-foreground">
                R$ 19,90 <span className="text-xs font-normal text-muted-foreground">/ mês</span>
              </p>
            </div>
            <p className="mt-3 max-w-md text-sm leading-6 text-muted-foreground">
              Mais espaço para projetos que cresceram junto com suas ideias.
            </p>
            <ul className="mt-7 divide-y divide-border border-y border-border">
              {premiumFeatures.map((feature) => (
                <li key={feature} className="py-3 text-sm text-secondary-foreground">{feature}</li>
              ))}
            </ul>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className={`mt-7 inline-flex h-12 w-full max-w-xs items-center justify-center rounded-md border border-border px-4 text-sm font-semibold ${isPremium ? "text-foreground" : "text-muted-foreground"}`}
            >
              {isPremium ? "Plano atual" : "Em breve"}
            </button>
            <p className="mt-3 text-xs text-muted-foreground">O plano Premium ainda não está disponível para contratação.</p>
          </article>
        </div>
      </div>
    </section>
  );
}
