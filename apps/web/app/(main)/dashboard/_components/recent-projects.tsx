"use client";

import { ChevronLeft, ChevronRight, FolderKanban } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

export interface RecentProject {
  id: string;
  name: string;
  description: string | null;
  isPinned: boolean;
  taskCount: number;
  progress: number;
}

export function RecentProjects({ projects }: { projects: RecentProject[] }) {
  const [page, setPage] = useState(0);
  const pageSize = 3;
  const pageCount = Math.ceil(projects.length / pageSize);
  const visibleProjects = projects.slice(page * pageSize, (page + 1) * pageSize);

  useEffect(() => {
    setPage((current) => Math.min(current, Math.max(0, pageCount - 1)));
  }, [pageCount]);

  return (
    <article className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
        <div>
          <h2 className="font-semibold">Seus projetos</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Acompanhe o andamento do trabalho.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {pageCount > 1 && (
            <>
              <span className="hidden text-xs text-muted-foreground sm:inline">
                {page * pageSize + 1}–{Math.min((page + 1) * pageSize, projects.length)} de {projects.length}
              </span>
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(0, current - 1))}
                disabled={page === 0}
                aria-label="Projetos anteriores"
                className="grid size-9 place-items-center rounded-lg border border-border text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
                disabled={page >= pageCount - 1}
                aria-label="Mais projetos"
                className="grid size-9 place-items-center rounded-lg border border-border text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </>
          )}
          <Link href="/projects" className="text-sm font-medium text-primary hover:underline">
            Ver todos
          </Link>
        </div>
      </div>

      {projects.length ? (
        <ul className="divide-y divide-border">
          {visibleProjects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                className="block px-5 py-4 transition hover:bg-secondary/50 sm:px-6"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-medium">{project.name}</h3>
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                      {project.description || `${project.taskCount} tarefas`}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                    {project.progress}%
                  </span>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${project.progress}%` }}
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-6 py-12 text-center">
          <FolderKanban className="mx-auto text-muted-foreground" size={24} />
          <p className="mt-3 text-sm font-medium">Nenhum projeto ainda</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Crie um projeto para começar a organizar suas tarefas.
          </p>
          <Link href="/projects" className="mt-4 inline-flex text-sm font-semibold text-primary hover:underline">
            Criar primeiro projeto
          </Link>
        </div>
      )}
    </article>
  );
}
