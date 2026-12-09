import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Circle,
  CircleCheck,
  FolderKanban,
  LayoutDashboard,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Users,
} from "lucide-react";
import LandingStartButton from "./landing-start-button";

const projectRows = [
  { name: "Redesign do produto", detail: "12 tarefas · atualizado há 8 min", progress: 68, color: "var(--primary)" },
  { name: "Lançamento de marca", detail: "8 tarefas · atualizado hoje", progress: 42, color: "#D6A64F" },
  { name: "Site institucional", detail: "17 tarefas · atualizado ontem", progress: 84, color: "#56A887" },
];

function Eyebrow({ children }: { children: string }) {
  return <p className="landing-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">{children}</p>;
}

export function ProjectManagementSection() {
  return (
    <section id="produto" aria-labelledby="projects-title" className="scroll-mt-20 border-t border-border px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
        <div>
          <Eyebrow>01 / Projetos</Eyebrow>
          <h2 id="projects-title" className="landing-display mt-5 max-w-lg text-4xl font-semibold leading-[0.98] tracking-[-0.06em] text-foreground sm:text-5xl">
            O próximo passo fica sempre à vista.
          </h2>
          <p className="mt-5 max-w-md text-sm leading-7 text-muted-foreground sm:text-base">
            Reúna o contexto, as tarefas e o progresso de cada projeto em um lugar que acompanha seu fluxo.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-secondary-foreground">
            <li className="flex items-center gap-3"><span className="size-1.5 rounded-full bg-primary" />Projetos organizados por prioridade</li>
            <li className="flex items-center gap-3"><span className="size-1.5 rounded-full bg-primary" />Quadros com etapas personalizáveis</li>
            <li className="flex items-center gap-3"><span className="size-1.5 rounded-full bg-primary" />Progresso visível de relance</li>
          </ul>
        </div>

        <div role="group" aria-label="Demonstração de projetos e progresso" className="min-w-0 border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground"><FolderKanban size={15} className="text-muted-foreground" /> Projetos</div>
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-sm bg-primary text-white"><Plus size={15} /></span>
          </div>
          <div className="flex items-center justify-between px-4 pb-2 pt-4 sm:px-5">
            <span className="landing-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Ativos <span className="ml-1 text-foreground">03</span></span>
            <button type="button" className="text-[11px] text-muted-foreground">Recentes <MoreHorizontal size={13} className="ml-1 inline" /></button>
          </div>
          <ul className="px-4 pb-2 sm:px-5">
            {projectRows.map((project, index) => (
              <li key={project.name} className={`grid grid-cols-[minmax(0,1fr)_4rem] items-center gap-5 py-4 ${index < projectRows.length - 1 ? "border-b border-border" : ""}`}>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5">
                    <span className="size-2 shrink-0 rounded-[2px]" style={{ backgroundColor: project.color }} />
                    <p className="truncate text-sm font-medium text-foreground">{project.name}</p>
                    <ArrowUpRight size={13} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                  </div>
                  <p className="ml-[18px] mt-1.5 truncate text-[10px] text-muted-foreground">{project.detail}</p>
                  <div className="ml-[18px] mt-3 h-1 overflow-hidden bg-border">
                    <div className="h-full" style={{ width: `${project.progress}%`, backgroundColor: project.color }} />
                  </div>
                </div>
                <p className="landing-mono text-right text-[10px] text-muted-foreground">{project.progress}%</p>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-border px-4 py-3 sm:px-5">
            <span className="text-[10px] text-muted-foreground">Seu trabalho, em andamento.</span>
            <span className="landing-mono text-[9px] text-muted-foreground">01 — 03</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function CollaborationSection() {
  return (
    <section id="funcionalidades" aria-labelledby="collaboration-title" className="scroll-mt-20 border-t border-border bg-card px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:gap-20">
        <div role="group" aria-label="Demonstração de colaboração em uma tarefa" className="order-2 min-w-0 border border-border bg-background lg:order-1">
          <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2.5">
              <CircleCheck size={15} className="shrink-0 text-primary" />
              <span className="truncate text-xs font-medium text-foreground">Revisar fluxo de criação</span>
            </div>
            <MoreHorizontal size={16} className="text-muted-foreground" />
          </div>
          <div className="grid gap-5 p-4 sm:grid-cols-[1fr_0.9fr] sm:p-5">
            <div>
              <p className="landing-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Responsáveis</p>
              <div className="mt-3 flex items-center gap-2.5">
                <span className="grid size-7 place-items-center rounded-full bg-primary text-[10px] font-semibold text-white">LC</span>
                <span className="grid size-7 place-items-center rounded-full bg-[#A96855] text-[10px] font-semibold text-white">MA</span>
                <span className="text-xs text-muted-foreground">2 pessoas</span>
              </div>
              <div className="mt-6 border-t border-border pt-4">
                <p className="landing-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">Detalhes</p>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">Validar as etapas principais antes de liberar a próxima versão.</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="border border-border px-2 py-1 text-[10px] text-primary">Em revisão</span>
                  <span className="border border-border px-2 py-1 text-[10px] text-muted-foreground">Prioridade alta</span>
                </div>
              </div>
            </div>
            <div className="border-t border-border pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 text-xs font-medium text-foreground"><MessageCircle size={14} className="text-muted-foreground" /> Comentários</p>
                <span className="landing-mono text-[9px] text-muted-foreground">02</span>
              </div>
              <div className="mt-4 space-y-4">
                <div className="flex gap-2.5">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-[8px] font-semibold text-white">LC</span>
                  <p className="text-[11px] leading-5 text-muted-foreground"><strong className="font-medium text-foreground">Luiza</strong> · O fluxo ficou mais claro com essa etapa.</p>
                </div>
                <div className="flex gap-2.5">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#A96855] text-[8px] font-semibold text-white">MA</span>
                  <p className="text-[11px] leading-5 text-muted-foreground"><strong className="font-medium text-foreground">Marcos</strong> · Atualizei os estados para revisão.</p>
                </div>
              </div>
              <div className="mt-5 border-t border-border pt-3 text-[10px] text-muted-foreground">Escreva um comentário...</div>
            </div>
          </div>
          <div className="flex items-center gap-2 border-t border-border px-4 py-3 text-[10px] text-muted-foreground sm:px-5"><Bell size={13} /> Notificações mantêm as atualizações do projeto por perto.</div>
        </div>

        <div className="order-1 lg:order-2">
          <Eyebrow>02 / Colaboração</Eyebrow>
          <h2 id="collaboration-title" className="landing-display mt-5 max-w-lg text-4xl font-semibold leading-[0.98] tracking-[-0.06em] text-foreground sm:text-5xl">
            O contexto também faz parte da tarefa.
          </h2>
          <p className="mt-5 max-w-md text-sm leading-7 text-muted-foreground sm:text-base">
            Convide pessoas para o projeto, combine responsabilidades e mantenha as conversas junto do trabalho.
          </p>
          <div className="mt-8 divide-y divide-border border-y border-border">
            <p className="flex items-center gap-3 py-3 text-sm text-secondary-foreground"><Users size={15} className="text-primary" /> Membros e responsáveis</p>
            <p className="flex items-center gap-3 py-3 text-sm text-secondary-foreground"><MessageCircle size={15} className="text-primary" /> Comentários no contexto certo</p>
            <p className="flex items-center gap-3 py-3 text-sm text-secondary-foreground"><Bell size={15} className="text-primary" /> Notificações do projeto</p>
          </div>
        </div>
      </div>
    </section>
  );
}

export function PlanningSection() {
  return (
    <section aria-labelledby="planning-title" className="border-t border-border px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-20">
        <div>
          <Eyebrow>03 / Planejamento</Eyebrow>
          <h2 id="planning-title" className="landing-display mt-5 max-w-lg text-4xl font-semibold leading-[0.98] tracking-[-0.06em] text-foreground sm:text-5xl">
            Enxergue o trabalho de hoje e o que vem depois.
          </h2>
          <p className="mt-5 max-w-md text-sm leading-7 text-muted-foreground sm:text-base">
            Acompanhe tarefas, prazos e projetos no dashboard e no calendário para decidir com clareza onde colocar energia.
          </p>
          <a href="/#precos" className="mt-7 inline-flex items-center gap-2 text-sm font-medium text-foreground transition-colors hover:text-primary">
            Ver planos <ArrowRight size={15} aria-hidden="true" />
          </a>
        </div>

        <div role="group" aria-label="Demonstração do dashboard e calendário" className="border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border px-4 py-3 sm:px-5">
            <div className="flex items-center gap-2 text-xs font-medium text-foreground"><LayoutDashboard size={14} className="text-muted-foreground" /> Visão geral</div>
            <span className="landing-mono text-[9px] text-muted-foreground">ESTA SEMANA</span>
          </div>
          <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
            {[ ["Projetos ativos", "08"], ["Tarefas abertas", "24"], ["Concluídas", "42"] ].map(([label, value]) => (
              <div key={label} className="px-3 py-4 sm:px-5 sm:py-5">
                <p className="truncate text-[9px] text-muted-foreground sm:text-[10px]">{label}</p>
                <p className="landing-display mt-2 text-2xl font-semibold tracking-[-0.04em] text-foreground sm:text-3xl">{value}</p>
              </div>
            ))}
          </div>
          <div className="grid sm:grid-cols-[1fr_0.9fr]">
            <div className="p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-foreground">A fazer hoje</p>
                <span className="landing-mono text-[9px] text-muted-foreground">03 tarefas</span>
              </div>
              <ul className="mt-3 space-y-3">
                <li className="flex items-center gap-2.5 text-[10px] text-secondary-foreground"><CircleCheck size={13} className="text-primary" /> Preparar revisão do projeto</li>
                <li className="flex items-center gap-2.5 text-[10px] text-secondary-foreground"><Circle size={13} className="text-muted-foreground" /> Alinhar prioridades da equipe</li>
                <li className="flex items-center gap-2.5 text-[10px] text-secondary-foreground"><Circle size={13} className="text-muted-foreground" /> Atualizar plano de conteúdo</li>
              </ul>
            </div>
            <div className="border-t border-border p-4 sm:border-l sm:border-t-0 sm:p-5">
              <p className="flex items-center gap-2 text-xs font-medium text-foreground"><CalendarDays size={14} className="text-muted-foreground" /> Próximos prazos</p>
              <div className="mt-3 space-y-2">
                <div className="flex items-center gap-3 border-l-2 border-border pl-3 py-1"><span className="landing-mono text-[9px] text-muted-foreground">HOJE</span><span className="truncate text-[10px] text-secondary-foreground">Revisar proposta</span></div>
                <div className="flex items-center gap-3 border-l-2 border-border pl-3 py-1"><span className="landing-mono text-[9px] text-muted-foreground">QUI</span><span className="truncate text-[10px] text-secondary-foreground">Entregar identidade</span></div>
                <div className="flex items-center gap-3 border-l-2 border-border pl-3 py-1"><span className="landing-mono text-[9px] text-muted-foreground">SEX</span><span className="truncate text-[10px] text-secondary-foreground">Publicar atualização</span></div>
              </div>
            </div>
          </div>
          <div className="border-t border-border px-4 py-3 text-[10px] text-muted-foreground sm:px-5">Uma leitura clara do que está em andamento.</div>
        </div>
      </div>
    </section>
  );
}

export function FinalCallToAction() {
  return (
    <section aria-labelledby="final-cta-title" className="border-t border-border bg-card px-5 py-20 sm:px-8 sm:py-28 lg:px-10">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-9 md:flex-row md:items-end">
        <div>
          <p className="landing-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Próximo passo / Agora</p>
          <h2 id="final-cta-title" className="landing-display mt-5 max-w-3xl text-5xl font-semibold leading-[0.94] tracking-[-0.07em] text-foreground sm:text-6xl lg:text-7xl">
            Seu próximo projeto começa aqui.
          </h2>
        </div>
        <div className="w-full shrink-0 md:w-auto">
          <LandingStartButton />
        </div>
      </div>
    </section>
  );
}
