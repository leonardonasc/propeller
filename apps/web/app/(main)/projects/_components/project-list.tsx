"use client";

import {
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  ListFilter,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { getProjectLastActivity, type Project } from "../../../src/schemas/project";
import {
  deleteProjects,
  reorderProjects,
  setProjectsArchived,
} from "../../../src/services/projects-client";
import { ProjectCard } from "./project-card";
import { showProjectDeletionToast } from "./project-deletion-toast";

type SortMode =
  | "updated"
  | "created-newest"
  | "created-oldest"
  | "name-asc"
  | "name-desc"
  | "most-tasks"
  | "custom";
type ProjectListView = "active" | "archived" | "all";

const sortOptions: { value: SortMode; label: string }[] = [
  { value: "updated", label: "Atividade recente" },
  { value: "created-newest", label: "Criação: mais recente" },
  { value: "created-oldest", label: "Criação: mais antiga" },
  { value: "name-asc", label: "Nome: A–Z" },
  { value: "name-desc", label: "Nome: Z–A" },
  { value: "most-tasks", label: "Mais tarefas" },
  { value: "custom", label: "Ordem personalizada" },
];

const actionButtonClass =
  "inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium transition hover:border-primary/50 hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50";

function compareUpdated(first: Project, second: Project) {
  return getProjectLastActivity(second) - getProjectLastActivity(first);
}

function comparePosition(first: Project, second: Project) {
  return (
    first.position - second.position ||
    compareUpdated(first, second) ||
    first.name.localeCompare(second.name, "pt-BR", { sensitivity: "base" })
  );
}

export function ProjectList({
  projects,
  view = "active",
  toolbarActions,
}: {
  projects: Project[];
  view?: ProjectListView;
  toolbarActions?: ReactNode;
}) {
  const router = useRouter();
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [sortMode, setSortMode] = useState<SortMode>("updated");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [savingOrder, setSavingOrder] = useState(false);
  const [bulkPending, setBulkPending] = useState(false);
  const pageSize = 6;
  const archived = view === "archived";
  const allProjects = view === "all";
  const availableSortOptions = allProjects
    ? sortOptions.filter((option) => option.value !== "custom")
    : sortOptions;

  useEffect(() => {
    if (!sortMenuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !sortMenuRef.current?.contains(event.target)
      ) {
        setSortMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setSortMenuOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [sortMenuOpen]);

  const sortedProjects = useMemo(() => {
    const ordered = [...projects];
    switch (sortMode) {
      case "created-newest":
        ordered.sort((first, second) => second.createdAt.getTime() - first.createdAt.getTime());
        break;
      case "created-oldest":
        ordered.sort((first, second) => first.createdAt.getTime() - second.createdAt.getTime());
        break;
      case "name-asc":
        ordered.sort((first, second) => first.name.localeCompare(second.name, "pt-BR", { sensitivity: "base" }));
        break;
      case "name-desc":
        ordered.sort((first, second) => second.name.localeCompare(first.name, "pt-BR", { sensitivity: "base" }));
        break;
      case "most-tasks":
        ordered.sort(
          (first, second) =>
            (second.tasks?.length ?? 0) - (first.tasks?.length ?? 0) ||
            compareUpdated(first, second),
        );
        break;
      case "custom":
        ordered.sort(comparePosition);
        break;
      case "updated":
        ordered.sort(compareUpdated);
        break;
    }
    return ordered;
  }, [projects, sortMode]);

  const normalizedQuery = query.trim().toLocaleLowerCase("pt-BR");
  const filteredProjects = normalizedQuery
    ? sortedProjects.filter((project) =>
        `${project.name} ${project.description ?? ""}`
          .toLocaleLowerCase("pt-BR")
          .includes(normalizedQuery),
      )
    : sortedProjects;
  const pageCount = Math.max(1, Math.ceil(filteredProjects.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visibleProjects = filteredProjects.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const allVisibleSelected =
    visibleProjects.length > 0 &&
    visibleProjects.every((project) => selectedIds.has(project.id));
  const selectedActiveIds = projects
    .filter((project) => selectedIds.has(project.id) && !project.archivedAt)
    .map((project) => project.id);
  const selectedArchivedIds = projects
    .filter((project) => selectedIds.has(project.id) && project.archivedAt)
    .map((project) => project.id);

  function toggleSelection(projectId: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  }

  function toggleVisibleSelection() {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const project of visibleProjects) {
        if (allVisibleSelected) next.delete(project.id);
        else next.add(project.id);
      }
      return next;
    });
  }

  function cancelSelection() {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }

  async function moveProject(projectId: string, direction: -1 | 1) {
    const currentIndex = sortedProjects.findIndex((project) => project.id === projectId);
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= sortedProjects.length) return;

    const currentProject = sortedProjects[currentIndex];
    const targetProject = sortedProjects[targetIndex];
    if (!currentProject || !targetProject) return;

    const reordered = [...sortedProjects];
    reordered[currentIndex] = targetProject;
    reordered[targetIndex] = currentProject;

    setSavingOrder(true);
    try {
      await reorderProjects(
        reordered.map((project) => project.id),
        archived,
      );
      toast.success("Ordem dos projetos atualizada.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível reordenar os projetos.");
    } finally {
      setSavingOrder(false);
    }
  }

  async function updateSelectedArchiveState(
    ids: string[],
    sourceArchived: boolean,
    archived: boolean,
  ) {
    setBulkPending(true);
    try {
      await setProjectsArchived(ids, sourceArchived, archived);
      setSelectedIds((current) => {
        const next = new Set(current);
        for (const id of ids) next.delete(id);
        return next;
      });
      toast.success(archived ? "Projetos arquivados." : "Projetos restaurados.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar os projetos.");
    } finally {
      setBulkPending(false);
    }
  }

  async function deleteSelectedProjects() {
    const ids = [...selectedIds].filter((id) =>
      projects.some((project) => project.id === id),
    );
    if (ids.length === 0) return;
    const itemLabel = ids.length === 1 ? "este projeto" : "estes projetos";
    const confirmed = window.confirm(
      `Excluir ${itemLabel}? Será possível restaurar por 10 segundos; depois, a exclusão será permanente.`,
    );
    if (!confirmed) return;

    setBulkPending(true);
    try {
      const deleted = await deleteProjects(ids, allProjects ? undefined : archived);
      cancelSelection();
      router.refresh();
      showProjectDeletionToast(deleted, () => router.refresh());
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir os projetos.");
    } finally {
      setBulkPending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative block w-full min-w-0 sm:w-[calc((100%_-_0.75rem)/2)] xl:w-[calc((100%_-_1.5rem)/3)]">
          <Search
            size={17}
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Buscar projetos por nome ou descrição..."
            aria-label="Buscar projetos"
            className="h-10 w-full rounded-lg border border-input bg-card pl-10 pr-3.5 text-sm text-card-foreground shadow-sm outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-4 focus:ring-primary/10"
          />
        </label>

        <div className="relative" ref={sortMenuRef}>
          <button
            type="button"
            onClick={() => setSortMenuOpen((open) => !open)}
            aria-label="Organizar projetos"
            aria-expanded={sortMenuOpen}
            aria-controls="project-sort-options"
            title="Organizar projetos"
            className="inline-flex size-10 items-center justify-center rounded-lg border border-input bg-card text-muted-foreground shadow-sm transition hover:border-primary/50 hover:text-foreground"
          >
            <ListFilter size={17} aria-hidden="true" />
          </button>
          {sortMenuOpen && (
            <div
              id="project-sort-options"
              role="group"
              aria-label="Organizar projetos"
              className="absolute right-0 top-12 z-30 w-56 rounded-xl border border-border bg-card p-2 shadow-xl"
            >
              <p className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                Organizar por
              </p>
              {availableSortOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={sortMode === option.value}
                  onClick={() => {
                    setSortMode(option.value);
                    setPage(1);
                    setSortMenuOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm transition hover:bg-secondary"
                >
                  {option.label}
                  {sortMode === option.value && <Check size={15} aria-hidden="true" />}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => (selectionMode ? cancelSelection() : setSelectionMode(true))}
          aria-pressed={selectionMode}
          className={actionButtonClass}
        >
          {selectionMode ? "Cancelar seleção" : "Selecionar"}
        </button>

        {selectionMode && (
          <>
            <button
              type="button"
              onClick={toggleVisibleSelection}
              className={actionButtonClass}
            >
              {allVisibleSelected ? "Desmarcar página" : "Selecionar página"}
            </button>
            {selectedIds.size > 0 && (
              <>
                <span className="text-sm text-muted-foreground" role="status">
                  {selectedIds.size} selecionado(s)
                </span>
                {selectedActiveIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void updateSelectedArchiveState(selectedActiveIds, false, true)}
                    disabled={bulkPending}
                    className={actionButtonClass}
                  >
                    <Archive size={15} />
                    {allProjects ? `Arquivar (${selectedActiveIds.length})` : "Arquivar"}
                  </button>
                )}
                {selectedArchivedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void updateSelectedArchiveState(selectedArchivedIds, true, false)}
                    disabled={bulkPending}
                    className={actionButtonClass}
                  >
                    <RotateCcw size={15} />
                    {allProjects ? `Restaurar (${selectedArchivedIds.length})` : "Restaurar"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void deleteSelectedProjects()}
                  disabled={bulkPending}
                  className={actionButtonClass}
                >
                  <Trash2 size={15} />
                  Excluir
                </button>
              </>
            )}
          </>
        )}

        {toolbarActions && <div className="flex shrink-0 flex-wrap items-center gap-2">{toolbarActions}</div>}
      </div>

      {sortMode === "custom" && (
        <p className="text-xs text-muted-foreground" role="status">
          Use as setas nos cartões para mudar a ordem. Limpe a busca para reordenar.
        </p>
      )}

      {filteredProjects.length ? (
        <section aria-label="Projetos filtrados" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleProjects.map((project) => {
            const index = sortedProjects.findIndex((item) => item.id === project.id);
            return (
              <ProjectCard
                key={project.id}
                id={project.id}
                name={project.name}
                description={project.description}
                archived={Boolean(project.archivedAt)}
                selection={
                  selectionMode
                    ? {
                        selected: selectedIds.has(project.id),
                        onToggle: () => toggleSelection(project.id),
                      }
                    : undefined
                }
                customOrder={
                  sortMode === "custom" && !allProjects
                    ? {
                        canMoveUp: index > 0,
                        canMoveDown: index < sortedProjects.length - 1,
                        disabled: savingOrder || Boolean(normalizedQuery),
                        onMoveUp: () => void moveProject(project.id, -1),
                        onMoveDown: () => void moveProject(project.id, 1),
                      }
                    : undefined
                }
              />
            );
          })}
        </section>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <p className="font-medium">Nenhum projeto encontrado</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Tente buscar por outro nome ou descrição.
          </p>
        </div>
      )}
      {filteredProjects.length > pageSize && (
        <nav aria-label="Paginação dos projetos" className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={currentPage === 1}
            aria-label="Página anterior"
            title="Página anterior"
            className="grid size-10 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <span className="text-sm text-muted-foreground">
            Página {currentPage} de {pageCount}
          </span>
          <button
            type="button"
            onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
            disabled={currentPage === pageCount}
            aria-label="Próxima página"
            title="Próxima página"
            className="grid size-10 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </nav>
      )}
    </div>
  );
}
