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
  LayoutGrid,
  List,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { getProjectLastActivity, type Project } from "../../../src/schemas/project";
import {
  deleteProjects,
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
  | "most-tasks";
type ProjectListView = "active" | "archived" | "all";
const PROJECT_LAYOUT_STORAGE_KEY = "propeller-project-layout";

const sortOptions: { value: SortMode; label: string }[] = [
  { value: "updated", label: "Atividade recente" },
  { value: "created-newest", label: "Criação: mais recente" },
  { value: "created-oldest", label: "Criação: mais antiga" },
  { value: "name-asc", label: "Nome: A–Z" },
  { value: "name-desc", label: "Nome: Z–A" },
  { value: "most-tasks", label: "Mais tarefas" },
];

const actionButtonClass =
  "inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium transition hover:border-primary/50 hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50";

function compareUpdated(first: Project, second: Project) {
  return getProjectLastActivity(second) - getProjectLastActivity(first);
}

export function ProjectList({
  projects,
  view = "active",
  toolbarStart,
  toolbarActions,
}: {
  projects: Project[];
  view?: ProjectListView;
  toolbarStart?: ReactNode;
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
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null);
  const [bulkPending, setBulkPending] = useState(false);
  const [layout, setLayout] = useState<"list" | "grid">("list");
  useEffect(() => {
    const storedLayout = window.localStorage.getItem(PROJECT_LAYOUT_STORAGE_KEY);
    if (storedLayout === "list" || storedLayout === "grid") setLayout(storedLayout);
  }, []);
  function changeLayout(nextLayout: "list" | "grid") {
    setLayout(nextLayout);
    window.localStorage.setItem(PROJECT_LAYOUT_STORAGE_KEY, nextLayout);
  }
  const pageSize = 6;
  const archived = view === "archived";
  const allProjects = view === "all";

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
      case "updated":
        ordered.sort(compareUpdated);
        break;
    }
    ordered.sort((first, second) => Number(second.isPinned) - Number(first.isPinned));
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
  const ownedVisibleProjects = visibleProjects.filter(
    (project) => project.accessRole === "owner",
  );
  const allVisibleSelected =
    ownedVisibleProjects.length > 0 &&
    ownedVisibleProjects.every((project) => selectedIds.has(project.id));
  const selectedActiveIds = projects
    .filter((project) => project.accessRole === "owner" && selectedIds.has(project.id) && !project.archivedAt)
    .map((project) => project.id);
  const selectedArchivedIds = projects
    .filter((project) => project.accessRole === "owner" && selectedIds.has(project.id) && project.archivedAt)
    .map((project) => project.id);
  const ownedProjectCount = projects.filter((project) => project.accessRole === "owner").length;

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
        if (project.accessRole !== "owner") continue;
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

  async function updateSelectedArchiveState(
    ids: string[],
    sourceArchived: boolean,
    archived: boolean,
  ) {
    setBulkPending(true);
    try {
      await setProjectsArchived(ids, sourceArchived, archived);
      window.dispatchEvent(new Event("propeller:projects-changed"));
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

  function requestDeleteSelectedProjects() {
    const ids = [...selectedIds].filter((id) =>
      projects.some((project) => project.id === id && project.accessRole === "owner"),
    );
    if (ids.length > 0) setPendingDeleteIds(ids);
  }

  async function deleteSelectedProjects() {
    const ids = pendingDeleteIds;
    if (!ids?.length || bulkPending) return;
    setBulkPending(true);
    try {
      const deleted = await deleteProjects(ids, allProjects ? undefined : archived);
      setPendingDeleteIds(null);
      cancelSelection();
      window.dispatchEvent(new Event("propeller:projects-changed"));
      router.refresh();
      showProjectDeletionToast(deleted, () => {
        window.dispatchEvent(new Event("propeller:projects-changed"));
        router.refresh();
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir os projetos.");
    } finally {
      setBulkPending(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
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
            className="h-9 w-full rounded-md border border-input bg-transparent pl-9 pr-3 text-sm text-card-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary"
          />
        </label>

        <div className="relative" ref={sortMenuRef}>
          {ownedProjectCount > 0 && <button
            type="button"
            onClick={() => setSortMenuOpen((open) => !open)}
            aria-label="Organizar projetos"
            aria-expanded={sortMenuOpen}
            aria-controls="project-sort-options"
            title="Organizar projetos"
            className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            <ListFilter size={17} aria-hidden="true" />
          </button>}
          {sortMenuOpen && (
            <div
              id="project-sort-options"
              role="group"
              aria-label="Organizar projetos"
              className="absolute left-0 top-10 z-30 w-56 rounded-lg border border-border bg-popover p-1.5 shadow-xl"
            >
              <p className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">
                Organizar por
              </p>
              {sortOptions.map((option) => (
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

        {toolbarStart}

        <div className="ml-auto flex items-center rounded-md bg-secondary/70 p-0.5" role="group" aria-label="Visualização de projetos">
          <button type="button" onClick={() => changeLayout("list")} aria-label="Visualização em lista" aria-pressed={layout === "list"} className={`grid size-8 place-items-center rounded ${layout === "list" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}><List size={16}/></button>
          <button type="button" onClick={() => changeLayout("grid")} aria-label="Visualização em grade" aria-pressed={layout === "grid"} className={`grid size-8 place-items-center rounded ${layout === "grid" ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground"}`}><LayoutGrid size={16}/></button>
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
              disabled={ownedVisibleProjects.length === 0}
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
                  onClick={requestDeleteSelectedProjects}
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

      {filteredProjects.length ? (
        <section aria-label="Projetos filtrados" className={layout === "list" ? "divide-y divide-border border-y border-border" : "grid gap-3 sm:grid-cols-2 xl:grid-cols-3"}>
          {visibleProjects.map((project) => {
            return (
              <ProjectCard
                key={project.id}
                id={project.id}
                name={project.name}
                description={project.description}
                accessRole={project.accessRole}
                isPinned={project.isPinned}
                archived={Boolean(project.archivedAt)}
                layout={layout}
                selection={
                  selectionMode && project.accessRole === "owner"
                    ? {
                        selected: selectedIds.has(project.id),
                        onToggle: () => toggleSelection(project.id),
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
      {pendingDeleteIds && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-projects-title"
            aria-describedby="delete-projects-description"
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl"
          >
            <h2 id="delete-projects-title" className="text-lg font-semibold">
              Excluir {pendingDeleteIds.length === 1 ? "projeto selecionado" : `${pendingDeleteIds.length} projetos selecionados`}?
            </h2>
            <p id="delete-projects-description" className="mt-2 text-sm leading-6 text-muted-foreground">
              Será possível restaurar por 10 segundos. Depois desse prazo, a exclusão será permanente.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteIds(null)}
                disabled={bulkPending}
                className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void deleteSelectedProjects()}
                disabled={bulkPending}
                className="rounded-lg bg-danger px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:cursor-wait disabled:opacity-50"
              >
                {bulkPending ? "Excluindo..." : "Excluir"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
