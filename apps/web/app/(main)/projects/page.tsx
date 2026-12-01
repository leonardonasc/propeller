import { FolderKanban } from "lucide-react";
import Link from "next/link";
import { getActiveProjectCount, getProjects } from "../../src/services/projects";
import { getUser } from "../../src/services/users";
import ProjectCreateButton from "./project-create-button";
import { EmptyProjects } from "./_components/empty-projects";
import { ProjectList } from "./_components/project-list";
import { PageHeader } from "../_components/page-header";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ archived?: string; view?: string }> }) {
  const params = await searchParams;
  const view = params.view === "all" ? "all" : params.archived === "true" ? "archived" : "active";
  const archived = view === "archived";
  const projectsRequest = view === "all"
    ? Promise.all([getProjects(), getProjects(true), getActiveProjectCount()]).then(([active, archivedProjects, activeProjectCount]) => ({
        projects: [...active, ...archivedProjects],
        activeProjectCount,
      }))
    : archived
      ? Promise.all([getProjects(true), getActiveProjectCount()]).then(([projects, activeProjectCount]) => ({
          projects,
          activeProjectCount,
        }))
      : Promise.all([getProjects(), getActiveProjectCount()]).then(([projects, activeProjectCount]) => ({
          projects,
          activeProjectCount,
        }));
  const [projectData, user] = await Promise.all([projectsRequest, getUser()]);
  const { projects, activeProjectCount } = projectData;
  const isFree = user.plan !== "premium";

  const projectActions = view !== "archived" && projects.length > 0
    ? <ProjectCreateButton disabled={isFree && activeProjectCount >= 2} />
    : undefined;
  const title = view === "all" ? "Todos os projetos" : archived ? "Projetos arquivados" : "Projetos";
  const description = view === "all"
    ? "Veja seus projetos ativos e arquivados em uma única lista."
    : archived
      ? "Projetos guardados para consultar ou restaurar depois."
      : "Organize seu trabalho e acompanhe o que está sendo construído.";
  const projectTabs = (
    <nav
      key="project-tabs"
      aria-label="Filtrar projetos"
      className="flex w-fit shrink-0 items-center gap-1 rounded-xl border border-border bg-card p-1"
    >
      <Link
        href="/projects"
        aria-current={view === "active" ? "page" : undefined}
        className={`rounded-lg px-1.5 py-2 text-sm font-medium transition sm:px-3 ${view === "active" ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
      >
        Ativos ({activeProjectCount})
      </Link>
      <Link
        href="/projects?archived=true"
        aria-current={view === "archived" ? "page" : undefined}
        className={`rounded-lg px-1.5 py-2 text-sm font-medium transition sm:px-3 ${view === "archived" ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
      >
        Arquivados
      </Link>
      <Link
        href="/projects?view=all"
        aria-current={view === "all" ? "page" : undefined}
        className={`rounded-lg px-1.5 py-2 text-sm font-medium transition sm:px-3 ${view === "all" ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
      >
        Todos
      </Link>
    </nav>
  );

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Workspace"
        icon={FolderKanban}
        title={title}
        description={description}
        actions={projectActions}
      />

      {view !== "archived" && isFree && activeProjectCount >= 2 && (
        <p role="status" className="rounded-lg border border-warning/20 bg-warning/5 px-4 py-3 text-sm text-muted-foreground">
          Você atingiu o limite do plano Free. Arquive um projeto para liberar uma vaga.
        </p>
      )}

      {projects.length ? (
        <ProjectList key={view} projects={projects} view={view} toolbarStart={projectTabs} />
      ) : (
        <>
          {projectTabs}
          {archived ? (
            <div className="rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center"><p className="font-medium">Nenhum projeto arquivado</p><p className="mt-1 text-sm text-muted-foreground">Quando arquivar um projeto, ele aparecerá aqui.</p></div>
          ) : (
            <EmptyProjects />
          )}
        </>
      )}
    </div>
  );
}
