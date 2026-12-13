import { getActiveProjectCount, getProjects } from "../../src/services/projects";
import { getUser } from "../../src/services/users";
import ProjectCreateButton from "./project-create-button";
import { EmptyProjects } from "./_components/empty-projects";
import { ProjectList } from "./_components/project-list";
import { UnderlineTabs } from "../_components/underline-tabs";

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
  const projectTabs = <UnderlineTabs label="Filtrar projetos" items={[
    { id: "active", label: "Ativos", count: activeProjectCount, selected: view === "active", href: "/projects" },
    { id: "archived", label: "Arquivados", selected: view === "archived", href: "/projects?archived=true" },
    { id: "all", label: "Todos", selected: view === "all", href: "/projects?view=all" },
  ]} />;

  return (
    <div className="space-y-7 pb-8">
      <header className="flex flex-col justify-between gap-5 border-b border-border pb-6 sm:flex-row sm:items-end">
        <div className="min-w-0">
          <p className="mb-2 text-xs font-medium text-primary">Workspace <span className="px-1.5 text-muted-foreground">/</span> Planejamento</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
        </div>
        {projectActions && <div className="shrink-0">{projectActions}</div>}
      </header>

      {view !== "archived" && isFree && activeProjectCount >= 2 && (
        <p role="status" className="border-l-2 border-warning px-3 py-2 text-sm text-muted-foreground">
          Você atingiu o limite do plano Free. Arquive um projeto para liberar uma vaga.
        </p>
      )}

      {projects.length ? (
        <ProjectList key={view} projects={projects} view={view} toolbarStart={projectTabs} />
      ) : (
        <>
          <div>{projectTabs}</div>
          {archived ? (
            <div className="border-y border-border px-6 py-12 text-center"><p className="font-medium">Nenhum projeto arquivado</p><p className="mt-1 text-sm text-muted-foreground">Quando arquivar um projeto, ele aparecerá aqui.</p></div>
          ) : (
            <EmptyProjects />
          )}
        </>
      )}
    </div>
  );
}
