"use client";

import {
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  ListFilter,
  SearchX,
  CheckSquare,
  RotateCcw,
  Search,
  Square,
  Trash2,
  X,
  LayoutGrid,
  List,
} from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { getProjectLastActivity, type Project } from "../../../src/schemas/project";
import {
  deleteProjects,
  setProjectsArchived,
} from "../../../src/services/projects-client";
import { ProjectCard } from "./project-card";
import { showProjectDeletionToast } from "./project-deletion-toast";
import { PROJECT_LAYOUT_STORAGE_KEY } from "../../../../components/preference-keys";

type SortMode =
  | "updated"
  | "created-newest"
  | "created-oldest"
  | "name-asc"
  | "name-desc"
  | "most-tasks";
type ProjectListView = "active" | "archived" | "all";
const sortOptions: { value: SortMode; label: string }[] = [
  { value: "updated", label: "Atividade recente" },
  { value: "created-newest", label: "Criação: mais recente" },
  { value: "created-oldest", label: "Criação: mais antiga" },
  { value: "name-asc", label: "Nome: A–Z" },
  { value: "name-desc", label: "Nome: Z–A" },
  { value: "most-tasks", label: "Mais tarefas" },
];

const actionButtonClass =
  "app-button button-secondary inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-xs disabled:cursor-not-allowed disabled:opacity-50";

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
  useLayoutEffect(() => {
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
  const PageSelectionIcon = allVisibleSelected ? CheckSquare : Square;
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
    <div className="space-y-5 pb-16">
      {toolbarStart}

      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block min-w-0 w-full sm:max-w-sm">
          <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={query}
              onChange={(event) => { setQuery(event.target.value); setPage(1); }}
              placeholder="Buscar projeto..."
              aria-label="Buscar projetos por nome ou descrição"
              className="h-10 w-full rounded-md border border-input bg-card/65 pl-9 pr-3 text-sm text-card-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary"
            />
        </label>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 sm:justify-end">
          <p className="mr-auto text-xs text-muted-foreground sm:mr-2" role="status">
            {filteredProjects.length} {filteredProjects.length === 1 ? "projeto" : "projetos"}
          </p>
          <div className="relative shrink-0" ref={sortMenuRef}>
            {ownedProjectCount > 0 && <button
              type="button"
              onClick={() => setSortMenuOpen((open) => !open)}
              aria-label="Organizar projetos"
              aria-expanded={sortMenuOpen}
              aria-controls="project-sort-options"
              title="Organizar projetos"
              className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-2.5 text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            ><ListFilter size={14} aria-hidden="true" /><span>Ordenar</span></button>}
            {sortMenuOpen && (
              <div id="project-sort-options" role="group" aria-label="Organizar projetos" className="absolute right-0 top-10 z-30 w-56 rounded-md border border-border bg-popover p-1.5 shadow-xl">
                <p className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">Organizar por</p>
                {sortOptions.map((option) => (
                  <button key={option.value} type="button" aria-pressed={sortMode === option.value} onClick={() => { setSortMode(option.value); setPage(1); setSortMenuOpen(false); }} className="flex w-full items-center justify-between rounded px-2 py-2 text-left text-sm transition hover:bg-secondary">
                    {option.label}{sortMode === option.value && <Check size={15} aria-hidden="true" />}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center rounded-md border border-border bg-background p-0.5" role="group" aria-label="Visualização de projetos">
            <button type="button" onClick={() => changeLayout("list")} aria-label="Visualização em lista" aria-pressed={layout === "list"} className={`grid size-8 place-items-center rounded-sm transition ${layout === "list" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}><List size={15} /></button>
            <button type="button" onClick={() => changeLayout("grid")} aria-label="Visualização em grade" aria-pressed={layout === "grid"} className={`grid size-8 place-items-center rounded-sm transition ${layout === "grid" ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}><LayoutGrid size={15} /></button>
          </div>
          {ownedProjectCount > 0 && (selectionMode ? (
            <span role="status" className="inline-flex h-9 items-center gap-2 rounded-md bg-primary/10 px-2.5 text-xs font-medium text-primary"><CheckSquare size={14} />Seleção ativa</span>
          ) : (
            <button type="button" onClick={() => { setSelectionMode(true); setSelectedIds(new Set()); }} aria-pressed={false} className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-2.5 text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground"><CheckSquare size={14} />Selecionar</button>
          ))}
          {toolbarActions && <div className="flex shrink-0 flex-wrap items-center gap-2">{toolbarActions}</div>}
        </div>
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
                showStatus={allProjects}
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
        <div className="flex min-h-56 flex-col items-center justify-center border-y border-border px-6 py-10 text-center">
          <SearchX size={22} aria-hidden="true" className="mb-3 text-muted-foreground" />
          <p className="font-medium">Nenhum projeto corresponde à busca</p>
          <p className="mt-1 text-sm text-muted-foreground">Tente outro nome ou descrição.</p>
          <button type="button" onClick={() => { setQuery(""); setPage(1); }} className="mt-3 rounded px-2 py-1 text-xs font-medium text-primary transition hover:bg-primary/10">Limpar busca</button>
        </div>
      )}
      {filteredProjects.length > pageSize && (
        <nav aria-label="Paginação dos projetos" className="flex items-center justify-center gap-4 pt-1">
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
      {selectionMode && (
        <div role="toolbar" aria-label="Ações dos projetos selecionados" className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-1/2 z-50 flex w-[min(760px,calc(100vw-1.5rem))] -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-lg border border-border bg-popover/95 p-2 text-popover-foreground shadow-xl backdrop-blur md:bottom-5 md:w-auto md:flex-nowrap md:gap-2 md:px-3">
          <span role="status" aria-live="polite" className="min-w-[6.5rem] px-1.5 text-xs font-medium">{selectedIds.size} selecionados</span>
          <button type="button" onClick={toggleVisibleSelection} disabled={ownedVisibleProjects.length === 0 || bulkPending} aria-pressed={allVisibleSelected} aria-label={allVisibleSelected ? "Desmarcar projetos desta página" : "Selecionar projetos desta página"} className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-40"><PageSelectionIcon size={14} /><span className="hidden sm:inline">{allVisibleSelected ? "Limpar página" : "Selecionar página"}</span></button>
          <span aria-hidden="true" className="mx-0.5 hidden h-5 border-l border-border md:block" />
          {selectedActiveIds.length > 0 && <button type="button" onClick={() => void updateSelectedArchiveState(selectedActiveIds, false, true)} disabled={bulkPending} className={actionButtonClass}><Archive size={14} /><span className="hidden sm:inline">Arquivar {selectedActiveIds.length}</span></button>}
          {selectedArchivedIds.length > 0 && <button type="button" onClick={() => void updateSelectedArchiveState(selectedArchivedIds, true, false)} disabled={bulkPending} className={actionButtonClass}><RotateCcw size={14} /><span className="hidden sm:inline">Restaurar {selectedArchivedIds.length}</span></button>}
          {selectedIds.size > 0 && <button type="button" onClick={requestDeleteSelectedProjects} disabled={bulkPending} aria-label="Excluir projetos selecionados" className="app-button button-destructive inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-xs"><Trash2 size={14} /><span className="hidden sm:inline">Excluir</span></button>}
          <button type="button" onClick={cancelSelection} aria-label="Cancelar seleção" className="inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground"><X size={14} /><span className="hidden sm:inline">Concluir</span></button>
        </div>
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
