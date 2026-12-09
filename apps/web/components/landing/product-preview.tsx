"use client";

import {
  Archive,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  CircleCheck,
  Circle,
  Filter,
  LayoutDashboard,
  ListTodo,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { closestCenter, DndContext, PointerSensor, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { Task } from "../../app/src/schemas/tasks";
import type { ProjectLabel } from "../../app/src/schemas/project-labels";
import TaskCard from "../../app/(main)/projects/[id]/_components/task-card";
import PropellerIcon from "../propeller-icon";

const demoLabels: ProjectLabel[] = [
  { id: "demo-label-product", projectId: "demo-project", name: "Produto", color: "var(--primary)", textColor: "#FFFFFF" },
  { id: "demo-label-design", projectId: "demo-project", name: "Design", color: "#9B7BEA", textColor: "#FFFFFF" },
  { id: "demo-label-research", projectId: "demo-project", name: "Pesquisa", color: "#56A887", textColor: "#FFFFFF" },
];

function createDemoTask(title: string, columnId: string, index: number, labelIndex: number, assignee: string, dueDate: string, completed = false): Task {
  const names: Record<string, string> = { LC: "Luiza Costa", MA: "Marcos Alves", JP: "João Prado" };
  return {
    id: `demo-task-${columnId}-${index}`,
    title,
    description: null,
    position: index,
    status: columnId,
    priority: "medium",
    dueDate: new Date(`${dueDate}T12:00:00`),
    archivedAt: null,
    completedAt: completed ? new Date("2026-12-02T12:00:00") : null,
    projectId: "demo-project",
    labels: [demoLabels[labelIndex]!],
    assignees: [{ id: assignee, name: names[assignee]!, image: null }],
    createdAt: new Date("2026-11-20T12:00:00"),
    updatedAt: new Date("2026-12-03T12:00:00"),
  };
}

const navigation = [
  { label: "Visão geral", icon: LayoutDashboard },
  { label: "Projetos", icon: ListTodo, active: true },
  { label: "Calendário", icon: CalendarDays },
];

const initialColumns = [
  {
    title: "A fazer",
    count: "03",
    tasks: [
      createDemoTask("Mapear experiência de convite", "todo", 0, 2, "LC", "2026-12-12"),
      createDemoTask("Revisar hierarquia da página", "todo", 1, 1, "MA", "2026-12-14"),
    ],
  },
  {
    title: "Em andamento",
    count: "02",
    tasks: [
      createDemoTask("Refinar fluxo de onboarding", "doing", 0, 0, "LC", "2026-12-05"),
      createDemoTask("Validar protótipo mobile", "doing", 1, 1, "JP", "2026-12-15"),
    ],
  },
  {
    title: "Concluído",
    count: "04",
    tasks: [
      createDemoTask("Organizar referências", "done", 0, 2, "MA", "2026-12-10", true),
      createDemoTask("Definir objetivos do projeto", "done", 1, 0, "JP", "2026-12-09", true),
    ],
  },
];

export default function ProductPreview() {
  const [view, setView] = useState<"overview" | "board" | "task">("board");
  const [board, setBoard] = useState(initialColumns);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  const selectedTask = useMemo(() => board.flatMap((column) => column.tasks).find((task) => task.id === selectedTaskId) ?? null, [board, selectedTaskId]);

  function restoreDemo() {
    setBoard(initialColumns);
    setSelectedTaskId(null);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setBoard((current) => {
      const fromColumn = current.find((column) => column.tasks.some((task) => task.id === active.id));
      const overIsColumn = String(over.id).startsWith("column:");
      const toColumn = overIsColumn
        ? current.find((column) => `column:${column.title}` === over.id)
        : current.find((column) => column.tasks.some((task) => task.id === over.id));
      if (!fromColumn || !toColumn) return current;
      const fromIndex = fromColumn.tasks.findIndex((task) => task.id === active.id);
      const toIndex = toColumn.tasks.findIndex((task) => task.id === over.id);
      const movedTask = fromColumn.tasks[fromIndex];
      if (!movedTask) return current;
      const next = current.map((column) => ({ ...column, tasks: [...column.tasks] }));
      const source = next.find((column) => column.title === fromColumn.title)!;
      const target = next.find((column) => column.title === toColumn.title)!;
      source.tasks.splice(fromIndex, 1);
      const targetStatus = toColumn.title === "A fazer" ? "todo" : toColumn.title === "Em andamento" ? "doing" : "done";
      const targetIndex = fromColumn.title === toColumn.title && fromIndex < toIndex ? toIndex - 1 : toIndex;
      target.tasks.splice(targetIndex < 0 ? target.tasks.length : targetIndex, 0, { ...movedTask, status: targetStatus });
      return next.map((column) => ({ ...column, tasks: column.tasks.map((task, index) => ({ ...task, position: index })) }));
    });
  }

  function setTaskCompleted(taskId: string, completed: boolean) {
    setBoard((current) => current.map((column) => ({
      ...column,
      tasks: column.tasks.map((task) => task.id === taskId ? { ...task, completedAt: completed ? new Date() : null } : task),
    })));
  }
  return (
    <div className="overflow-hidden border border-border bg-background shadow-[0_28px_90px_rgba(0,0,0,0.42)]">
      <div className="flex h-11 items-center justify-between border-b border-border px-4 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="grid size-6 place-items-center rounded-sm bg-primary text-white"><PropellerIcon size={13} /></span>
          <span className="hidden text-[11px] text-muted-foreground sm:inline">Workspace</span>
          <span className="hidden text-[11px] text-muted-foreground sm:inline">/</span>
          <span className="text-[11px] font-medium text-secondary-foreground">Produto</span>
          <ChevronDown size={12} className="text-muted-foreground" />
        </div>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="grid size-7 place-items-center text-muted-foreground"><Search size={14} /></span>
          <span className="hidden items-center gap-1.5 border border-border px-2 py-1 text-[9px] text-muted-foreground sm:inline-flex"><Users size={11} /> 4 membros</span>
          <button type="button" onClick={() => setView("task")} className="inline-flex h-7 items-center gap-1.5 rounded-sm bg-primary px-2.5 text-[10px] font-medium text-white"><Plus size={12} /> Nova tarefa</button>
        </div>
      </div>

      <nav aria-label="Telas demonstrativas" className="flex h-10 items-center gap-1 border-b border-border px-3">
        {([ ["overview", "Visão geral"], ["board", "Quadro"], ["task", "Tarefa"] ] as const).map(([id, label]) => <button key={id} type="button" onClick={() => setView(id)} aria-pressed={view === id} className={`rounded-sm px-2.5 py-1 text-[10px] transition ${view === id ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>)}
        <span className="ml-auto landing-mono text-[8px] uppercase tracking-wider text-muted-foreground">Dados demonstrativos</span>
        <button type="button" onClick={restoreDemo} className="rounded-sm px-2 py-1 text-[9px] text-muted-foreground transition hover:bg-secondary hover:text-foreground">Restaurar demonstra??o</button>
      </nav>

      <div className="grid min-h-[520px] md:grid-cols-[176px_minmax(0,1fr)] lg:min-h-[570px] lg:grid-cols-[196px_minmax(0,1fr)]">
        <aside aria-label="Navegação de demonstração" className="hidden border-r border-border bg-background p-3 md:block">
          <div className="mb-7 flex items-center gap-2 px-2 py-1 text-xs font-semibold text-foreground"><span className="grid size-6 place-items-center rounded-sm bg-primary text-white"><PropellerIcon size={13} /></span> Propeller</div>
          <p className="landing-mono mb-2 px-2 text-[8px] uppercase tracking-[0.16em] text-muted-foreground">Workspace</p>
          <div className="space-y-1">
            {navigation.map(({ label, icon: Icon, active }) => (
              <div key={label} className={`flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-[10px] ${active ? "bg-primary/15 text-primary" : "text-muted-foreground"}`}>
                <Icon size={13} /> {label}
              </div>
            ))}
          </div>
          <div className="mt-7 border-t border-border pt-4">
            <div className="flex items-center justify-between px-2"><p className="landing-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground">Projetos</p><Plus size={12} className="text-muted-foreground" /></div>
            <p className="mt-3 flex items-center gap-2 rounded-sm bg-card px-2.5 py-2 text-[10px] text-secondary-foreground"><span className="size-1.5 rounded-[2px] bg-primary" /> Produto</p>
            <p className="mt-1 flex items-center gap-2 px-2.5 py-2 text-[10px] text-muted-foreground"><span className="size-1.5 rounded-[2px] bg-[#56A887]" /> Marketing</p>
          </div>
        </aside>

        <div className="min-w-0 p-4 sm:p-5 lg:p-6">
          {view === "overview" ? <DashboardPreview /> : view === "task" ? <TaskPreview /> : <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="landing-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground">Projetos / Produto</p>
              <h2 className="landing-display mt-1 text-xl font-semibold tracking-[-0.04em] text-foreground sm:text-2xl">Redesign do produto</h2>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="grid size-6 place-items-center rounded-full bg-primary text-[8px] font-semibold text-white">LC</span>
              <span className="grid size-6 place-items-center rounded-full bg-[#A96855] text-[8px] font-semibold text-white">MA</span>
              <span className="grid size-6 place-items-center rounded-full bg-[#526A5A] text-[8px] font-semibold text-white">JP</span>
              <span aria-hidden="true" className="ml-1 grid size-6 place-items-center border border-border text-muted-foreground"><Plus size={12} /></span>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between border-y border-border py-2.5">
            <div className="flex items-center gap-3 text-[9px] text-muted-foreground sm:gap-5">
              <span className="inline-flex items-center gap-1.5 text-secondary-foreground"><LayoutDashboard size={12} /> Quadro</span>
              <span className="hidden sm:inline-flex sm:items-center sm:gap-1.5"><Archive size={11} /> Arquivados</span>
              <span className="inline-flex items-center gap-1.5"><Filter size={11} /> Etiquetas</span>
            </div>
              <span aria-hidden="true" className="inline-flex items-center gap-1 text-[9px] text-muted-foreground"><MoreHorizontal size={14} /></span>
          </div>

          <div className="mt-4 overflow-x-auto pb-2">
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <div className="landing-demo-board grid min-w-[760px] grid-cols-3 gap-3 lg:gap-4">
                {board.map((column) => (
                  <DemoBoardColumn key={column.title} title={column.title}>
                    <div className="relative z-10 mb-2.5 flex items-center justify-between px-0.5">
                      <h3 className="text-[10px] font-semibold text-secondary-foreground">{column.title}</h3>
                      <span className="landing-mono text-[8px] text-muted-foreground">{String(column.tasks.length).padStart(2, "0")}</span>
                    </div>
                    <SortableContext items={column.tasks.map((task) => task.id)} strategy={verticalListSortingStrategy}>
                      <div className="min-h-20 space-y-2">
                        {column.tasks.map((task) => (
                          <TaskCard key={task.id} task={task} onEdit={() => setSelectedTaskId(task.id)} onComplete={(item) => setTaskCompleted(item.id, true)} onReopen={(item) => setTaskCompleted(item.id, false)} compact />
                        ))}
                        {column.title === "A fazer" && <span className="flex w-full items-center gap-1.5 px-1 py-2 text-[9px] text-muted-foreground"><Plus size={12} /> Adicionar tarefa</span>}
                      </div>
                    </SortableContext>
                  </DemoBoardColumn>
                ))}
              </div>
            </DndContext>
            <div aria-label="Demonstração do movimento de uma tarefa entre etapas" className="relative mt-5 border-t border-border pt-3">
              <p className="landing-mono text-[8px] uppercase tracking-[0.14em] text-muted-foreground">Fluxo da tarefa</p>
              <div className="mt-2 grid grid-cols-3 text-[8px] text-muted-foreground">
                <span>Planejamento</span><span className="text-center">Em andamento</span><span className="text-right">Concluído</span>
              </div>
              <div className="relative mt-2 h-9 border-y border-border bg-background">
                <div aria-hidden="true" className="landing-task-transfer absolute left-0 top-1 grid h-7 w-[22%] grid-cols-[12px_1fr] items-center gap-1.5 border border-border bg-card px-2 shadow-lg shadow-black/30">
                  <Circle size={10} className="text-primary" />
                  <span className="truncate text-[8px] text-secondary-foreground">Validar protótipo</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
            <p className="text-[9px] text-muted-foreground">Arraste tarefas entre etapas para atualizar o fluxo.</p>
            <span className="landing-mono hidden text-[8px] uppercase tracking-[0.12em] text-muted-foreground sm:inline">Arrastar → Soltar</span>
          </div>
          </>}
        </div>
      </div>
      {selectedTask && <div className="fixed inset-0 z-[150] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedTaskId(null); }}><section role="dialog" aria-modal="true" aria-labelledby="demo-task-title" className="w-full max-w-lg rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl sm:p-6"><div className="flex items-start justify-between gap-4"><div><p className="text-xs text-muted-foreground">Tarefa demonstrativa · Redesign do produto</p><h2 id="demo-task-title" className="mt-2 text-lg font-semibold">{selectedTask.title}</h2></div><button type="button" onClick={() => setSelectedTaskId(null)} aria-label="Fechar detalhes" className="rounded-md p-2 text-muted-foreground hover:bg-secondary"><X size={16}/></button></div><p className="mt-4 text-sm leading-6 text-muted-foreground">Organize esta tarefa no quadro e experimente o Propeller com dados fictícios.</p><div className="mt-4 flex flex-wrap gap-2">{selectedTask.labels.map((label) => <span key={label.id} className="rounded-md px-2 py-1 text-xs" style={{ backgroundColor: label.color.startsWith("var(") ? "color-mix(in srgb, var(--primary) 12%, transparent)" : `${label.color}20`, color: label.color }}>{label.name}</span>)}</div><p className="mt-4 text-xs text-muted-foreground">{selectedTask.completedAt ? `Concluída em ${selectedTask.completedAt.toLocaleString("pt-BR")}` : "Ainda não concluída"}</p><div className="mt-6 flex justify-end"><button type="button" onClick={() => setTaskCompleted(selectedTask.id, !selectedTask.completedAt)} className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground">{selectedTask.completedAt ? "Reabrir tarefa" : "Concluir tarefa"}</button></div></section></div>}
    </div>
  );
}

function DemoBoardColumn({ title, children }: { title: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `column:${title}` });
  return <section ref={setNodeRef} aria-label={`Coluna ${title}`} className={`min-w-0 rounded-md border border-transparent p-2 transition-colors ${isOver ? "border-primary/40 bg-primary/5" : ""}`}>{children}</section>;
}

function DashboardPreview() {
  return <div className="space-y-4" aria-label="Demonstração da dashboard">
    <div><p className="landing-mono text-[8px] uppercase tracking-[0.16em] text-muted-foreground">Visão geral</p><h2 className="landing-display mt-1 text-xl font-semibold tracking-tight sm:text-2xl">Bom dia, Luiza</h2><p className="mt-1 text-[10px] text-muted-foreground">Seu trabalho e seus prazos em um só lugar.</p></div>
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{([["Projetos ativos", "04", "bg-primary/10 text-primary"], ["Minhas tarefas", "08", "bg-secondary text-foreground"], ["Concluídas", "12", "bg-emerald-500/10 text-emerald-500"], ["Atrasadas", "02", "bg-rose-500/10 text-rose-400"]] as const).map(([label, count, tone]) => <div key={label} className={`rounded-md border border-border p-2.5 ${tone.split(" ")[0]}`}><p className="text-[8px] text-muted-foreground">{label}</p><p className={`mt-1 font-mono text-lg ${tone.split(" ")[1]}`}>{count}</p></div>)}</div>
    <div className="grid gap-3 lg:grid-cols-[1.15fr_0.85fr]">
      <section className="rounded-md border border-border bg-card"><div className="flex items-center justify-between border-b border-border px-3 py-2"><h3 className="text-[10px] font-semibold">Projetos recentes</h3><span className="text-[8px] text-primary">Ver todos</span></div>{[["Redesign do produto", "68%"], ["Lançamento de inverno", "42%"], ["Portal de clientes", "81%"]].map(([name, progress]) => <div key={name} className="border-b border-border px-3 py-2 last:border-0"><div className="flex justify-between text-[9px]"><span>{name}</span><span className="font-mono text-muted-foreground">{progress}</span></div><div className="mt-1.5 h-1 rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: progress }} /></div></div>)}</section>
      <section className="rounded-md border border-border bg-card"><div className="border-b border-border px-3 py-2"><h3 className="text-[10px] font-semibold">Minhas tarefas</h3></div>{["Revisar fluxo de convite", "Validar protótipo mobile", "Preparar apresentação"].map((title, index) => <div key={title} className="flex items-center gap-2 border-b border-border px-3 py-2 last:border-0"><Circle size={12} className="shrink-0 text-muted-foreground"/><span className="min-w-0 flex-1 truncate text-[9px]">{title}</span><span className={`shrink-0 text-[8px] ${index === 0 ? "text-rose-400" : "text-muted-foreground"}`}>{["Atrasada", "Hoje", "Amanhã"][index]}</span></div>)}</section>
    </div>
    <section className="rounded-md border border-border bg-card p-3"><div className="flex items-center justify-between"><h3 className="text-[10px] font-semibold">Produtividade · últimos 7 dias</h3><span className="landing-mono text-[8px] text-muted-foreground">12 concluídas</span></div><div className="mt-3 flex h-12 items-end gap-2">{[18, 30, 12, 40, 24, 35, 48].map((height, i) => <div key={i} className="flex flex-1 flex-col items-center gap-1"><div className="w-full max-w-8 rounded-t-sm bg-primary/75" style={{ height }} /><span className="text-[7px] text-muted-foreground">{["seg", "ter", "qua", "qui", "sex", "sáb", "dom"][i]}</span></div>)}</div></section>
  </div>;
}

function TaskPreview() {
  return <div className="mx-auto max-w-3xl overflow-hidden rounded-lg border border-border bg-card" aria-label="Demonstração do modal de tarefa">
    <div className="flex items-center justify-between border-b border-border px-4 py-2.5"><span className="rounded-sm bg-secondary px-2 py-1 text-[9px] text-muted-foreground">Tarefa · Redesign do produto</span><div className="flex gap-1"><button type="button" aria-label="Excluir tarefa demonstrativa" className="rounded-sm p-1.5 text-muted-foreground hover:bg-rose-500/10 hover:text-rose-400"><Trash2 size={13}/></button><button type="button" aria-label="Fechar demonstração" className="rounded-sm p-1.5 text-muted-foreground hover:bg-secondary"><X size={13}/></button></div></div>
    <div className="grid md:grid-cols-[1.15fr_0.85fr]">
      <div className="space-y-3 p-4"><div><h2 className="text-sm font-semibold leading-5">Refinar fluxo de onboarding para novos clientes</h2><p className="mt-1 text-[8px] text-muted-foreground">Criada em 20 nov. 2026 · Atualizada recentemente</p></div><div className="flex flex-wrap gap-1"><span className="rounded-sm bg-primary/10 px-2 py-1 text-[8px] text-primary">Produto</span><span className="rounded-sm bg-secondary px-2 py-1 text-[8px] text-muted-foreground">Alta prioridade</span></div><div className="rounded-sm border border-border p-2.5"><h3 className="text-[9px] font-semibold">Descrição</h3><p className="mt-1 text-[8px] leading-4 text-muted-foreground">Simplificar as primeiras etapas e deixar claro o próximo passo para cada novo cliente.</p><button type="button" className="mt-2 text-[8px] font-medium text-primary">Salvar descrição</button></div><div className="grid grid-cols-2 gap-2 text-[8px]"><div className="rounded-sm border border-border p-2"><span className="text-muted-foreground">Coluna</span><p className="mt-1">Em andamento</p></div><div className="rounded-sm border border-border p-2"><span className="text-muted-foreground">Data de entrega</span><p className="mt-1">05 dez. 2026</p></div></div></div>
      <aside className="border-t border-border bg-background/40 p-4 md:border-l md:border-t-0"><h3 className="flex items-center gap-1.5 text-[9px] font-semibold"><CheckCircle2 size={12}/> Comentários e atividade</h3><div className="mt-3 space-y-3"><p className="border-l border-primary/50 pl-2 text-[8px] leading-4"><strong>Marcos Alves</strong> atualizou o fluxo de onboarding.<span className="block text-muted-foreground">Hoje, 10:24</span></p><p className="border-l border-border pl-2 text-[8px] leading-4"><strong>Luiza Costa</strong> Podemos revisar o primeiro passo?<span className="block text-muted-foreground">Ontem, 16:40</span></p></div><div className="mt-4 flex items-center gap-1.5 border-t border-border pt-3"><span className="flex-1 rounded-sm border border-border px-2 py-1.5 text-[8px] text-muted-foreground">Escrever comentário...</span><span className="rounded-sm bg-primary p-1.5 text-white"><CircleCheck size={11}/></span></div></aside>
    </div>
  </div>;
}
