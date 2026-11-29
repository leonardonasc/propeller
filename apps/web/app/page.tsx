import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Columns3,
  FolderKanban,
  Sparkles,
  Target,
} from "lucide-react";
import LandingNav from "../components/landing/landing-nav";
import ProductPreview from "../components/landing/product-preview";
import { PricingSection } from "../components/landing/pricing-section";
import PublicFooter from "../components/public-footer";
import LandingStartButton from "../components/landing/landing-start-button";
import { LandingSessionProvider } from "../components/landing/landing-session";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Organize projetos, tarefas e rotina",
  description: "Organize projetos, tarefas e rotina em um só lugar. Transforme ideias em progresso com o Propeller.",
};

const features = [
  { icon: Target, title: "Clareza", text: "Saiba o que importa agora." },
  { icon: FolderKanban, title: "Organização", text: "Tudo no lugar certo." },
  { icon: Sparkles, title: "Progresso", text: "Veja suas ideias avançarem." },
];

const workflow = [
  {
    step: "01",
    title: "Crie um projeto",
    description: "Reúna objetivos, contexto e tarefas em um espaço fácil de acompanhar.",
  },
  {
    step: "02",
    title: "Organize o trabalho",
    description: "Divida as tarefas em etapas e adapte as colunas ao seu jeito de trabalhar.",
  },
  {
    step: "03",
    title: "Acompanhe o progresso",
    description: "Visualize prazos, conclua tarefas e saiba o que merece atenção agora.",
  },
];

const productFeatures = [
  {
    icon: Columns3,
    title: "Quadros flexíveis",
    description: "Organize as tarefas por etapas e personalize as colunas de cada projeto.",
  },
  {
    icon: CalendarDays,
    title: "Prazos em contexto",
    description: "Consulte seus compromissos e datas importantes em um calendário.",
  },
  {
    icon: CheckCircle2,
    title: "Conclusões visíveis",
    description: "Separe as tarefas concluídas das que ainda estão em andamento.",
  },
];

export default function HomePage() {
  return (
    <LandingSessionProvider>
    <main className="min-h-screen overflow-x-hidden bg-[#080d1a] text-white">
      <LandingNav />
      <section id="inicio" className="relative overflow-hidden px-5 pb-0 pt-40 sm:px-8 sm:pt-44 lg:px-10 lg:pt-48">
        <div className="pointer-events-none absolute left-1/2 top-20 h-125 w-175 -translate-x-1/2 rounded-full bg-blue-600/10 blur-[120px]" />
        <div className="relative mx-auto max-w-5xl text-center">
          <div className="mx-auto mb-7 flex w-fit items-center gap-2 rounded-full border border-blue-400/20 bg-blue-500/5 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-blue-300 sm:text-xs">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-blue-400" /> Seu espaço para fazer acontecer
          </div>
          <h1 className="mx-auto max-w-4xl text-[clamp(2.8rem,8vw,6.8rem)] font-medium leading-[0.93] tracking-[-0.055em] text-white">
            Organize o trabalho.<br /><span className="text-slate-400">Mova seus planos.</span>
          </h1>
          <p className="mx-auto mt-7 max-w-2xl text-sm leading-6 text-slate-400 sm:text-base sm:leading-7 lg:text-lg">
            O Propeller reúne projetos, tarefas, rotina e tudo que você precisa para transformar ideias em progresso real — sem complicar o seu dia.
          </p>
          <div className="mt-8 flex justify-center"><LandingStartButton /></div>
        </div>
        <div className="relative mx-auto mt-20 grid max-w-4xl grid-cols-1 divide-y divide-white/10 border-y border-white/10 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title} className="mx-auto grid w-full max-w-[280px] grid-cols-[36px_minmax(0,1fr)] items-center gap-3 px-5 py-5 sm:mx-0 sm:flex sm:w-auto sm:max-w-none sm:flex-col sm:py-7">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-blue-400"><Icon size={16} /></div>
              <div className="text-left sm:text-center"><p className="text-xs font-medium text-slate-200">{title}</p><p className="mt-1 text-[11px] text-slate-400">{text}</p></div>
            </div>
          ))}
        </div>
        <ProductPreview />
      </section>
      <section id="como-funciona" className="scroll-mt-24 border-t border-white/10 px-5 py-20 sm:px-8 sm:py-24 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">Como funciona</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Do plano à próxima entrega.</h2>
            <p className="mt-3 text-sm leading-6 text-slate-400 sm:text-base">
              Um fluxo simples para transformar objetivos em passos concretos e acompanhar cada avanço.
            </p>
          </div>
          <div className="mt-9 grid gap-3 md:grid-cols-3">
            {workflow.map(({ step, title, description }) => (
              <article key={step} className="rounded-2xl border border-white/10 bg-[#0d1424] p-5 sm:p-6">
                <p className="text-xs font-semibold tracking-[0.16em] text-blue-300">{step}</p>
                <h3 className="mt-4 text-base font-semibold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section id="recursos" className="scroll-mt-24 border-t border-white/10 bg-[#0b1220] px-5 py-20 sm:px-8 sm:py-24 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">Recursos</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Tudo conectado ao seu trabalho.</h2>
            <p className="mt-3 text-sm leading-6 text-slate-400 sm:text-base">
              Organize projetos, tarefas e prazos sem perder de vista o que já avançou.
            </p>
          </div>
          <div className="mt-9 grid gap-3 md:grid-cols-3">
            {productFeatures.map(({ icon: Icon, title, description }) => (
              <article key={title} className="rounded-2xl border border-white/10 bg-[#080d1a] p-5 sm:p-6">
                <span className="grid size-10 place-items-center rounded-xl border border-blue-400/20 bg-blue-500/10 text-blue-300">
                  <Icon size={18} />
                </span>
                <h3 className="mt-4 text-base font-semibold text-white">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-400">{description}</p>
              </article>
            ))}
          </div>
          <a href="/#precos" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-blue-300 transition hover:text-white">
            Conheça os planos <ArrowRight size={15} />
          </a>
        </div>
      </section>
      <PricingSection />
      <PublicFooter />
    </main>
    </LandingSessionProvider>
  );
}
