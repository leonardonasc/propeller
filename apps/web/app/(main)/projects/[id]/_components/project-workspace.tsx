"use client";

import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type PointerEventHandler,
    type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Project } from "../../../../src/schemas/project";
import type { Task } from "../../../../src/schemas/tasks";
import {
    createTask,
    deleteTask,
    getTasks,
    setTaskArchived,
    taskQueryKey,
    updateTask,
    completeAllTasks,
    undoCompleteAllTasks,
    bulkMoveTasks,
} from "../../../../src/services/tasks";
import {
    Archive,
    ArchiveRestore,
    ArrowRightLeft,
    CheckCheck,
    ChevronLeft,
    Circle,
    CircleCheck,
    Clock3,
    Filter,
    LoaderCircle,
    MoreHorizontal,
    Plus,
    RefreshCw,
    Settings,
    Tag,
    Users,
    X,
    type LucideIcon,
} from "lucide-react";
import TaskCard from "./task-card";
import TaskModal, { type TaskFormData } from "./task-model";
import { toast } from "sonner";
import {
    DndContext,
    DragOverlay,
    DragEndEvent,
    DragStartEvent,
    closestCorners,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
} from "@dnd-kit/core";
import {
    SortableContext,
    horizontalListSortingStrategy,
    verticalListSortingStrategy,
    useSortable,
} from "@dnd-kit/sortable";
import ProjectModal, { ProjectFormData } from "./project-modal";
import {
    createProject,
    createProjectColumn,
    deleteProjectColumn,
    deleteProject,
    getProjectColumnOptions,
    reorderProjectColumns,
    renameProjectColumn,
    setProjectColumnArchived,
    updateProject,
} from "../../../../src/services/projects-client";
import { showProjectDeletionToast } from "../../_components/project-deletion-toast";
import ProjectLabelsModal from "./project-labels-modal";
import ProjectMembersModal from "./project-members-modal";
import ProjectLabelBadge from "./project-label-badge";
import type { ProjectLabel } from "../../../../src/schemas/project-labels";
import {
    getProjectLabels,
    projectLabelsQueryKey,
} from "../../../../src/services/project-labels";
import { getProjectColumnIcon } from "../../../../src/utils/project-column-options";
import { NotificationCenter } from "../../../../../components/notification-center";
import { getProjectMembers } from "../../../../src/services/project-members";
import {
    DEFAULT_COLUMN_TASK_FILTERS,
    filterAndSortColumnTasks,
    getColumnTaskFilterCount,
    type ColumnTaskFilters,
    type ColumnTaskSort,
} from "../../../../src/utils/filter-column-tasks";

type TaskStatus = Task["status"];
const COLUMN_DND_ID_PREFIX = "column:";
const EMPTY_PROJECT_LABELS: ProjectLabel[] = [];

function getColumnIdFromDndId(id: string) {
    return id.startsWith(COLUMN_DND_ID_PREFIX)
        ? id.slice(COLUMN_DND_ID_PREFIX.length)
        : null;
}

const projectCollisionDetection = (args: Parameters<typeof closestCorners>[0]) => {
    if (!getColumnIdFromDndId(String(args.active.id))) {
        return closestCorners(args);
    }

    return closestCorners({
        ...args,
        droppableContainers: args.droppableContainers.filter((container) =>
            getColumnIdFromDndId(String(container.id)),
        ),
    });
};

type ColumnView = Project["columns"][number] & {
    icon: LucideIcon;
    color: string;
};
interface ProjectWorkspaceProps {
    project: Project;
    isPremium: boolean;
}

const columnStyles: Record<string, Pick<ColumnView, "icon" | "color">> = {
    todo: { icon: Circle, color: "#94a3b8" },
    in_progress: { icon: Clock3, color: "#3b82f6" },
};

interface TaskColumnProps {
    column: ColumnView;
    children: (
        dragHandle: (content: ReactNode) => ReactNode,
        onHeaderPointerDown: PointerEventHandler<HTMLDivElement>,
        headerActivatorRef: (node: HTMLElement | null) => void,
    ) => ReactNode;
    isSortable: boolean;
}

type ColumnEditFocus = "name" | "icon" | "color";

interface ColumnActionsMenuProps {
    columnId: string;
    columnName: string;
    canManage: boolean;
    canDelete: boolean;
    canArchive: boolean;
    canAddTask: boolean;
    canCompleteAll: boolean;
    isCompletingAll: boolean;
    onAddTask: () => void;
    onCompleteAll: () => void;
    onArchive: () => void;
    onEdit: (focus: ColumnEditFocus) => void;
    onDelete: () => void;
}

function ColumnActionsMenu({
    columnId,
    columnName,
    canManage,
    canDelete,
    canArchive,
    canAddTask,
    canCompleteAll,
    isCompletingAll,
    onAddTask,
    onCompleteAll,
    onArchive,
    onEdit,
    onDelete,
}: ColumnActionsMenuProps) {
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!isOpen) return;

        function handlePointerDown(event: PointerEvent) {
            if (
                event.target instanceof Element &&
                event.target.closest("[data-kanban-filter-modal]")
            ) {
                return;
            }
            if (
                event.target instanceof Node &&
                !menuRef.current?.contains(event.target)
            ) {
                setIsOpen(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                if (document.querySelector("[data-kanban-filter-modal]")) return;
                setIsOpen(false);
                triggerRef.current?.focus();
            }
        }

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen]);

    function selectAction(action: () => void) {
        setIsOpen(false);
        action();
    }

    return (
        <div ref={menuRef} className="relative">
            <button
                ref={triggerRef}
                type="button"
                aria-label={`Ações da coluna ${columnName}`}
                aria-haspopup="menu"
                aria-expanded={isOpen}
                aria-controls={`column-actions-${columnId}`}
                onClick={() => setIsOpen((open) => !open)}
                className="rounded-lg border border-border p-1.5 text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
                <MoreHorizontal size={15} aria-hidden="true" />
            </button>
            {isOpen && (
                <div
                    id={`column-actions-${columnId}`}
                    role="menu"
                    className="absolute right-0 top-full z-[80] mt-1 min-w-52 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl"
                >
                    {canAddTask && (
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => selectAction(onAddTask)}
                            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none"
                        >
                            <Plus size={14} aria-hidden="true" />
                            Adicionar tarefa
                        </button>
                    )}
                    {canCompleteAll && (
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => selectAction(onCompleteAll)}
                            disabled={isCompletingAll}
                            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <CheckCheck size={14} aria-hidden="true" />
                            Concluir todas as tarefas
                        </button>
                    )}
                    {canManage && canArchive && (
                        <>
                            <div className="my-1 border-t border-border" />
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => selectAction(onArchive)}
                                className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none"
                            >
                                <Archive size={14} aria-hidden="true" />
                                Arquivar coluna
                            </button>
                        </>
                    )}
                    {canManage && (
                        <>
                            <div className="my-1 border-t border-border" />
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => selectAction(() => onEdit("name"))}
                                className="block w-full rounded-md px-3 py-2 text-left text-sm transition hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none"
                            >
                                Editar nome
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => selectAction(() => onEdit("icon"))}
                                className="block w-full rounded-md px-3 py-2 text-left text-sm transition hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none"
                            >
                                Alterar ícone
                            </button>
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => selectAction(() => onEdit("color"))}
                                className="block w-full rounded-md px-3 py-2 text-left text-sm transition hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none"
                            >
                                Alterar cor do ícone
                            </button>
                        </>
                    )}
                    {canDelete && (
                        <>
                            <div className="my-1 border-t border-border" />
                            <button
                                type="button"
                                role="menuitem"
                                onClick={() => selectAction(onDelete)}
                                className="block w-full rounded-md px-3 py-2 text-left text-sm text-danger transition hover:bg-danger/10 focus-visible:bg-danger/10 focus-visible:outline-none"
                            >
                                Excluir coluna
                            </button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

interface ProjectLabelFilterProps {
    projectId: string;
    labels: ProjectLabel[];
    selectedLabelIds: string[];
    isLoading: boolean;
    isError: boolean;
    compact?: boolean;
    onApply: (labelIds: string[]) => void;
    onRetry: () => void;
}

interface FilterModalProps {
    id: string;
    title: string;
    description: string;
    triggerRef: { current: HTMLButtonElement | null };
    onClose: () => void;
    footer: ReactNode;
    children: ReactNode;
}

function FilterModal({
    id,
    title,
    description,
    triggerRef,
    onClose,
    footer,
    children,
}: FilterModalProps) {
    const dialogRef = useRef<HTMLElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        closeButtonRef.current?.focus();

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
                event.preventDefault();
                onCloseRef.current();
                return;
            }

            if (event.key !== "Tab") return;
            const focusableElements = Array.from(
                dialogRef.current?.querySelectorAll<HTMLElement>(
                    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
                ) ?? [],
            ).filter((element) => element.getAttribute("aria-hidden") !== "true");
            const firstElement = focusableElements[0];
            const lastElement = focusableElements[focusableElements.length - 1];

            if (!firstElement || !lastElement) {
                event.preventDefault();
                closeButtonRef.current?.focus();
            } else if (event.shiftKey && document.activeElement === firstElement) {
                event.preventDefault();
                lastElement.focus();
            } else if (!event.shiftKey && document.activeElement === lastElement) {
                event.preventDefault();
                firstElement.focus();
            }
        }

        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("keydown", handleKeyDown);
            document.body.style.overflow = previousOverflow;
            triggerRef.current?.focus();
        };
    }, [triggerRef]);

    if (typeof document === "undefined") return null;
    const portalTarget = document.getElementById("main-app");
    if (!portalTarget) return null;

    return createPortal(
        <div
            data-kanban-filter-modal
            className="fixed inset-0 z-[120] grid place-items-center bg-black/65 p-3 backdrop-blur-sm sm:p-6"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onCloseRef.current();
            }}
        >
            <section
                ref={dialogRef}
                id={id}
                role="dialog"
                aria-modal="true"
                aria-labelledby={`${id}-title`}
                aria-describedby={`${id}-description`}
                className="flex max-h-[min(88dvh,48rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
            >
                <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
                    <div className="min-w-0">
                        <h2 id={`${id}-title`} className="text-base font-semibold">
                            {title}
                        </h2>
                        <p id={`${id}-description`} className="mt-1 text-sm leading-5 text-muted-foreground">
                            {description}
                        </p>
                    </div>
                    <button
                        ref={closeButtonRef}
                        type="button"
                        onClick={() => onCloseRef.current()}
                        aria-label="Fechar filtros"
                        className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        <X size={17} aria-hidden="true" />
                    </button>
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
                    {children}
                </div>
                <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-border bg-card px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    {footer}
                </footer>
            </section>
        </div>,
        portalTarget,
    );
}

function ProjectLabelFilter({
    projectId,
    labels,
    selectedLabelIds,
    isLoading,
    isError,
    compact = false,
    onApply,
    onRetry,
}: ProjectLabelFilterProps) {
    const [isOpen, setIsOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const [draftLabelIds, setDraftLabelIds] = useState<string[]>(selectedLabelIds);
    const selectedIds = useMemo(
        () => new Set(draftLabelIds),
        [draftLabelIds],
    );
    const modalId = `project-label-filter-modal-${projectId}`;

    return (
        <div className={compact ? "w-full md:w-auto" : undefined}>
            <button
                ref={triggerRef}
                type="button"
                aria-label={`Filtrar por etiquetas${selectedLabelIds.length ? `, ${selectedLabelIds.length} selecionadas` : ""}`}
                aria-expanded={isOpen}
                aria-controls={modalId}
                aria-haspopup="dialog"
                aria-pressed={selectedLabelIds.length > 0}
                onClick={() => {
                    setDraftLabelIds(selectedLabelIds);
                    setIsOpen(true);
                }}
                className={`${
                    compact
                        ? "flex h-11 w-full justify-between px-3 text-left md:h-10 md:w-auto md:justify-start"
                        : "inline-flex h-10 px-3"
                } items-center gap-2 rounded-lg border text-sm font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    selectedLabelIds.length
                        ? "border-primary/50 bg-primary/10 text-foreground"
                        : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
            >
                <span className="inline-flex items-center gap-2">
                    <Filter size={15} aria-hidden="true" />
                    <span>Etiquetas</span>
                </span>
                {selectedLabelIds.length > 0 && (
                    <span
                        aria-label={`${selectedLabelIds.length} etiquetas selecionadas`}
                        className="grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-5 text-primary-foreground"
                    >
                        {selectedLabelIds.length}
                    </span>
                )}
            </button>
            {isOpen && (
                <FilterModal
                    id={modalId}
                    title="Etiquetas do projeto"
                    description="Com várias seleções, serão exibidas tarefas com qualquer uma delas (OU)."
                    triggerRef={triggerRef}
                    onClose={() => setIsOpen(false)}
                    footer={
                        <>
                            <button
                                type="button"
                                disabled={selectedLabelIds.length === 0 && draftLabelIds.length === 0}
                                onClick={() => {
                                    setDraftLabelIds([]);
                                    onApply([]);
                                    setIsOpen(false);
                                }}
                                className="h-10 rounded-lg px-3 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:mr-auto"
                            >
                                Limpar filtros
                            </button>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setIsOpen(false)}
                                    className="h-10 rounded-lg border border-border px-4 text-sm font-medium transition hover:bg-secondary"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        onApply(draftLabelIds);
                                        setIsOpen(false);
                                    }}
                                    className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-110"
                                >
                                    Aplicar
                                </button>
                            </div>
                        </>
                    }
                >
                    {isLoading ? (
                        <p role="status" className="py-4 text-sm text-muted-foreground">
                            Carregando etiquetas...
                        </p>
                    ) : isError && labels.length === 0 ? (
                        <div className="space-y-3 py-4">
                            <p role="alert" className="text-sm text-danger">
                                Não foi possível carregar as etiquetas.
                            </p>
                            <button
                                type="button"
                                onClick={onRetry}
                                className="h-9 rounded-lg border border-border px-3 text-sm font-medium transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                                Tentar novamente
                            </button>
                        </div>
                    ) : labels.length > 0 ? (
                        <fieldset className="space-y-1">
                            <legend className="sr-only">
                                Selecione uma ou mais etiquetas
                            </legend>
                            {labels.map((label) => (
                                <label
                                    key={label.id}
                                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition hover:bg-secondary"
                                >
                                    <input
                                        type="checkbox"
                                        checked={selectedIds.has(label.id)}
                                        onChange={() =>
                                            setDraftLabelIds((current) =>
                                                current.includes(label.id)
                                                    ? current.filter((id) => id !== label.id)
                                                    : [...current, label.id],
                                            )
                                        }
                                        className="size-4 shrink-0 accent-primary"
                                    />
                                    <span
                                        aria-hidden="true"
                                        className="size-3 shrink-0 rounded-sm border border-black/10"
                                        style={{ backgroundColor: label.color }}
                                    />
                                    <span className="min-w-0 truncate">{label.name}</span>
                                </label>
                            ))}
                        </fieldset>
                    ) : (
                        <p className="py-4 text-sm text-muted-foreground">
                            Este projeto ainda não possui etiquetas.
                        </p>
                    )}
                </FilterModal>
            )}
        </div>
    );
}

interface ColumnTaskFilterMenuProps {
    columnId: string;
    columnName: string;
    labels: ProjectLabel[];
    filters: ColumnTaskFilters;
    isLabelsLoading: boolean;
    isLabelsError: boolean;
    onChange: (filters: ColumnTaskFilters) => void;
    onClear: () => void;
    onRetryLabels: () => void;
}

const priorityFilterOptions: {
    value: Task["priority"];
    label: string;
}[] = [
    { value: "low", label: "Baixa" },
    { value: "medium", label: "Média" },
    { value: "high", label: "Alta" },
];

const columnSortOptions: { value: ColumnTaskSort; label: string }[] = [
    { value: "custom", label: "Personalizada" },
    { value: "title", label: "Alfabética" },
    { value: "updated", label: "Última atualização" },
];

function ColumnTaskFilterMenu({
    columnId,
    columnName,
    labels,
    filters,
    isLabelsLoading,
    isLabelsError,
    onChange,
    onClear,
    onRetryLabels,
}: ColumnTaskFilterMenuProps) {
    const [isOpen, setIsOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const [draftFilters, setDraftFilters] = useState(filters);
    const modalId = `column-task-filter-modal-${columnId}`;
    const filterCount = getColumnTaskFilterCount(filters);
    const hasActiveOptions = filterCount > 0 || filters.sort !== "custom";
    const hasDraftOptions =
        getColumnTaskFilterCount(draftFilters) > 0 ||
        draftFilters.sort !== "custom";
    const invalidDateRange = Boolean(
        draftFilters.updatedFrom &&
        draftFilters.updatedTo &&
        draftFilters.updatedFrom > draftFilters.updatedTo,
    );

    function openModal() {
        setDraftFilters({
            ...filters,
            labelIds: [...filters.labelIds],
            priorities: [...filters.priorities],
        });
        setIsOpen(true);
    }

    function closeModal() {
        setIsOpen(false);
    }

    function toggleDraftLabel(labelId: string) {
        setDraftFilters((current) => ({
            ...current,
            labelIds: current.labelIds.includes(labelId)
                ? current.labelIds.filter((id) => id !== labelId)
                : [...current.labelIds, labelId],
        }));
    }

    function toggleDraftPriority(priority: Task["priority"]) {
        setDraftFilters((current) => ({
            ...current,
            priorities: current.priorities.includes(priority)
                ? current.priorities.filter((item) => item !== priority)
                : [...current.priorities, priority],
        }));
    }

    return (
        <>
            <button
                ref={triggerRef}
                type="button"
                aria-label={`Filtros e ordenação da coluna ${columnName}`}
                aria-expanded={isOpen}
                aria-controls={modalId}
                aria-haspopup="dialog"
                aria-pressed={hasActiveOptions}
                title="Filtrar e ordenar tarefas desta coluna"
                onClick={openModal}
                className={`inline-flex items-center gap-1 rounded-lg border p-1.5 text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    hasActiveOptions ? "border-primary/50 bg-primary/10 text-foreground" : "border-border"
                }`}
            >
                <Filter size={14} aria-hidden="true" />
                {filterCount > 0 && (
                    <span className="grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold leading-4 text-primary-foreground">
                        {filterCount}
                    </span>
                )}
            </button>
            {isOpen && (
                <FilterModal
                    id={modalId}
                    title={`Filtros da coluna ${columnName}`}
                    description="Seleções na mesma categoria usam OU; categorias diferentes são combinadas."
                    triggerRef={triggerRef}
                    onClose={closeModal}
                    footer={
                        <>
                            <button
                                type="button"
                                disabled={!hasDraftOptions}
                                onClick={() => {
                                    onClear();
                                    setDraftFilters(DEFAULT_COLUMN_TASK_FILTERS);
                                    closeModal();
                                }}
                                className="h-10 rounded-lg px-3 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:mr-auto"
                            >
                                Limpar filtros
                            </button>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={closeModal}
                                    className="h-10 rounded-lg border border-border px-4 text-sm font-medium transition hover:bg-secondary"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    disabled={invalidDateRange}
                                    onClick={() => {
                                        onChange(draftFilters);
                                        closeModal();
                                    }}
                                    className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    Aplicar
                                </button>
                            </div>
                        </>
                    }
                >
                    <div className="space-y-6">
                        <fieldset className="space-y-2">
                            <legend className="mb-1 text-sm font-semibold">
                                Etiquetas
                            </legend>
                            {isLabelsLoading ? (
                                <p role="status" className="px-1 py-2 text-sm text-muted-foreground">
                                    Carregando etiquetas...
                                </p>
                            ) : labels.length > 0 ? (
                                <div className="max-h-48 space-y-1 overflow-y-auto">
                                    {labels.map((label) => (
                                        <label
                                            key={label.id}
                                            className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition hover:bg-secondary"
                                        >
                                            <input
                                                type="checkbox"
                                                checked={draftFilters.labelIds.includes(label.id)}
                                                onChange={() => toggleDraftLabel(label.id)}
                                                className="size-4 shrink-0 accent-primary"
                                            />
                                            <span
                                                aria-hidden="true"
                                                className="size-3 shrink-0 rounded-full"
                                                style={{ backgroundColor: label.color }}
                                            />
                                            <span className="min-w-0 truncate">{label.name}</span>
                                        </label>
                                    ))}
                                </div>
                            ) : isLabelsError ? (
                                <div className="flex items-center justify-between gap-3 py-2">
                                    <p role="alert" className="text-sm text-danger">
                                        Não foi possível carregar as etiquetas.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={onRetryLabels}
                                        className="h-9 shrink-0 rounded-lg border border-border px-3 text-sm font-medium transition hover:bg-secondary"
                                    >
                                        Tentar novamente
                                    </button>
                                </div>
                            ) : (
                                <p className="py-2 text-sm text-muted-foreground">
                                    Este projeto ainda não possui etiquetas.
                                </p>
                            )}
                        </fieldset>

                        <fieldset className="space-y-2">
                            <legend className="mb-1 text-sm font-semibold">
                                Prioridade
                            </legend>
                            <div className="flex flex-wrap gap-1">
                                {priorityFilterOptions.map((option) => (
                                    <label
                                        key={option.value}
                                        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm transition hover:bg-secondary"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={draftFilters.priorities.includes(option.value)}
                                            onChange={() => toggleDraftPriority(option.value)}
                                            className="size-4 accent-primary"
                                        />
                                        {option.label}
                                    </label>
                                ))}
                            </div>
                        </fieldset>

                        <fieldset className="space-y-2">
                            <legend className="mb-1 text-sm font-semibold">
                                Última atualização
                            </legend>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <label className="space-y-1.5 text-sm text-muted-foreground">
                                    <span>De</span>
                                    <input
                                        type="date"
                                        value={draftFilters.updatedFrom}
                                        max={draftFilters.updatedTo || undefined}
                                        aria-label={`Atualizada desde, coluna ${columnName}`}
                                        aria-invalid={invalidDateRange || undefined}
                                        onChange={(event) => setDraftFilters((current) => ({
                                            ...current,
                                            updatedFrom: event.target.value,
                                        }))}
                                        className="h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                                    />
                                </label>
                                <label className="space-y-1.5 text-sm text-muted-foreground">
                                    <span>Até</span>
                                    <input
                                        type="date"
                                        value={draftFilters.updatedTo}
                                        min={draftFilters.updatedFrom || undefined}
                                        aria-label={`Atualizada até, coluna ${columnName}`}
                                        aria-invalid={invalidDateRange || undefined}
                                        onChange={(event) => setDraftFilters((current) => ({
                                            ...current,
                                            updatedTo: event.target.value,
                                        }))}
                                        className="h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-sm text-foreground"
                                    />
                                </label>
                            </div>
                            {invalidDateRange && (
                                <p role="alert" className="text-sm text-danger">
                                    A data inicial deve ser anterior ou igual à data final.
                                </p>
                            )}
                        </fieldset>

                        <fieldset className="space-y-1">
                            <legend className="mb-1 text-sm font-semibold">
                                Ordenar por
                            </legend>
                            {columnSortOptions.map((option) => (
                                <label
                                    key={option.value}
                                    className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm transition hover:bg-secondary"
                                >
                                    <input
                                        type="radio"
                                        name={`column-sort-${columnId}`}
                                        checked={draftFilters.sort === option.value}
                                        onChange={() => setDraftFilters((current) => ({
                                            ...current,
                                            sort: option.value,
                                        }))}
                                        className="size-4 accent-primary"
                                    />
                                    {option.label}
                                </label>
                            ))}
                        </fieldset>
                    </div>
                </FilterModal>
            )}
        </>
    );
}

function TaskColumn({
    column,
    children,
    isSortable,
}: TaskColumnProps) {
    const {
        attributes,
        listeners,
        isDragging,
        isOver,
        setActivatorNodeRef,
        setNodeRef,
        transform,
        transition,
    } = useSortable({
        id: `${COLUMN_DND_ID_PREFIX}${column.id}`,
        disabled: !isSortable,
    });

    const handleHeaderPointerDown: PointerEventHandler<HTMLDivElement> = (event) => {
        const target = event.target;
        if (
            !isSortable ||
            (target instanceof Element &&
                target.closest(
                    "button, a, input, select, textarea, [role='button']:not([data-column-drag-handle]), [role='menuitem'], [contenteditable='true']",
                ))
        ) {
            return;
        }

        listeners?.onPointerDown?.(event);
    };

    function dragHandle(content: ReactNode) {
        const className = "flex min-w-0 flex-1 items-center gap-2 rounded-md";

        if (!isSortable) {
            return <div className={className}>{content}</div>;
        }

        return (
            <div
                {...attributes}
                {...listeners}
                onPointerDown={undefined}
                data-column-drag-handle
                aria-label={`Arraste para reordenar a coluna ${column.name}`}
                title="Arraste para reordenar a coluna"
                className={`${className} cursor-grab focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`}
            >
                {content}
            </div>
        );
    }

    return (
        <section
            ref={setNodeRef}
            style={{
                transform: transform
                    ? `translate3d(${transform.x}px, ${transform.y}px, 0) scaleX(${transform.scaleX}) scaleY(${transform.scaleY})`
                    : undefined,
                transition,
            }}
            id={`column-panel-${column.id}`}
            role="region"
            aria-label={`Coluna ${column.name}`}
            className={`flex h-fit max-h-full w-[min(88vw,22rem)] max-w-full shrink-0 min-h-0 min-w-0 flex-col rounded-xl border p-3 transition-colors md:w-[22rem] ${isOver
                ? "border-primary/70 bg-primary/10"
                : "border-border bg-card"
                } ${isDragging ? "relative z-10 opacity-0" : ""} md:flex`}
        >
            {children(dragHandle, handleHeaderPointerDown, setActivatorNodeRef)}
        </section>
    );
}

function ColumnDragPreview({
    column,
    tasks,
}: {
    column: ColumnView;
    tasks: Task[];
}) {
    const Icon = column.icon;

    return (
        <section
            aria-hidden="true"
            className="pointer-events-none flex max-h-[min(68dvh,42rem)] w-[min(88vw,22rem)] flex-col rounded-xl border border-primary/50 bg-card p-3 text-card-foreground shadow-2xl md:w-[22rem]"
        >
            <div className="mb-4 flex shrink-0 items-center gap-2 px-1 py-1">
                <Icon size={17} style={{ color: column.color }} />
                <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {column.name}
                </h2>
                <span className="rounded-md bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                    {tasks.length}
                </span>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-hidden">
                {tasks.map((task) => (
                    <div
                        key={task.id}
                        className="rounded-xl border border-border bg-background p-3 text-sm shadow-sm"
                    >
                        {task.title}
                    </div>
                ))}
            </div>
        </section>
    );
}

export default function ProjectWorkspace({
    project,
    isPremium,
}: ProjectWorkspaceProps) {
    const router = useRouter();
    const queryClient = useQueryClient();
    const [currentProject, setCurrentProject] = useState(project);
    const isOwner = currentProject.accessRole === "owner";
    const columnOptionsQuery = useQuery({
        queryKey: ["project-column-options"],
        queryFn: getProjectColumnOptions,
        staleTime: 5 * 60 * 1000,
    });
    const columnOptions = columnOptionsQuery.data ?? [];
    const selectableIconOptions = columnOptions.filter(
        (option) => option.kind === "icon" && option.enabled,
    );
    const selectableColorOptions = columnOptions.filter(
        (option) => option.kind === "color" && option.enabled,
    );
    const [taskView, setTaskView] = useState<"board" | "archived">("board");
    const [isMobileControlsOpen, setIsMobileControlsOpen] = useState(false);
    const mobileControlsRef = useRef<HTMLDivElement>(null);
    const mobileControlsTriggerRef = useRef<HTMLButtonElement>(null);
    const [isArchiveMenuOpen, setIsArchiveMenuOpen] = useState(false);
    const archiveMenuRef = useRef<HTMLDivElement>(null);
    const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
    const [columnTaskFiltersByProject, setColumnTaskFiltersByProject] =
        useState<Record<string, Record<string, ColumnTaskFilters>>>({});
    const columnTaskFilters = columnTaskFiltersByProject[project.id] ?? {};
    const columns = useMemo(
        () =>
            [...currentProject.columns]
                .sort((a, b) => a.position - b.position)
                .map((column) => {
                    const options = columnOptionsQuery.data ?? [];
                    const iconOption = options.find(
                        (option) => option.id === column.iconOptionId,
                    );
                    const colorOption = options.find(
                        (option) => option.id === column.colorOptionId,
                    );
                    const fallback = columnStyles[column.id] ?? {
                        icon: Circle,
                        color: "#94a3b8",
                    };
                    return {
                        ...column,
                        icon: iconOption
                            ? getProjectColumnIcon(iconOption.value)
                            : fallback.icon,
                        color: colorOption?.value ?? fallback.color,
                    };
                }),
        [currentProject.columns, columnOptionsQuery.data],
    );
    const taskQuery = useQuery({
        queryKey: taskQueryKey(project.id),
        queryFn: () => getTasks(project.id),
        initialData: project.tasks,
    });
    const projectLabelsQuery = useQuery({
        queryKey: projectLabelsQueryKey(project.id),
        queryFn: () => getProjectLabels(project.id),
    });
    const projectMembersQuery = useQuery({
        queryKey: ["projects", project.id, "members"],
        queryFn: () => getProjectMembers(project.id),
    });
    const availableAssignees = projectMembersQuery.data
        ? [
            { id: projectMembersQuery.data.owner.id, name: projectMembersQuery.data.owner.name, image: projectMembersQuery.data.owner.image },
            ...projectMembersQuery.data.members.map(({ userId, name, image }) => ({ id: userId, name, image })),
        ]
        : [];
    const projectLabels = projectLabelsQuery.data ?? EMPTY_PROJECT_LABELS;
    const availableLabelIds = useMemo(
        () => new Set(projectLabels.map((label) => label.id)),
        [projectLabels],
    );
    useEffect(() => {
        if (!projectLabelsQuery.data) return;

        setSelectedLabelIds((current) => {
            const next = current.filter((id) => availableLabelIds.has(id));
            return next.length === current.length ? current : next;
        });
        setColumnTaskFiltersByProject((current) => {
            const projectFilters = current[project.id];
            if (!projectFilters) return current;

            let nextProjectFilters = projectFilters;
            for (const [columnId, filters] of Object.entries(projectFilters)) {
                const labelIds = filters.labelIds.filter((id) =>
                    availableLabelIds.has(id),
                );
                if (labelIds.length !== filters.labelIds.length) {
                    if (nextProjectFilters === projectFilters) {
                        nextProjectFilters = { ...projectFilters };
                    }
                    nextProjectFilters[columnId] = { ...filters, labelIds };
                }
            }
            return nextProjectFilters === projectFilters
                ? current
                : { ...current, [project.id]: nextProjectFilters };
        });
    }, [availableLabelIds, project.id, projectLabelsQuery.data]);
    useEffect(() => {
        if (!isMobileControlsOpen) return;

        function handlePointerDown(event: PointerEvent) {
            if (
                event.target instanceof Element &&
                event.target.closest("[data-kanban-filter-modal]")
            ) {
                return;
            }
            if (
                event.target instanceof Node &&
                !mobileControlsRef.current?.contains(event.target)
            ) {
                setIsMobileControlsOpen(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key !== "Escape") return;
            if (document.querySelector("[data-kanban-filter-modal]")) return;
            setIsMobileControlsOpen(false);
            mobileControlsTriggerRef.current?.focus();
        }

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isMobileControlsOpen]);
    useEffect(() => {
        if (!isArchiveMenuOpen) return;

        function handlePointerDown(event: PointerEvent) {
            if (
                event.target instanceof Node &&
                !archiveMenuRef.current?.contains(event.target)
            ) {
                setIsArchiveMenuOpen(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") setIsArchiveMenuOpen(false);
        }

        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isArchiveMenuOpen]);
    const tasks = taskQuery.data ?? [];
    function setTasks(updater: Task[] | ((previous: Task[]) => Task[])) {
        queryClient.setQueryData<Task[]>(taskQueryKey(project.id), (current) => {
            const previous = current ?? [];
            return typeof updater === "function" ? updater(previous) : updater;
        });
    }
    function updateColumnTaskFilters(
        columnId: string,
        filters: ColumnTaskFilters,
    ) {
        setColumnTaskFiltersByProject((current) => ({
            ...current,
            [project.id]: {
                ...(current[project.id] ?? {}),
                [columnId]: filters,
            },
        }));
    }

    const [activeModal, setActiveModal] = useState<"task" | "project" | null>(null);
    const [isLabelsModalOpen, setIsLabelsModalOpen] = useState(false);
    const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);
    const [selectedProject, setSelectedProject] = useState<Project | null>(null);
    const [selectedTask, setSelectedTask] = useState<Task | null>(null);
    const [isTaskSelectionMode, setIsTaskSelectionMode] = useState(false);
    const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
    const [bulkMoveTarget, setBulkMoveTarget] = useState("");
    const [isBulkMoving, setIsBulkMoving] = useState(false);
    const [quickCreateColumnId, setQuickCreateColumnId] = useState<string | null>(null);
    const [quickCreateTitle, setQuickCreateTitle] = useState("");
    const [isQuickCreating, setIsQuickCreating] = useState(false);
    const [newTaskColumnId, setNewTaskColumnId] = useState("todo");
    const taskModalColumns = useMemo(
        () =>
            columns.filter(
                (column) =>
                    !column.archivedAt || column.id === selectedTask?.status,
            ),
        [columns, selectedTask?.status],
    );
    const [error, setError] = useState<string | null>(null);
    const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
    const [activeColumnId, setActiveColumnId] = useState<string | null>(null);
    const [pendingDelete, setPendingDelete] = useState<"task" | "project" | null>(null);
    const [columnToCompleteAll, setColumnToCompleteAll] = useState<string | null>(null);
    const [isCompletingAll, setIsCompletingAll] = useState(false);
    const [isReorderingColumns, setIsReorderingColumns] = useState(false);
    const [columnEditor, setColumnEditor] = useState<{
        id: string | null;
        name: string;
        iconOptionId: string;
        colorOptionId: string;
        focus: ColumnEditFocus;
    } | null>(null);
    const [isSavingColumn, setIsSavingColumn] = useState(false);
    const [columnNameEditor, setColumnNameEditor] = useState<{
        id: string;
        name: string;
    } | null>(null);
    const [isSavingColumnName, setIsSavingColumnName] = useState(false);
    const isSavingColumnNameRef = useRef(false);
    const cancelColumnNameEditRef = useRef(false);
    const columnNameInputRef = useRef<HTMLInputElement>(null);
    const [columnToDelete, setColumnToDelete] = useState<ColumnView | null>(null);
    const [isDeletingColumn, setIsDeletingColumn] = useState(false);
    const freeColumnLimitReached =
        !isPremium &&
        currentProject.columns.filter((column) => column.isCustom).length >= 1;
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor),
    );
    const activeTask = tasks.find((task) => task.id === activeTaskId);
    const activeColumn = columns.find((column) => column.id === activeColumnId);
    const activeTasks = useMemo(
        () => tasks.filter((task) => !task.archivedAt),
        [tasks],
    );
    const archivedTasks = useMemo(
        () => tasks.filter((task) => task.archivedAt),
        [tasks],
    );
    const archivedColumns = columns.filter((column) => column.archivedAt);
    const visibleColumns = columns.filter((column) => !column.archivedAt);
    const tasksByStatus = useMemo(() => {
        const grouped: Record<string, Task[]> = Object.fromEntries(
            columns.map((column) => [column.id, []]),
        );

        for (const task of activeTasks) {
            (grouped[task.status] ??= []).push(task);
        }

        for (const columnTasks of Object.values(grouped)) {
            columnTasks.sort((a, b) => a.position - b.position);
        }

        return grouped;
    }, [activeTasks, columns]);
    const filteredTasksByStatus = useMemo(() => {
        const filtered: Record<string, Task[]> = {};
        for (const column of columns) {
            filtered[column.id] = filterAndSortColumnTasks(
                tasksByStatus[column.id] ?? [],
                columnTaskFilters[column.id] ?? DEFAULT_COLUMN_TASK_FILTERS,
                selectedLabelIds,
            );
        }
        return filtered;
    }, [columnTaskFilters, columns, selectedLabelIds, tasksByStatus]);
    const filteredArchivedTasks = useMemo(
        () =>
            filterAndSortColumnTasks(
                archivedTasks,
                DEFAULT_COLUMN_TASK_FILTERS,
                selectedLabelIds,
            ),
        [archivedTasks, selectedLabelIds],
    );
    const archivedTaskCount = filteredArchivedTasks.length;
    const completingColumn = columns.find((column) => column.id === columnToCompleteAll);
    const completingTaskCount = columnToCompleteAll
        ? tasksByStatus[columnToCompleteAll]?.filter((task) => !task.completedAt).length ?? 0
        : 0;
    const deletingColumnTaskCount = columnToDelete
        ? tasksByStatus[columnToDelete.id]?.length ?? 0
        : 0;

    async function changeTaskStatus(task: Task, completed: boolean) {
        const previousTasks = tasks;
        setTasks((items) =>
            items.map((item) => item.id === task.id ? { ...item, completedAt: completed ? new Date() : null } : item),
        );

        try {
            const updatedTask = await updateTask(project.id, task.id, { completedAt: completed ? new Date() : null });
            setTasks((items) => items.map((item) => item.id === updatedTask.id ? updatedTask : item));
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
            toast.success(completed ? "Tarefa concluída." : "Tarefa reaberta.");
        } catch {
            setTasks(previousTasks);
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
            toast.error("Não foi possível atualizar o status da tarefa.");
        }
    }

    async function moveSelectedTasks() {
        if (!selectedTaskIds.length || !bulkMoveTarget || isBulkMoving) return;
        setIsBulkMoving(true);
        try {
            await bulkMoveTasks(project.id, selectedTaskIds, bulkMoveTarget);
            let nextPosition = Math.max(-1, ...tasks.filter((task) => task.status === bulkMoveTarget).map((task) => task.position)) + 1;
            const positions = new Map(selectedTaskIds.map((id) => [id, nextPosition++]));
            setTasks((items) => items.map((task) => positions.has(task.id) ? { ...task, status: bulkMoveTarget, position: positions.get(task.id)! } : task));
            setSelectedTaskIds([]);
            setIsTaskSelectionMode(false);
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
            toast.success(`${selectedTaskIds.length} ${selectedTaskIds.length === 1 ? "tarefa movida" : "tarefas movidas"}.`);
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível mover as tarefas selecionadas.");
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
        } finally {
            setIsBulkMoving(false);
        }
    }

    function startQuickCreate(columnId: string) {
        setQuickCreateColumnId(columnId);
        setQuickCreateTitle("");
    }

    async function submitQuickCreate() {
        const title = quickCreateTitle.trim();
        const status = quickCreateColumnId;
        if (!title || title.length > 50 || !status || isQuickCreating) return;
        setIsQuickCreating(true);
        try {
            const created = await createTask(project.id, { title, status, priority: "low", projectId: project.id, dueDate: null });
            setTasks((items) => [...items, created]);
            setQuickCreateTitle("");
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
        } catch {
            toast.error("Não foi possível criar a tarefa. O título continua no campo.");
        } finally {
            setIsQuickCreating(false);
        }
    }

    async function changeTaskArchivedState(task: Task, archived: boolean) {
        const previousTasks = tasks;
        const archivedAt = archived ? new Date() : null;
        setTasks((items) =>
            items.map((item) =>
                item.id === task.id
                    ? { ...item, archivedAt, updatedAt: new Date() }
                    : item,
            ),
        );

        try {
            const updatedTask = await setTaskArchived(
                project.id,
                task.id,
                archived,
            );
            setTasks((items) =>
                items.map((item) =>
                    item.id === updatedTask.id ? updatedTask : item,
                ),
            );
            toast.success(
                archived ? "Tarefa arquivada." : "Tarefa restaurada.",
            );
        } catch (error) {
            setTasks(previousTasks);
            void queryClient.invalidateQueries({
                queryKey: taskQueryKey(project.id),
            });
            toast.error(
                error instanceof Error
                    ? error.message
                    : archived
                      ? "Não foi possível arquivar a tarefa."
                      : "Não foi possível restaurar a tarefa.",
            );
        }
    }

    async function undoCompleteAll(completion: Awaited<ReturnType<typeof completeAllTasks>>) {
        try {
            await undoCompleteAllTasks(project.id, completion);
            const snapshots = new Map(completion.tasks.map((task) => [task.id, task]));
            setTasks((items) =>
                items.map((task) => {
                    const snapshot = snapshots.get(task.id);
                    return snapshot
                        ? {
                            ...task,
                            completedAt: null,
                            updatedAt: new Date(),
                        }
                        : task;
                }),
            );
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
            toast.success("Conclusão em lote desfeita.");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível desfazer a conclusão.");
        }
    }

    async function confirmCompleteAll() {
        const columnId = columnToCompleteAll;
        if (!columnId || isCompletingAll) return;
        const columnTaskCount = tasksByStatus[columnId]?.filter((task) => !task.completedAt).length ?? 0;
        if (columnTaskCount === 0) {
            setColumnToCompleteAll(null);
            return;
        }

        setIsCompletingAll(true);
        try {
            const completion = await completeAllTasks(project.id, columnId);
            setColumnToCompleteAll(null);
            if (completion.tasks.length === 0) {
                void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
                toast("Não há mais tarefas abertas nesta coluna.");
                return;
            }

            const completedTasks = new Set(completion.tasks.map((task) => task.id));
            setTasks((items) =>
                items.map((task) => {
                    return !completedTasks.has(task.id)
                        ? task
                        : {
                            ...task,
                            completedAt: completion.completedAt,
                            updatedAt: completion.completedAt,
                        };
                }),
            );
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
            toast.success(
                `${completion.tasks.length} ${completion.tasks.length === 1 ? "tarefa concluída" : "tarefas concluídas"} na coluna ${completingColumn?.name ?? "selecionada"}.`,
                {
                    duration: 10_000,
                    action: {
                        label: "Desfazer",
                        onClick: () => void undoCompleteAll(completion),
                    },
                },
            );
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível concluir as tarefas.");
        } finally {
            setIsCompletingAll(false);
        }
    }

    function selectTaskView(view: "board" | "archived") {
        setTaskView(view);
        setIsMobileControlsOpen(false);
        setIsArchiveMenuOpen(false);
    }

    function openCreateModal(columnId?: string) {
        setSelectedTask(null);
        setSelectedProject(null);
        setError(null);
        setNewTaskColumnId(
            columnId ??
                columns.find(
                    (column) => !column.archivedAt,
                )?.id ??
                "todo",
        );
        setActiveModal("task");
    }

    function openEditProjectModal(project: Project) {
        setSelectedProject(project);
        setSelectedTask(null);
        setError(null);
        setActiveModal("project");
    }

    function openEditModal(task: Task) {
        setSelectedTask(task);
        setSelectedProject(null);
        setError(null);
        setActiveModal("task");
    }

    function closeModal() {
        setActiveModal(null);
        setSelectedProject(null);
        setSelectedTask(null);
    }

    function editColumn(column: ColumnView, focus: ColumnEditFocus) {
        setColumnEditor({
            id: column.id,
            name: column.name,
            iconOptionId: column.iconOptionId ?? selectableIconOptions[0]?.id ?? "",
            colorOptionId: column.colorOptionId ?? selectableColorOptions[0]?.id ?? "",
            focus,
        });
    }

    function startColumnNameEditing(column: ColumnView) {
        if (!isOwner || isSavingColumnNameRef.current) return;
        cancelColumnNameEditRef.current = false;
        setColumnNameEditor({ id: column.id, name: column.name });
    }

    function replaceCurrentColumn(column: Project["columns"][number]) {
        setCurrentProject((current) => ({
            ...current,
            columns: current.columns.map((item) =>
                item.id === column.id ? column : item,
            ),
        }));
    }

    async function saveColumnName(column: ColumnView, value: string) {
        if (cancelColumnNameEditRef.current) {
            cancelColumnNameEditRef.current = false;
            return;
        }
        if (isSavingColumnNameRef.current) return;

        const name = value.trim();
        if (!name) {
            setColumnNameEditor(null);
            toast.error("O nome da coluna não pode ficar vazio.");
            return;
        }
        if (name === column.name) {
            setColumnNameEditor(null);
            return;
        }

        const iconOptionId =
            column.iconOptionId ?? selectableIconOptions[0]?.id ?? "";
        const colorOptionId =
            column.colorOptionId ?? selectableColorOptions[0]?.id ?? "";
        if (!iconOptionId || !colorOptionId) {
            toast.error("Selecione um ícone e uma cor para a coluna.");
            return;
        }

        isSavingColumnNameRef.current = true;
        setIsSavingColumnName(true);
        try {
            const updatedColumn = await renameProjectColumn(
                project.id,
                column.id,
                { name, iconOptionId, colorOptionId },
            );
            replaceCurrentColumn(updatedColumn);
            setColumnNameEditor(null);
            toast.success("Coluna renomeada.");
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Não foi possível renomear a coluna.",
            );
        } finally {
            isSavingColumnNameRef.current = false;
            setIsSavingColumnName(false);
        }
    }

    async function saveColumn(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!columnEditor) return;

        const formData = new FormData(event.currentTarget);
        const name = String(formData.get("name") ?? "").trim();
        if (!name) return;
        if (!columnEditor.iconOptionId || !columnEditor.colorOptionId) {
            toast.error("Selecione um ícone e uma cor para a coluna.");
            return;
        }

        setIsSavingColumn(true);
        try {
            const columnInput = {
                name,
                iconOptionId: columnEditor.iconOptionId,
                colorOptionId: columnEditor.colorOptionId,
            };
            const column = columnEditor.id
                ? await renameProjectColumn(project.id, columnEditor.id, columnInput)
                : await createProjectColumn(project.id, columnInput);

            if (columnEditor.id) {
                replaceCurrentColumn(column);
            } else {
                setCurrentProject((current) => ({
                    ...current,
                    columns: [...current.columns, column],
                }));
            }
            setColumnEditor(null);
            toast.success(columnEditor.id ? "Coluna renomeada." : "Coluna adicionada.");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível salvar a coluna.");
        } finally {
            setIsSavingColumn(false);
        }
    }

    async function confirmDeleteColumn() {
        if (!columnToDelete || isDeletingColumn) return;
        setIsDeletingColumn(true);

        try {
            const columns = await deleteProjectColumn(project.id, columnToDelete.id);
            setCurrentProject((current) => ({ ...current, columns }));
            setColumnToDelete(null);
            toast.success("Coluna excluída.");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível excluir a coluna.");
        } finally {
            setIsDeletingColumn(false);
        }
    }

    async function changeColumnArchivedState(
        column: ColumnView,
        archived: boolean,
    ) {
        try {
            const updatedColumn = await setProjectColumnArchived(
                project.id,
                column.id,
                archived,
            );
            setCurrentProject((current) => ({
                ...current,
                columns: current.columns.map((item) =>
                    item.id === updatedColumn.id ? updatedColumn : item,
                ),
            }));
            toast.success(
                archived ? "Coluna arquivada." : "Coluna restaurada.",
            );
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : archived
                      ? "Não foi possível arquivar a coluna."
                      : "Não foi possível restaurar a coluna.",
            );
        }
    }

    async function saveColumnOrder(orderedVisibleColumnIds: string[]) {
        if (isReorderingColumns) return;

        const visibleColumnIds = visibleColumns.map((column) => column.id);
        if (
            orderedVisibleColumnIds.length !== visibleColumnIds.length ||
            new Set(orderedVisibleColumnIds).size !== visibleColumnIds.length ||
            visibleColumnIds.some((id) => !orderedVisibleColumnIds.includes(id))
        ) {
            toast.error("Não foi possível reordenar as colunas.");
            return;
        }

        if (
            orderedVisibleColumnIds.every(
                (id, index) => id === visibleColumnIds[index],
            )
        ) {
            return;
        }

        const visibleColumnIdSet = new Set(visibleColumnIds);
        const hiddenColumns = currentProject.columns.filter(
            (column) => !visibleColumnIdSet.has(column.id),
        );
        const previousColumns = currentProject.columns;
        const columnsById = new Map(
            previousColumns.map((column) => [column.id, column]),
        );
        const orderedColumnIds = [
            ...orderedVisibleColumnIds,
            ...hiddenColumns.map((column) => column.id),
        ];
        const reorderedColumns: Project["columns"] = [];
        for (const [position, id] of orderedColumnIds.entries()) {
            const column = columnsById.get(id);
            if (!column) {
                toast.error("Uma coluna do projeto não foi encontrada.");
                return;
            }
            reorderedColumns.push({ ...column, position });
        }

        setIsReorderingColumns(true);
        setCurrentProject((current) => ({
            ...current,
            columns: reorderedColumns,
        }));

        try {
            const savedColumns = await reorderProjectColumns(
                project.id,
                reorderedColumns.map((column) => column.id),
            );
            setCurrentProject((current) => ({
                ...current,
                columns: savedColumns,
            }));
        } catch (error) {
            setCurrentProject((current) => ({
                ...current,
                columns: previousColumns,
            }));
            toast.error(
                error instanceof Error
                    ? error.message
                    : "Não foi possível reordenar as colunas.",
            );
        } finally {
            setIsReorderingColumns(false);
        }
    }

    function handleDragStart(event: DragStartEvent) {
        const activeId = String(event.active.id);
        const columnId = getColumnIdFromDndId(activeId);
        if (columnId) {
            setActiveColumnId(columnId);
            setActiveTaskId(null);
            return;
        }

        setActiveColumnId(null);
        setActiveTaskId(activeId);
    }

    async function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        setActiveTaskId(null);
        setActiveColumnId(null);

        if (!over || active.id === over.id) return;

        const activeColumnId = getColumnIdFromDndId(String(active.id));
        if (activeColumnId) {
            const overColumnId = getColumnIdFromDndId(String(over.id));
            const visibleColumnIds = visibleColumns.map((column) => column.id);
            const oldIndex = visibleColumnIds.indexOf(activeColumnId);
            const newIndex = overColumnId
                ? visibleColumnIds.indexOf(overColumnId)
                : -1;
            if (oldIndex < 0 || newIndex < 0) return;

            const reorderedColumnIds = [...visibleColumnIds];
            const [movedColumnId] = reorderedColumnIds.splice(oldIndex, 1);
            if (!movedColumnId) return;
            reorderedColumnIds.splice(newIndex, 0, movedColumnId);
            await saveColumnOrder(reorderedColumnIds);
            return;
        }

        const activeTask = tasks.find(
            (task) => task.id === String(active.id),
        );

        const overTask = tasks.find(
            (task) => task.id === String(over.id),
        );

        if (!activeTask) return;



        const destinationStatus: TaskStatus | undefined =
            getColumnIdFromDndId(String(over.id)) ?? overTask?.status;

        const previousTasks = tasks;
        const previousById = new Map(previousTasks.map((task) => [task.id, task]));

        // Ordena as tarefas de origem e destino pela posição atual.
        const sourceTasks = tasks
            .filter((task) => task.status === activeTask.status)
            .sort((a, b) => a.position - b.position);

        const destinationTasks =
            activeTask.status === destinationStatus
                ? sourceTasks
                : tasks
                    .filter((task) => task.status === destinationStatus)
                    .sort((a, b) => a.position - b.position);

        // Remove a tarefa da coluna de origem.
        const sourceWithoutActive = sourceTasks.filter(
            (task) => task.id !== activeTask.id,
        );

        // Se soltou sobre uma tarefa, insere antes dela.
        // Se soltou sobre a coluna, adiciona ao final.
        const overIndex = overTask
            ? destinationTasks.findIndex(
                (task) => task.id === overTask.id,
            )
            : destinationTasks.length;

        const insertIndex = Math.max(
            0,
            overTask
                ? overIndex
                : destinationTasks.length,
        );

        let newSourceTasks = sourceWithoutActive;
        let newDestinationTasks: Task[];

        if (activeTask.status === destinationStatus) {
            newDestinationTasks = [...sourceWithoutActive];
            newDestinationTasks.splice(insertIndex, 0, activeTask);
            newSourceTasks = newDestinationTasks;
        } else {
            newDestinationTasks = [...destinationTasks];
            newDestinationTasks.splice(insertIndex, 0, activeTask);
        }

        // Recalcula as posições das tarefas afetadas.
        const updatedById = new Map<string, Task>();

        newSourceTasks.forEach((task, index) => {
            updatedById.set(task.id, {
                ...task,
                position: index,
            });
        });

        if (activeTask.status !== destinationStatus) {
            newDestinationTasks.forEach((task, index) => {
                updatedById.set(task.id, {
                    ...task,
                    status: destinationStatus as TaskStatus,
                    position: index,
                });
            });
        }

        const nextTasks = tasks.map(
            (task) => updatedById.get(task.id) ?? task,
        );

        // Atualiza a interface imediatamente.
        setTasks(nextTasks);

        try {
            // Persiste apenas as tarefas que realmente mudaram.
            const changedTasks = nextTasks.filter((task) => {
                const previous = previousById.get(task.id);

                return previous && (
                    previous.status !== task.status ||
                    previous.position !== task.position
                );
            });

            await Promise.all(
                changedTasks.map((task) =>
                    updateTask(project.id, task.id, {
                        status: task.status,
                        position: task.position,
                    }),
                ),
            );
            void queryClient.invalidateQueries({
                queryKey: taskQueryKey(project.id),
            });
        } catch {
            setTasks(previousTasks);
            void queryClient.invalidateQueries({
                queryKey: taskQueryKey(project.id),
            });
            toast.error(
                "Não foi possível reordenar as tarefas. Tente novamente.",
            );
        }
    }

    async function handleSubmitProject(data: ProjectFormData) {
        try {
            if (selectedProject) {
                const updatedProject = await updateProject(selectedProject.id, data);
                setCurrentProject((current) => ({
                    ...current,
                    ...updatedProject,
                }));
                toast.success("Projeto atualizado com sucesso!");
            } else {
                const newProject = await createProject(data);
                setCurrentProject(newProject);
                window.dispatchEvent(new Event("propeller:projects-changed"));
                toast.success("Projeto criado com sucesso!");
                router.push(`/projects/${newProject.id}`);
            }
            setError(null);
            closeModal();
        } catch (error) {
            const message = error instanceof Error
                ? error.message
                : "Não foi possível salvar o projeto. Tente novamente.";
            setError(message);
            toast.error(message);
        }
    }

    async function handleDeleteProject() {
        if (!selectedProject) return;
        setPendingDelete("project");
    }

    async function confirmDelete() {
        if (pendingDelete === "project" && selectedProject) {
            const target = selectedProject;
            setPendingDelete(null);
            closeModal();
            try {
                const deleted = await deleteProject(target.id);
                window.dispatchEvent(new Event("propeller:projects-changed"));
                showProjectDeletionToast([deleted], () => {
                    window.dispatchEvent(new Event("propeller:projects-changed"));
                    router.refresh();
                });
                router.push("/projects");
            } catch (error) {
                toast.error(error instanceof Error ? error.message : "Não foi possível excluir o projeto.");
            }
            return;
        }
        if (pendingDelete === "task" && selectedTask) {
            const target = selectedTask;
            setPendingDelete(null);
            setTasks((items) => items.filter((task) => task.id !== target.id));
            closeModal();
            let undone = false;
            const timer = window.setTimeout(async () => {
                if (undone) return;
                try {
                    await deleteTask(project.id, target.id);
                    void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
                    toast.success("Tarefa excluída.");
                }
                catch {
                    setTasks((items) => [...items, target]);
                    void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
                    toast.error("Não foi possível excluir a tarefa.");
                }
            }, 7000);
            toast("Tarefa será excluída em 7 segundos.", { duration: 7000, action: { label: "Desfazer", onClick: () => { undone = true; window.clearTimeout(timer); setTasks((items) => [...items, target]); toast.success("Exclusão cancelada."); } } });
        }
    }

    async function handleSubmitTask(data: TaskFormData): Promise<boolean> {
        const { description, ...taskData } = data;
        const descriptionChanged =
            !selectedTask ||
            description !== (selectedTask.description ?? "");
        const normalizedData = {
            ...taskData,
            ...(descriptionChanged
                ? { description: description.trim() || null }
                : {}),
        };
        try {
            if (selectedTask) {
                const updatedTask = await updateTask(project.id, selectedTask.id, normalizedData);
                setTasks((prevTasks) =>
                    prevTasks.map((task) =>
                        task.id === updatedTask.id ? updatedTask : task,
                    ),
                );
                void queryClient.invalidateQueries({
                    queryKey: taskQueryKey(project.id),
                });
                toast.success("Tarefa atualizada com sucesso!");
            } else {
                const newTask = await createTask(project.id, {
                    ...normalizedData,
                    // todo: get priority
                    priority: "low",
                    projectId: project.id,
                    dueDate: data.dueDate || null, // Ensure dueDate is either a Date or null
                });
                setTasks((prevTasks) => [...prevTasks, newTask]);
                void queryClient.invalidateQueries({
                    queryKey: taskQueryKey(project.id),
                });
                toast.success("Tarefa criada com sucesso!");
            }
            setError(null);
            closeModal();
            return true;
        } catch {
            setError("Não foi possível salvar a tarefa. Tente novamente.");
            toast.error("Não foi possível salvar a tarefa. Tente novamente.");
            return false;
        }
    }

    function handleTaskUpdated(updatedTask: Task) {
        setTasks((items) =>
            items.map((item) => item.id === updatedTask.id ? updatedTask : item),
        );
        setSelectedTask(updatedTask);
        void queryClient.invalidateQueries({
            queryKey: taskQueryKey(project.id),
        });
    }

    function handleProjectLabelsChanged(updatedLabels: ProjectLabel[]) {
        queryClient.setQueryData(projectLabelsQueryKey(project.id), updatedLabels);
        const labelsById = new Map(updatedLabels.map((label) => [label.id, label]));
        const updateTaskLabels = (task: Task): Task => ({
            ...task,
            labels: task.labels
                .map((label) => labelsById.get(label.id))
                .filter((label): label is ProjectLabel => label !== undefined),
        });
        setTasks((items) => items.map(updateTaskLabels));
        setSelectedTask((current) => current ? updateTaskLabels(current) : current);
    }

    async function handleDelete() {
        if (!selectedTask) return;
        setPendingDelete("task");

    }

    return (
        <div className="flex min-h-0 flex-col gap-3 text-foreground md:h-[calc(100dvh-3.25rem)]">
            <header className="flex min-h-10 shrink-0 items-center justify-between gap-1 border-b border-border/80 pb-2">
                <div className="flex min-w-0 items-center gap-1.5">
                    <Link
                        href="/projects"
                        aria-label="Voltar para projetos"
                        title="Voltar para projetos"
                        className="grid size-9 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground"
                    >
                        <ChevronLeft size={18} aria-hidden="true" />
                    </Link>
                    <h1
                        title={currentProject.name}
                        className="min-w-0 truncate text-lg font-semibold tracking-tight sm:text-xl"
                    >
                        {currentProject.name}
                    </h1>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 md:gap-1">
                    {taskQuery.isFetching && !taskQuery.isPending && (
                        <span
                            role="status"
                            aria-label="Atualizando tarefas"
                            title="Atualizando tarefas"
                            className="grid size-5 place-items-center text-muted-foreground"
                        >
                            <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                        </span>
                    )}
                    <div ref={archiveMenuRef} className="relative">
                        <button
                            type="button"
                            aria-label="Itens arquivados"
                            aria-haspopup="menu"
                            aria-expanded={isArchiveMenuOpen}
                            aria-controls={`project-archive-menu-${project.id}`}
                            title="Itens arquivados"
                            onClick={() =>
                                setIsArchiveMenuOpen((isOpen) => !isOpen)
                            }
                            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground md:size-10"
                        >
                            <Archive size={16} aria-hidden="true" />
                        </button>
                        {isArchiveMenuOpen && (
                            <div
                                id={`project-archive-menu-${project.id}`}
                                role="menu"
                                className="absolute right-0 top-full z-[80] mt-2 w-60 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-xl"
                            >
                                <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => selectTaskView("archived")}
                                    className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition hover:bg-secondary"
                                >
                                    <span className="flex items-center gap-2">
                                        <ArchiveRestore size={15} aria-hidden="true" />
                                        Tarefas e colunas
                                    </span>
                                    <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">
                                        {archivedTaskCount + archivedColumns.length}
                                    </span>
                                </button>
                                <Link
                                    role="menuitem"
                                    href="/projects?archived=true"
                                    onClick={() => setIsArchiveMenuOpen(false)}
                                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm transition hover:bg-secondary"
                                >
                                    <Archive size={15} aria-hidden="true" />
                                    Projetos arquivados
                                </Link>
                            </div>
                        )}
                    </div>
                    <NotificationCenter />
                    {isOwner && (
                        <button
                            type="button"
                            onClick={() => setIsLabelsModalOpen(true)}
                            aria-label="Gerenciar etiquetas do projeto"
                            title="Etiquetas do projeto"
                            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground md:size-10"
                        >
                            <Tag size={16} aria-hidden="true" />
                        </button>
                    )}
                    {isOwner && (
                        <button
                            type="button"
                            onClick={() => setIsMembersModalOpen(true)}
                            aria-label="Gerenciar membros do projeto"
                            title="Membros do projeto"
                            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground md:size-10"
                        >
                            <Users size={16} aria-hidden="true" />
                        </button>
                    )}
                    {isOwner && (
                        <button
                            type="button"
                            onClick={() => openEditProjectModal(currentProject)}
                            aria-label="Editar projeto"
                            title="Editar projeto"
                            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground md:size-10"
                        >
                            <Settings size={16} aria-hidden="true" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => { setIsTaskSelectionMode(true); setSelectedTaskIds([]); setBulkMoveTarget(columns.find((column) => !column.archivedAt)?.id ?? ""); }}
                        aria-label="Selecionar tarefas para movimentação em lote"
                        title="Mover tarefas"
                        className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground md:size-10"
                    >
                        <ArrowRightLeft size={16} aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={() => startQuickCreate(columns.find((column) => !column.archivedAt)?.id ?? "todo")}
                        disabled={taskQuery.isPending}
                        aria-label="Nova tarefa"
                        title="Nova tarefa"
                        className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground shadow-md shadow-primary/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 md:size-10"
                    >
                        <Plus size={17} aria-hidden="true" />
                    </button>
                </div>
            </header>
            <div className="flex shrink-0 items-center justify-end gap-3">
                <div ref={mobileControlsRef} className="relative ml-auto md:ml-0">
                    <button
                        ref={mobileControlsTriggerRef}
                        type="button"
                        aria-label="Mais controles do Kanban"
                        aria-expanded={isMobileControlsOpen}
                        aria-controls={`task-toolbar-controls-${project.id}`}
                        onClick={() =>
                            setIsMobileControlsOpen((isOpen) => !isOpen)
                        }
                        className="grid size-11 place-items-center rounded-lg border border-border bg-card text-muted-foreground shadow-sm transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:hidden"
                    >
                        <MoreHorizontal size={19} aria-hidden="true" />
                    </button>
                    <div
                        id={`task-toolbar-controls-${project.id}`}
                        className={`${isMobileControlsOpen ? "block" : "hidden"} absolute right-0 top-full z-[80] mt-2 w-[min(18rem,calc(100vw-2rem))] rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-xl md:static md:mt-0 md:block md:w-auto md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none`}
                    >
                        <div
                            role="group"
                            aria-label="Controles das tarefas"
                            className="flex flex-col gap-1 md:flex-row md:items-center md:gap-2"
                        >
                            <div
                                role="group"
                                aria-label="Visualização das tarefas"
                                className="flex flex-col gap-1 md:flex-row md:gap-2"
                            >
                                <button
                                    type="button"
                                    aria-pressed={taskView === "board"}
                                    onClick={() => selectTaskView("board")}
                                    className={`flex min-h-11 w-full items-center justify-between rounded-lg border px-3 py-2 text-sm font-medium transition md:min-h-10 md:w-auto md:justify-start ${taskView === "board" ? "border-primary/50 bg-primary/10 text-foreground" : "border-border bg-card text-muted-foreground hover:bg-secondary"}`}
                                >
                                    Quadro
                                </button>
                            </div>
                            <ProjectLabelFilter
                                projectId={project.id}
                                labels={projectLabels}
                                selectedLabelIds={selectedLabelIds}
                                isLoading={projectLabelsQuery.isPending}
                                isError={projectLabelsQuery.isError}
                                compact
                                onApply={setSelectedLabelIds}
                                onRetry={() => void projectLabelsQuery.refetch()}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {isTaskSelectionMode && (
                <div className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3 sm:flex-row sm:items-center">
                    <span className="text-sm font-medium">{selectedTaskIds.length} tarefas selecionadas</span>
                    <select aria-label="Coluna de destino" value={bulkMoveTarget} onChange={(event) => setBulkMoveTarget(event.target.value)} className="select-control min-h-10 flex-1 px-3">
                        {columns.filter((column) => !column.archivedAt).map((column) => <option key={column.id} value={column.id}>{column.name}</option>)}
                    </select>
                    <button type="button" onClick={() => void moveSelectedTasks()} disabled={!selectedTaskIds.length || !bulkMoveTarget || isBulkMoving} className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">{isBulkMoving ? "Movendo..." : "Mover tarefas"}</button>
                    <button type="button" onClick={() => { setIsTaskSelectionMode(false); setSelectedTaskIds([]); }} className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-secondary">Cancelar</button>
                </div>
            )}

            {error && (
                <p role="alert" className="rounded-lg border border-danger/20 bg-danger/10 px-4 py-3 text-sm text-danger">
                    {error}
                </p>
            )}

            {/* Kanban */}
            {taskQuery.isPending ? (
                <div role="status" aria-label="Carregando tarefas" className="grid min-h-64 place-items-center rounded-xl border border-border bg-card md:min-h-0 md:flex-1">
                    <span className="flex items-center gap-2 text-sm text-muted-foreground">
                        <LoaderCircle size={18} className="animate-spin" />
                        Carregando tarefas...
                    </span>
                </div>
            ) : taskQuery.isError && !taskQuery.data ? (
                <div role="alert" className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-danger/20 bg-danger/5 px-5 text-center md:min-h-0 md:flex-1">
                    <p className="text-sm text-danger">Não foi possível carregar as tarefas.</p>
                    <button
                        type="button"
                        onClick={() => void taskQuery.refetch()}
                        disabled={taskQuery.isFetching}
                        className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-60"
                    >
                        <RefreshCw size={15} />
                        Tentar novamente
                    </button>
                </div>
            ) : (
                <>
                    {taskQuery.isError && (
                        <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-danger/20 bg-danger/10 px-4 py-3 text-sm text-danger">
                            <span>Não foi possível atualizar as tarefas. Exibindo os dados salvos.</span>
                            <button
                                type="button"
                                onClick={() => void taskQuery.refetch()}
                                className="inline-flex shrink-0 items-center gap-1.5 font-medium underline underline-offset-2"
                            >
                                <RefreshCw size={14} />
                                Tentar novamente
                            </button>
                        </div>
                    )}
                    <DndContext
                        id="project-workspace-dnd"
                        sensors={sensors}
                        collisionDetection={projectCollisionDetection}
                        onDragStart={handleDragStart}
                        onDragEnd={handleDragEnd}
                        onDragCancel={() => {
                            setActiveTaskId(null);
                            setActiveColumnId(null);
                        }}
                    >
                        <SortableContext
                            items={visibleColumns.map(
                                (column) => `${COLUMN_DND_ID_PREFIX}${column.id}`,
                            )}
                            strategy={horizontalListSortingStrategy}
                        >
                        <div className="flex h-[min(68dvh,42rem)] min-h-[22rem] min-w-0 flex-1 items-start gap-4 overflow-x-auto overflow-y-hidden overscroll-x-contain pb-3 md:min-h-0 md:gap-5">
                            {visibleColumns.map((column) => {
                                const Icon = column.icon;
                                const columnTasks = filteredTasksByStatus[column.id] ?? [];
                                const columnFilters = columnTaskFilters[column.id]
                                    ?? DEFAULT_COLUMN_TASK_FILTERS;
                                const columnFilterCount = getColumnTaskFilterCount(columnFilters);
                                const isColumnFiltered = selectedLabelIds.length > 0
                                    || columnFilterCount > 0;
                                const disableTaskDrag = isColumnFiltered
                                    || columnFilters.sort !== "custom";
                                const isColumnSortable =
                                    isOwner &&
                                    taskView === "board" &&
                                    visibleColumns.length > 1 &&
                                    !isReorderingColumns;
                                const isEditingColumnName =
                                    columnNameEditor?.id === column.id;

                                return <TaskColumn
                                    key={column.id}
                                    column={column}
                                    isSortable={isColumnSortable}
                                >
                            {(dragHandle, onHeaderPointerDown, headerActivatorRef) => (
                                <>
                            {/* Column header */}
                            <div
                                ref={headerActivatorRef}
                                onPointerDown={onHeaderPointerDown}
                                tabIndex={isColumnSortable ? -1 : undefined}
                                className={`relative z-30 mb-4 flex items-center justify-between gap-2 px-1 py-1 ${isColumnSortable ? "cursor-grab active:cursor-grabbing" : ""}`}
                            >
                                {isEditingColumnName ? (
                                    <div className="flex min-w-0 flex-1 items-center gap-2">
                                        <Icon size={17} style={{ color: column.color }} />
                                        <input
                                            ref={columnNameInputRef}
                                            type="text"
                                            aria-label={`Renomear coluna ${column.name}`}
                                            value={columnNameEditor.name}
                                            maxLength={40}
                                            autoFocus
                                            disabled={isSavingColumnName}
                                            onChange={(event) => {
                                                const name = event.currentTarget.value;
                                                setColumnNameEditor((current) =>
                                                    current?.id === column.id
                                                        ? { ...current, name }
                                                        : current,
                                                );
                                            }}
                                            onBlur={(event) =>
                                                void saveColumnName(
                                                    column,
                                                    event.currentTarget.value,
                                                )
                                            }
                                            onKeyDown={(event) => {
                                                if (event.key === "Enter") {
                                                    event.preventDefault();
                                                    event.currentTarget.blur();
                                                } else if (event.key === "Escape") {
                                                    event.preventDefault();
                                                    cancelColumnNameEditRef.current = true;
                                                    setColumnNameEditor(null);
                                                }
                                            }}
                                            className="h-8 min-w-0 flex-1 rounded-md border border-primary bg-background px-2 text-sm font-semibold text-card-foreground outline-none focus:ring-2 focus:ring-primary/20"
                                        />
                                        <span className="rounded-md bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                                            {columnTasks.length}
                                        </span>
                                    </div>
                                ) : dragHandle(
                                    <>
                                        <Icon size={17} style={{ color: column.color }} />

                                        <h2
                                            onClick={
                                                isOwner
                                                    ? () => startColumnNameEditing(column)
                                                    : undefined
                                            }
                                            className={`min-w-0 truncate text-sm font-semibold text-card-foreground ${isOwner ? "cursor-text" : ""}`}
                                        >
                                            {column.name}
                                        </h2>

                                        <span className="rounded-md bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                                            {columnTasks.length}
                                        </span>
                                    </>,
                                )}
                                <div className="flex shrink-0 cursor-auto items-center gap-1">
                                    <ColumnTaskFilterMenu
                                        columnId={column.id}
                                        columnName={column.name}
                                        labels={projectLabels}
                                        filters={columnFilters}
                                        isLabelsLoading={projectLabelsQuery.isPending}
                                        isLabelsError={projectLabelsQuery.isError}
                                        onChange={(filters) =>
                                            updateColumnTaskFilters(column.id, filters)
                                        }
                                        onClear={() =>
                                            updateColumnTaskFilters(
                                                column.id,
                                                DEFAULT_COLUMN_TASK_FILTERS,
                                            )
                                        }
                                        onRetryLabels={() =>
                                            void projectLabelsQuery.refetch()
                                        }
                                    />
                                    <ColumnActionsMenu
                                        columnId={column.id}
                                        columnName={column.name}
                                        canManage={isOwner}
                                        canDelete={isOwner && column.isCustom}
                                        canArchive={column.isCustom}
                                        canAddTask={taskView === "board"}
                                        canCompleteAll={taskView === "board" && columnTasks.some((task) => !task.completedAt)}
                                        isCompletingAll={isCompletingAll || taskQuery.isPending}
                                        onAddTask={() => startQuickCreate(column.id)}
                                        onCompleteAll={() => setColumnToCompleteAll(column.id)}
                                        onArchive={() => void changeColumnArchivedState(column, true)}
                                        onEdit={(focus) =>
                                            focus === "name"
                                                ? startColumnNameEditing(column)
                                                : editColumn(column, focus)
                                        }
                                        onDelete={() => setColumnToDelete(column)}
                                    />
                                </div>
                            </div>

                            {quickCreateColumnId === column.id && taskView === "board" && (
                                <form className="mb-3 space-y-2" onSubmit={(event) => { event.preventDefault(); void submitQuickCreate(); }}>
                                    <input autoFocus aria-label="Título da nova tarefa" maxLength={50} value={quickCreateTitle} onChange={(event) => setQuickCreateTitle(event.target.value)} placeholder="Digite o título da tarefa" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" onKeyDown={(event) => { if (event.key === "Escape") { setQuickCreateColumnId(null); setQuickCreateTitle(""); } }} />
                                    <div className="flex justify-end gap-2">
                                        <button type="button" onClick={() => { setQuickCreateColumnId(null); setQuickCreateTitle(""); }} className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-secondary">Cancelar</button>
                                        <button type="submit" disabled={!quickCreateTitle.trim() || isQuickCreating} className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-50">Adicionar</button>
                                    </div>
                                </form>
                            )}

                            {/* Task cards */}
                            <SortableContext
                                items={columnTasks.map((task) => task.id)}
                                strategy={verticalListSortingStrategy}
                            >
                                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
                                    {columnTasks.length > 0 ? (
                                        columnTasks.map((task) => (
                                            <TaskCard
                                                key={task.id}
                                                task={task}
                                                onEdit={openEditModal}
                                                onComplete={(item) => void changeTaskStatus(item, true)}
                                                onReopen={(item) => void changeTaskStatus(item, false)}
                                                onArchive={(item) => void changeTaskArchivedState(item, true)}
                                                disableDrag={disableTaskDrag || isTaskSelectionMode}
                                                selectionMode={isTaskSelectionMode}
                                                selected={selectedTaskIds.includes(task.id)}
                                                onToggleSelection={(item) => setSelectedTaskIds((ids) => ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id])}
                                            />
                                        ))
                                    ) : (
                                        <div className="flex min-h-28 flex-col items-center justify-center rounded-lg border border-dashed border-border px-4 py-6 text-center">
                                            <p className="text-xs text-muted-foreground">
                                                {isColumnFiltered
                                                    ? "Nenhuma tarefa corresponde aos filtros desta coluna."
                                                    : tasks.length === 0
                                                        ? "Crie sua primeira tarefa para começar."
                                                        : "Nenhuma tarefa por aqui"}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </SortableContext>
                                </>
                            )}
                        </TaskColumn>;
                            })}
                            {taskView === "archived" && (
                                <section
                                    aria-label="Tarefas e colunas arquivadas"
                                    className="flex h-fit max-h-full w-[min(88vw,22rem)] max-w-full shrink-0 min-h-0 min-w-0 flex-col rounded-xl border border-border bg-card p-3"
                                >
                                    <div className="mb-3 flex items-center justify-between gap-2 px-1 py-1">
                                        <h2 className="flex items-center gap-2 text-sm font-semibold">
                                            <Archive size={16} aria-hidden="true" />
                                            Arquivados
                                        </h2>
                                        <span className="rounded-md bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                                            {archivedTaskCount + archivedColumns.length}
                                        </span>
                                    </div>
                                    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
                                        {filteredArchivedTasks.map((task) => (
                                            <div key={task.id} className="space-y-1">
                                                <p className="px-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                                                    Tarefa arquivada · {columns.find((column) => column.id === task.status)?.name ?? "Coluna removida"}
                                                </p>
                                                <TaskCard
                                                    task={task}
                                                    onEdit={openEditModal}
                                                    onRestore={(item) => void changeTaskArchivedState(item, false)}
                                                    compact
                                                    disableDrag
                                                />
                                            </div>
                                        ))}
                                        {archivedColumns.map((column) => {
                                            const Icon = column.icon;
                                            const columnTasks =
                                                filteredTasksByStatus[column.id] ?? [];
                                            return (
                                                <section
                                                    key={column.id}
                                                    className="space-y-2 rounded-lg border border-border/70 p-2"
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <h3 className="flex min-w-0 items-center gap-1.5 text-xs font-semibold">
                                                            <Icon
                                                                size={14}
                                                                style={{ color: column.color }}
                                                                aria-hidden="true"
                                                            />
                                                            <span className="truncate">{column.name}</span>
                                                            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                                                                {columnTasks.length}
                                                            </span>
                                                        </h3>
                                                        {isOwner && (
                                                            <button
                                                                type="button"
                                                                onClick={() => void changeColumnArchivedState(column, false)}
                                                                aria-label={`Restaurar coluna ${column.name}`}
                                                                title="Restaurar coluna"
                                                                className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                                                            >
                                                                <ArchiveRestore size={15} aria-hidden="true" />
                                                            </button>
                                                        )}
                                                    </div>
                                                    {columnTasks.length > 0 ? (
                                                        columnTasks.map((task) => (
                                                            <TaskCard
                                                                key={task.id}
                                                                task={task}
                                                                onEdit={openEditModal}
                                                                onComplete={(item) => void changeTaskStatus(item, true)}
                                                                onReopen={(item) => void changeTaskStatus(item, false)}
                                                                onArchive={(item) => void changeTaskArchivedState(item, true)}
                                                                compact
                                                                disableDrag
                                                            />
                                                        ))
                                                    ) : (
                                                        <p className="px-1 py-2 text-xs text-muted-foreground">
                                                            {tasksByStatus[column.id]?.length
                                                                ? "Nenhuma tarefa corresponde aos filtros atuais."
                                                                : "Esta coluna não possui tarefas."}
                                                        </p>
                                                    )}
                                                </section>
                                            );
                                        })}
                                        {filteredArchivedTasks.length === 0 &&
                                            archivedColumns.length === 0 && (
                                                <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                                                    {archivedTasks.length > 0
                                                        ? "Nenhuma tarefa arquivada corresponde aos filtros."
                                                        : "Não há itens arquivados."}
                                                </p>
                                            )}
                                    </div>
                                </section>
                            )}
                            {isOwner && taskView === "board" && (
                        <button
                            type="button"
                            onClick={() => setColumnEditor({
                                id: null,
                                name: "",
                                iconOptionId: selectableIconOptions[0]?.id ?? "",
                                colorOptionId: selectableColorOptions[0]?.id ?? "",
                                focus: "name",
                            })}
                            disabled={freeColumnLimitReached}
                            title={freeColumnLimitReached ? "O plano Free permite uma coluna personalizada por projeto" : undefined}
                            className="flex h-full w-[min(88vw,22rem)] max-w-full shrink-0 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card/40 px-5 text-center text-sm text-muted-foreground transition hover:border-primary/60 hover:bg-primary/5 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 md:w-[22rem]"
                        >
                            <span className="grid size-10 place-items-center rounded-full border border-current/20">
                                <Plus size={18} />
                            </span>
                            <span className="font-semibold">Nova coluna</span>
                            <span className="max-w-48 text-xs">
                                {freeColumnLimitReached
                                    ? "Limite do plano Free atingido"
                                    : "Adicione uma etapa ao seu fluxo"}
                            </span>
                        </button>
                            )}
                        </div>
                        </SortableContext>
                        <DragOverlay dropAnimation={null}>
                            {activeColumn ? (
                                <ColumnDragPreview
                                    column={activeColumn}
                                    tasks={filteredTasksByStatus[activeColumn.id] ?? []}
                                />
                            ) : activeTask ? (
                                <TaskCard
                                    task={activeTask}
                                    onEdit={openEditModal}
                                    isOverlay
                                />
                            ) : null}
                        </DragOverlay>
                    </DndContext>
                </>
            )}

            <TaskModal
                open={activeModal === "task"}
                projectId={project.id}
                plan={isPremium ? "premium" : "free"}
                columns={taskModalColumns}
                initialColumnId={newTaskColumnId}
                projectLabels={projectLabels}
                availableAssignees={availableAssignees}
                task={selectedTask}
                onClose={closeModal}
                onSubmit={handleSubmitTask}
                onTaskUpdated={handleTaskUpdated}
                onDelete={selectedTask ? handleDelete : undefined}
            />

            <ProjectModal
                open={isOwner && activeModal === "project"}
                project={selectedProject}
                onClose={closeModal}
                onSubmit={handleSubmitProject}
                onDelete={handleDeleteProject}
            />
            <ProjectLabelsModal
                open={isOwner && isLabelsModalOpen}
                projectId={project.id}
                labels={projectLabels}
                onClose={() => setIsLabelsModalOpen(false)}
                onLabelsChanged={handleProjectLabelsChanged}
            />
            <ProjectMembersModal
                open={isOwner && isMembersModalOpen}
                projectId={project.id}
                projectName={currentProject.name}
                onClose={() => setIsMembersModalOpen(false)}
            />
            {columnEditor && (
                <div
                    className="fixed inset-0 z-[60] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !isSavingColumn) {
                            setColumnEditor(null);
                        }
                    }}
                >
                    <form
                        onSubmit={saveColumn}
                        className="w-full max-w-md space-y-4 rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl"
                    >
                        <h2 className="text-lg font-semibold">
                            {columnEditor.id ? "Editar coluna" : "Nova coluna"}
                        </h2>
                        <label className="block space-y-1.5 text-sm font-medium">
                            Nome
                            <input
                                name="name"
                                defaultValue={columnEditor.name}
                                required
                                maxLength={40}
                                autoFocus={columnEditor.focus === "name"}
                                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary"
                            />
                        </label>
                        {columnOptionsQuery.isPending ? (
                            <p className="text-sm text-muted-foreground">Carregando opções de ícones e cores…</p>
                        ) : columnOptionsQuery.isError ? (
                            <div role="alert" className="flex items-center justify-between gap-3 text-sm text-danger">
                                <span>Não foi possível carregar as opções.</span>
                                <button
                                    type="button"
                                    onClick={() => void columnOptionsQuery.refetch()}
                                    className="font-medium underline underline-offset-2"
                                >
                                    Tentar novamente
                                </button>
                            </div>
                        ) : (
                            <>
                                <fieldset className="space-y-2">
                                    <legend className="text-sm font-medium">Ícone</legend>
                                    <div role="group" aria-label="Ícone da coluna" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                        {columnOptions.filter((option) =>
                                            option.kind === "icon" &&
                                            (option.enabled || option.id === columnEditor.iconOptionId),
                                        ).map((option) => {
                                            const OptionIcon = getProjectColumnIcon(option.value);
                                            const selected = columnEditor.iconOptionId === option.id;
                                            return (
                                                <button
                                                    key={option.id}
                                                    type="button"
                                                    autoFocus={columnEditor.focus === "icon" && option.id === selectableIconOptions[0]?.id}
                                                    aria-pressed={selected}
                                                    disabled={isSavingColumn || !option.enabled}
                                                    onClick={() => setColumnEditor((current) => current ? { ...current, iconOptionId: option.id } : current)}
                                                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition disabled:cursor-not-allowed disabled:opacity-60 ${selected ? "border-primary bg-primary/10 text-foreground" : "border-border bg-background text-muted-foreground hover:bg-secondary"}`}
                                                >
                                                    <OptionIcon size={16} aria-hidden="true" />
                                                    <span className="truncate">{option.label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </fieldset>
                                <fieldset className="space-y-2">
                                    <legend className="text-sm font-medium">Cor do ícone</legend>
                                    <div role="group" aria-label="Cor do ícone da coluna" className="flex flex-wrap gap-2">
                                        {columnOptions.filter((option) =>
                                            option.kind === "color" &&
                                            (option.enabled || option.id === columnEditor.colorOptionId),
                                        ).map((option) => {
                                            const selected = columnEditor.colorOptionId === option.id;
                                            return (
                                                <button
                                                    key={option.id}
                                                    type="button"
                                                    autoFocus={columnEditor.focus === "color" && option.id === selectableColorOptions[0]?.id}
                                                    aria-pressed={selected}
                                                    disabled={isSavingColumn || !option.enabled}
                                                    onClick={() => setColumnEditor((current) => current ? { ...current, colorOptionId: option.id } : current)}
                                                    className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition disabled:cursor-not-allowed disabled:opacity-60 ${selected ? "border-primary bg-primary/10 text-foreground" : "border-border bg-background text-muted-foreground hover:bg-secondary"}`}
                                                >
                                                    <span
                                                        aria-hidden="true"
                                                        className="size-4 rounded-full border border-black/10"
                                                        style={{ backgroundColor: option.value }}
                                                    />
                                                    {option.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </fieldset>
                                {(selectableIconOptions.length === 0 || selectableColorOptions.length === 0) && (
                                    <p className="text-xs text-warning">O administrador precisa disponibilizar ao menos um ícone e uma cor.</p>
                                )}
                            </>
                        )}
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setColumnEditor(null)}
                                disabled={isSavingColumn}
                                className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-50"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={isSavingColumn || columnOptionsQuery.isPending || columnOptionsQuery.isError || selectableIconOptions.length === 0 || selectableColorOptions.length === 0 || !columnEditor.iconOptionId || !columnEditor.colorOptionId}
                                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                            >
                                {isSavingColumn ? "Salvando..." : "Salvar"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
            {columnToDelete && (
                <div
                    className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !isDeletingColumn) {
                            setColumnToDelete(null);
                        }
                    }}
                >
                    <section
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="delete-column-title"
                        aria-describedby="delete-column-description"
                        className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl"
                    >
                        <h2 id="delete-column-title" className="text-lg font-semibold">
                            Excluir coluna?
                        </h2>
                        <p id="delete-column-description" className="mt-2 text-sm leading-6 text-muted-foreground">
                            {deletingColumnTaskCount
                                ? `A coluna “${columnToDelete.name}” ainda possui ${deletingColumnTaskCount} ${deletingColumnTaskCount === 1 ? "tarefa" : "tarefas"}. Mova ${deletingColumnTaskCount === 1 ? "a tarefa" : "as tarefas"} para outra coluna antes de excluí-la.`
                                : `A coluna “${columnToDelete.name}” será removida. Nenhuma tarefa será excluída.`}
                        </p>
                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setColumnToDelete(null)}
                                disabled={isDeletingColumn}
                                autoFocus
                                className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary disabled:opacity-50"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={() => void confirmDeleteColumn()}
                                disabled={isDeletingColumn || deletingColumnTaskCount > 0}
                                className="inline-flex items-center gap-2 rounded-lg bg-danger px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isDeletingColumn && <LoaderCircle size={15} className="animate-spin" />}
                                {isDeletingColumn ? "Excluindo..." : "Excluir coluna"}
                            </button>
                        </div>
                    </section>
                </div>
            )}
            {pendingDelete && <div className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"><section role="alertdialog" aria-modal="true" className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl"><h2 className="text-lg font-semibold">Excluir {pendingDelete === "task" ? "tarefa" : "projeto"}?</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{pendingDelete === "task" ? `A tarefa “${selectedTask?.title}” será removida. Você terá 7 segundos para desfazer.` : `O projeto “${selectedProject?.name}” e suas tarefas serão ocultados agora e excluídos permanentemente em 10 segundos. Use o botão Restaurar na notificação para cancelar.`}</p><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setPendingDelete(null)} className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary">Cancelar</button><button type="button" onClick={confirmDelete} className="rounded-lg bg-danger px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110">Excluir</button></div></section></div>}
            {columnToCompleteAll && completingColumn && (
                <div className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-sm">
                    <section
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="complete-all-title"
                        aria-describedby="complete-all-description"
                        className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl"
                    >
                        <h2 id="complete-all-title" className="text-lg font-semibold">
                            Concluir todas as tarefas desta coluna?
                        </h2>
                        <p id="complete-all-description" className="mt-2 text-sm leading-6 text-muted-foreground">
                            {completingTaskCount} {completingTaskCount === 1 ? "tarefa será concluída" : "tarefas serão concluídas"} na coluna {completingColumn.name}. Você poderá desfazer por 10 segundos.
                        </p>
                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setColumnToCompleteAll(null)}
                                disabled={isCompletingAll}
                                className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary disabled:opacity-50"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={() => void confirmCompleteAll()}
                                disabled={isCompletingAll || completingTaskCount === 0}
                                className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:cursor-wait disabled:opacity-50"
                            >
                                {isCompletingAll ? "Concluindo..." : "Confirmar"}
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
}
