import { CheckCircle2, CircleAlert, ClipboardList, FolderKanban, ListTodo, Circle } from "lucide-react";
import Link from "next/link";
import { getProjects } from "../../src/services/projects";
import { getUser } from "../../src/services/users";
import { getProjectLastActivity } from "../../src/schemas/project";
import type { DashboardTask } from "../../src/types";
import { DashboardHeader } from "./_components/dashboard-header";
import { RecentProjects } from "./_components/recent-projects";

const dateLabel = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });

export default async function DashboardPage() {
  const [user, projects] = await Promise.all([getUser(), getProjects()]);
  const tasks = projects.flatMap((project) => (project.tasks ?? []).filter((task) => !task.archivedAt).map((task) => ({ ...task, projectName: project.name, projectId: project.id })));
  const now = Date.now();
  const myTasks = tasks.filter((task) => task.assignees.some((assignee) => assignee.id === user?.id));
  const completed = myTasks.filter((task) => task.completedAt !== null).length;
  const overdueTasks = myTasks.filter((task) => !task.completedAt && task.dueDate && task.dueDate.getTime() < now);
  const dueTasks = myTasks.filter((task) => !task.completedAt && task.dueDate && task.dueDate.getTime() >= now)
    .sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime()).slice(0, 6);
  const undatedTasks = myTasks.filter((task) => !task.completedAt && !task.dueDate).slice(0, 6);
  const completion = myTasks.length ? Math.round((completed / myTasks.length) * 100) : 0;
  const weekStart = new Date(); weekStart.setHours(0, 0, 0, 0); weekStart.setDate(weekStart.getDate() - 6);
  const completedThisWeek = myTasks.filter((task) => task.completedAt && task.completedAt.getTime() >= weekStart.getTime());
  const weekly = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart); date.setDate(date.getDate() + index);
    return { date, count: completedThisWeek.filter((task) => task.completedAt?.toDateString() === date.toDateString()).length };
  });
  const recentProjects = [...projects]
    .sort((first, second) =>
      Number(second.isPinned) - Number(first.isPinned) ||
      getProjectLastActivity(second) - getProjectLastActivity(first),
    )
    .map((project) => {
    const projectTasks = (project.tasks ?? []).filter((task) => !task.archivedAt);
    const done = projectTasks.filter((task) => task.completedAt !== null).length;
    return {
      id: project.id,
      name: project.name,
      description: project.description,
      isPinned: project.isPinned,
      taskCount: projectTasks.length,
      progress: projectTasks.length ? Math.round((done / projectTasks.length) * 100) : 0,
    };
  });

  return (
    <div className="space-y-7">
      <DashboardHeader userName={user?.name ?? "Olá"} />
      <section aria-label="Resumo do workspace" className="grid divide-y divide-border border-y border-border sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
        <SummaryCard label="Projetos ativos" value={String(projects.length)} detail="Projetos em andamento" icon={<FolderKanban size={18} />} href="/projects" />
        <SummaryCard label="Minhas tarefas abertas" value={String(myTasks.length - completed)} detail="Atribuídas a você" icon={<ListTodo size={18} />} href="/projects" />
        <SummaryCard label="Concluídas nas minhas tarefas" value={String(completed)} detail={`${completion}% das tarefas atribuídas`} icon={<CheckCircle2 size={18} />} href="/projects" />
        <SummaryCard label="Tarefas atrasadas" value={String(overdueTasks.length)} detail={overdueTasks.length ? "Atribuídas a você" : "Nenhuma tarefa vencida"} icon={<CircleAlert size={18} />} href="/projects" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <RecentProjects projects={recentProjects} />

        <article className="min-w-0 rounded-lg border border-border px-4 py-4">
          <div className="border-b border-border px-1 pb-3"><h2 className="font-semibold">Minhas tarefas</h2><p className="mt-1 text-sm text-muted-foreground">Atrasadas primeiro, depois os próximos prazos.</p></div>
          {overdueTasks.length || dueTasks.length || undatedTasks.length ? <ul className="divide-y divide-border px-3">{[...overdueTasks.sort((a,b) => a.dueDate!.getTime()-b.dueDate!.getTime()), ...dueTasks, ...undatedTasks].slice(0,7).map((task) => <UpcomingTask key={task.id} task={task} overdue={Boolean(task.dueDate && task.dueDate.getTime() < now)} />)}</ul> : <div className="px-3 py-10 text-center"><ClipboardList className="mx-auto text-muted-foreground" size={22}/><p className="mt-3 text-sm font-medium">Tudo em dia</p><p className="mt-1 text-xs text-muted-foreground">Tarefas atribuídas aparecerão aqui.</p></div>}
        </article>
      </section>
      <section className="rounded-lg border border-border px-4 py-4" aria-labelledby="productivity-title">
        <div className="flex items-start justify-between px-3"><div><h2 id="productivity-title" className="font-semibold">Produtividade</h2><p className="mt-1 text-sm text-muted-foreground">Tarefas atualmente atribuídas a você, concluídas nos últimos sete dias.</p></div><span className="font-mono text-xs text-muted-foreground">{completedThisWeek.length} total</span></div>
        {completedThisWeek.length ? <div className="mt-4 grid grid-cols-7 items-end gap-2" role="img" aria-label={`Conclusões por dia: ${weekly.map((day) => `${day.date.toLocaleDateString("pt-BR", { weekday: "short" })} ${day.count}`).join(", ")}`}>
          {weekly.map(({ date, count }) => <div key={date.toISOString()} className="flex h-16 flex-col items-center justify-end gap-1.5"><span className="font-mono text-[10px] text-muted-foreground">{count || ""}</span><div className="w-full max-w-10 rounded-t bg-success/75" style={{ height: `${Math.max(2, (count / Math.max(1, ...weekly.map((day) => day.count))) * 36)}px` }} /><span className="text-[10px] text-muted-foreground">{new Intl.DateTimeFormat("pt-BR", { weekday: "short" }).format(date)}</span></div>)}
        </div> : <p className="mt-4 px-3 text-xs text-muted-foreground">Nenhuma tarefa concluída nos últimos sete dias.</p>}
      </section>
    </div>
  );
}

function SummaryCard({ label, value, detail, icon, href }: { label: string; value: string; detail: string; icon: React.ReactNode; href: string }) {
  return <Link href={href} className="group flex min-w-0 items-start gap-3 px-3 py-4 transition hover:bg-secondary/60 sm:px-4"><span className="mt-1 shrink-0 text-muted-foreground group-hover:text-primary">{icon}</span><span className="min-w-0 flex-1"><span className="block text-2xl font-semibold tracking-tight">{value}</span><span className="mt-1 block truncate text-xs font-medium">{label}</span><span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{detail}</span></span></Link>;
}

function UpcomingTask({ task, overdue }: { task: DashboardTask; overdue: boolean }) {
  return <li><Link href={`/projects/${task.projectId}?task=${encodeURIComponent(task.id)}`} className="flex items-center gap-3 px-2 py-3 transition hover:bg-secondary/50"><Circle size={15} className="shrink-0 text-muted-foreground"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{task.title}</span><span className="mt-1 block truncate text-xs text-muted-foreground">{task.projectName}{task.labels.length ? ` · ${task.labels.map((label) => label.name).join(", ")}` : ""}</span></span><time className={`shrink-0 text-xs font-medium ${overdue ? "text-danger" : "text-muted-foreground"}`}>{task.dueDate ? dateLabel.format(task.dueDate) : "Sem prazo"}</time></Link></li>;
}
