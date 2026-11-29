import { FolderKanban } from "lucide-react";
import Link from "next/link";
import { headers } from "next/headers";
import { getProjects } from "../../src/services/projects";
import { getUser } from "../../src/services/users";
import ProjectCreateButton from "./project-create-button";
import { EmptyProjects } from "./_components/empty-projects";
import { ProjectList } from "./_components/project-list";
import { PageHeader } from "../_components/page-header";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ archived?: string }> }) {
  const archived = (await searchParams).archived === "true";
  const projects = await getProjects(archived);
  const cookie = (await headers()).get("cookie") || "";
  const user = await getUser({ cookie });
  const isFree = user.plan !== "premium";

  const projectActions = !archived && projects.length > 0
    ? <ProjectCreateButton disabled={isFree && projects.length >= 2} />
    : undefined;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Workspace"
        icon={FolderKanban}
        title={archived ? "Projetos arquivados" : "Projetos"}
        description={archived ? "Projetos guardados para consultar ou restaurar depois." : "Organize seu trabalho e acompanhe o que está sendo construído."}
        actions={projectActions}
      />

      <nav
        aria-label="Projetos ativos e arquivados"
        className="flex w-fit items-center gap-1 rounded-xl border border-border bg-card p-1"
      >
        <Link
          href="/projects"
          aria-current={!archived ? "page" : undefined}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${!archived ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
        >
          Ativos
        </Link>
        <Link
          href="/projects?archived=true"
          aria-current={archived ? "page" : undefined}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition ${archived ? "bg-primary/10 text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
        >
          Arquivados
        </Link>
      </nav>

      {!archived && <p className="text-xs text-muted-foreground">{isFree ? `${projects.length} de 2 projetos ativos` : `${projects.length} projetos ativos`}</p>}
      {!archived && isFree && projects.length >= 2 && (
        <p role="status" className="rounded-lg border border-warning/20 bg-warning/5 px-4 py-3 text-sm text-muted-foreground">
          Você atingiu o limite do plano Free. Arquive um projeto para liberar uma vaga.
        </p>
      )}

      {projects.length ? (
        <ProjectList projects={projects} archived={archived} />
      ) : archived ? (
        <div className="rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center"><p className="font-medium">Nenhum projeto arquivado</p><p className="mt-1 text-sm text-muted-foreground">Quando arquivar um projeto, ele aparecerá aqui.</p></div>
      ) : (
        <EmptyProjects />
      )}
    </div>
  );
}
