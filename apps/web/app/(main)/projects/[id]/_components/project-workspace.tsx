"use client";

import {
    cloneElement,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useId,
    type CSSProperties,
    type ReactElement,
    type PointerEvent as ReactPointerEvent,
    type PointerEventHandler,
    type ReactNode,
    type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { authClient } from "../../../../../lib/auth-client";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Project } from "../../../../src/schemas/project";
import type { Task } from "../../../../src/schemas/tasks";
import {
    createTask,
    deleteTask,
    getTasks,
    setTaskArchived,
    archiveTasksInColumn,
    taskQueryKey,
    taskTimelineQueryPrefix,
    updateTask,
    completeAllTasks,
    undoCompleteAllTasks,
} from "../../../../src/services/tasks";
import {
    Archive,
    ArchiveRestore,
    ArrowLeft,
    ArrowRight,
    CheckCheck,
    ChevronLeft,
    CircleCheck,
    Filter,
    Search,
    Info,
    Check,
    SignalLow,
    SignalMedium,
    SignalHigh,
    LoaderCircle,
    MoreHorizontal,
    Plus,
    RefreshCw,
    Settings,
    Tag,
    Trash2,
    Users,
    UserRoundCheck,
    X,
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
    MouseSensor,
    TouchSensor,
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
    getProject,
} from "../../../../src/services/projects-client";
import { showProjectDeletionToast } from "../../_components/project-deletion-toast";
import ProjectLabelsModal from "./project-labels-modal";
import ProjectMembersModal from "./project-members-modal";
import ProjectLabelBadge from "./project-label-badge";
import { Button } from "../../../_components/button";
import { UnderlineTabs } from "../../../_components/underline-tabs";
import type { ProjectLabel } from "../../../../src/schemas/project-labels";
import {
    getProjectLabels,
    projectLabelsQueryKey,
} from "../../../../src/services/project-labels";
import { ProjectColumnIcon } from "../../../../src/components/project-column-icon";
import { Select } from "../../../../src/components/select";
import type { ProjectColumnIconPickerModalProps } from "../../../../src/components/project-column-icon-picker-modal";
import { getProjectMembers } from "../../../../src/services/project-members";
import { subscribeToProject } from "../../../../src/realtime/project-realtime";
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

function ProjectActionTooltip({ label, children }: { label: string; children: ReactElement<{ "aria-describedby"?: string }> }) {
    const id = useId();
    const wrapperRef = useRef<HTMLSpanElement>(null);
    const tooltipRef = useRef<HTMLSpanElement>(null);
    const [open, setOpen] = useState(false);
    const [position, setPosition] = useState({ top: 0, left: 0 });
    const [themeColors, setThemeColors] = useState<CSSProperties>({});

    useLayoutEffect(() => {
        if (!open || !wrapperRef.current || !tooltipRef.current) return;
        const update = () => {
            const trigger = wrapperRef.current?.querySelector("button");
            const tooltip = tooltipRef.current;
            if (!trigger || !tooltip) return;
            const rect = trigger.getBoundingClientRect();
            const tip = tooltip.getBoundingClientRect();
            const margin = 8;
            const below = rect.bottom + margin + tip.height <= window.innerHeight - margin;
            const top = below
                ? rect.bottom + margin
                : Math.max(margin, rect.top - tip.height - margin);
            const left = Math.min(
                Math.max(margin, rect.left + rect.width / 2 - tip.width / 2),
                window.innerWidth - tip.width - margin,
            );
            setPosition({ top, left });
            const appStyle = getComputedStyle(document.getElementById("main-app") ?? document.documentElement);
            setThemeColors({
                backgroundColor: appStyle.getPropertyValue("--popover").trim(),
                color: appStyle.getPropertyValue("--popover-foreground").trim(),
                borderColor: appStyle.getPropertyValue("--border").trim(),
            });
        };
        update();
        window.addEventListener("resize", update);
        window.addEventListener("scroll", update, true);
        return () => {
            window.removeEventListener("resize", update);
            window.removeEventListener("scroll", update, true);
        };
    }, [open]);

    return (
        <span ref={wrapperRef} className="contents" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocusCapture={() => setOpen(true)} onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false);
        }}>
            {cloneElement(children, { "aria-describedby": open ? id : undefined })}
            {open && typeof document !== "undefined" && createPortal(
                <span ref={tooltipRef} id={id} role="tooltip" style={{ ...position, ...themeColors, position: "fixed", maxWidth: "calc(100vw - 16px)" }} className="pointer-events-none z-[200] whitespace-nowrap rounded-md border px-2 py-1 text-xs shadow-lg">
                    {label}
                </span>,
                document.body,
            )}
        </span>
    );
}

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
    color: string;
};
interface ProjectWorkspaceProps {
    project: Project;
    isPremium: boolean;
    initialNow: number;
}

const ColumnIconPickerModal = dynamic<ProjectColumnIconPickerModalProps>(
    () => import("../../../../src/components/project-column-icon-picker-modal").then(
        (module) => module.ProjectColumnIconPickerModal,
    ),
    { ssr: false },
);

const columnStyles: Record<string, Pick<ColumnView, "color">> = {
    todo: { color: "#94a3b8" },
    in_progress: { color: "#3b82f6" },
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
    canArchiveTasks: boolean;
    canCompleteAll: boolean;
    isCompletingAll: boolean;
    isArchivingTasks: boolean;
    onCompleteAll: () => void;
    onArchiveTasks: () => void;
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
    canArchiveTasks,
    canCompleteAll,
    isCompletingAll,
    isArchivingTasks,
    onCompleteAll,
    onArchiveTasks,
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
                    {canArchiveTasks && (
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => selectAction(onArchiveTasks)}
                            disabled={isArchivingTasks}
                            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none disabled:cursor-wait disabled:opacity-50"
                        >
                            <Archive size={14} aria-hidden="true" />
                            Arquivar todas as tarefas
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
                className="flex max-h-[min(78dvh,38rem)] w-full max-w-[460px] flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl"
            >
                <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border p-6">
                    <div className="flex min-w-0 items-center gap-2">
                        <h2 id={`${id}-title`} className="text-base font-semibold">
                            {title}
                        </h2>
                        <span className="group relative inline-flex shrink-0">
                            <button type="button" aria-label="Sobre os filtros" aria-describedby={`${id}-description`} className="grid size-7 place-items-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                                <Info size={15} aria-hidden="true" />
                            </button>
                            <span id={`${id}-description`} role="tooltip" className="pointer-events-none absolute left-0 top-full z-10 mt-2 w-64 rounded-lg border border-border bg-popover px-3 py-2 text-xs font-normal leading-5 text-popover-foreground opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                                {description}
                            </span>
                        </span>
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
                <div className="min-h-0 flex-1 overflow-y-auto p-6">
                    {children}
                </div>
                <footer className="flex shrink-0 flex-col-reverse gap-2 border-t border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
                    {footer}
                </footer>
            </section>
        </div>,
        portalTarget,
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
    Icon: typeof SignalLow;
}[] = [
    { value: "low", label: "Baixa", Icon: SignalLow },
    { value: "medium", label: "Média", Icon: SignalMedium },
    { value: "high", label: "Alta", Icon: SignalHigh },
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
                                className="h-10 rounded-md px-3 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:mr-auto"
                            >
                                Limpar filtros
                            </button>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    disabled={invalidDateRange}
                                    onClick={() => {
                                        onChange(draftFilters);
                                        closeModal();
                                    }}
                                    className="h-10 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    Aplicar filtros
                                </button>
                            </div>
                        </>
                    }
                >
                    <div className="divide-y divide-border [&>fieldset]:py-5 first:[&>fieldset]:pt-0 last:[&>fieldset]:pb-0">
                        <fieldset className="space-y-3">
                            <legend className="mb-1 text-sm font-semibold">
                                Etiquetas
                            </legend>
                            {isLabelsLoading ? (
                                <p role="status" className="px-1 py-2 text-sm text-muted-foreground">
                                    Carregando etiquetas...
                                </p>
                            ) : labels.length > 0 ? (
                                <div className="flex flex-wrap gap-2">
                                    {labels.map((label) => (
                                        <button
                                            key={label.id}
                                            type="button"
                                            aria-pressed={draftFilters.labelIds.includes(label.id)}
                                            onClick={() => toggleDraftLabel(label.id)}
                                            className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${draftFilters.labelIds.includes(label.id) ? "border-primary bg-primary/10 text-foreground" : "border-border hover:bg-secondary"}`}
                                        >
                                            <span
                                                aria-hidden="true"
                                                className="size-3 shrink-0 rounded-full"
                                                style={{ backgroundColor: label.color }}
                                            />
                                            <span className="min-w-0 truncate">{label.name}</span>
                                            {draftFilters.labelIds.includes(label.id) && <Check size={14} aria-hidden="true" />}
                                        </button>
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

                        <fieldset className="space-y-3">
                            <legend className="mb-1 text-sm font-semibold">
                                Prioridade
                            </legend>
                            <div className="grid grid-cols-3 gap-2">
                                {priorityFilterOptions.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        aria-pressed={draftFilters.priorities.includes(option.value)}
                                        onClick={() => toggleDraftPriority(option.value)}
                                        className={`inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-md border px-2 text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${draftFilters.priorities.includes(option.value) ? "border-primary/40 bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:bg-secondary"}`}
                                    >
                                        <option.Icon size={16} aria-hidden="true" />
                                        {option.label}
                                    </button>
                                ))}
                            </div>
                        </fieldset>

                        <fieldset className="space-y-3">
                            <legend className="mb-1 text-sm font-semibold">
                                Última atualização
                            </legend>
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                                        className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground"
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
                                        className="h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground"
                                    />
                                </label>
                            </div>
                            {invalidDateRange && (
                                <p role="alert" className="text-sm text-danger">
                                    A data inicial deve ser anterior ou igual à data final.
                                </p>
                            )}
                        </fieldset>

                        <fieldset className="space-y-3">
                            <legend className="mb-1 text-sm font-semibold">
                                Ordenar por
                            </legend>
                            <Select
                                aria-label={`Ordenar tarefas da coluna ${columnName}`}
                                value={draftFilters.sort}
                                onValueChange={(value) => setDraftFilters((current) => ({ ...current, sort: value as ColumnTaskSort }))}
                                options={columnSortOptions}
                                className="w-full"
                            />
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
                borderTopColor: column.color,
                transform: transform
                    ? `translate3d(${transform.x}px, ${transform.y}px, 0) scaleX(${transform.scaleX}) rotate(${isDragging ? "-2deg" : "0deg"}) scaleY(${transform.scaleY})`
                    : undefined,
                transition,
            }}
            id={`column-panel-${column.id}`}
            role="region"
            aria-label={`Coluna ${column.name}`}
            className={`flex h-fit max-h-full w-[min(88vw,17.5rem)] max-w-full shrink-0 min-h-0 min-w-0 cursor-auto flex-col rounded-md border border-t-2 p-2.5 transition-colors md:w-[17.5rem] ${isOver
                ? "border-primary/60 bg-primary/5"
                : "border-border bg-[var(--column-surface)]"
                } ${isDragging ? "relative z-10 opacity-0" : ""} md:flex`}
        >
            {children(dragHandle, handleHeaderPointerDown, setActivatorNodeRef)}
        </section>
    );
}

function ColumnDragPreview({
    html,
    width,
    height,
}: {
    html: string;
    width: number;
    height: number;
}) {
    return (
        <div
            aria-hidden="true"
            className="pointer-events-none shrink-0"
            style={{ width, height }}
            dangerouslySetInnerHTML={{ __html: html }}
        />
    );
}

interface ColumnDragSnapshot {
    html: string;
    width: number;
    height: number;
}

interface BoardPanPointer {
    pointerId: number;
    startX: number;
    startY: number;
    startScrollLeft: number;
    isPanning: boolean;
}

export default function ProjectWorkspace({
    project,
    isPremium,
    initialNow,
}: ProjectWorkspaceProps) {
    const router = useRouter();
    const queryClient = useQueryClient();
    const { data: session } = authClient.useSession();
    const currentUserId = session?.user.id;
    const [currentProject, setCurrentProject] = useState(project);
    const isOwner = currentProject.accessRole === "owner";
    const columnOptionsQuery = useQuery({
        queryKey: ["project-column-options"],
        queryFn: getProjectColumnOptions,
        staleTime: 5 * 60 * 1000,
    });
    const columnOptions = columnOptionsQuery.data ?? [];
    const selectableColorOptions = columnOptions.filter(
        (option) => option.kind === "color" && option.enabled,
    );
    const [taskView, setTaskView] = useState<"board" | "archived">("board");
    const [isHeaderActionsOpen, setIsHeaderActionsOpen] = useState(false);
    const headerActionsRef = useRef<HTMLDivElement>(null);
    const dragClickGuardRef = useRef<{ taskId: string; expiresAt: number } | null>(null);
    const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
    const [assignedToMeOnly, setAssignedToMeOnly] = useState(false);
    const [archivedTab, setArchivedTab] = useState<"tasks" | "columns">("tasks");
    const [archivedSearch, setArchivedSearch] = useState("");
    const [archivedSort, setArchivedSort] = useState<"newest" | "due" | "name-asc" | "name-desc">("newest");
    const [columnTaskFiltersByProject, setColumnTaskFiltersByProject] =
        useState<Record<string, Record<string, ColumnTaskFilters>>>({});
    const columnTaskFilters = columnTaskFiltersByProject[project.id] ?? {};
    const columns = useMemo(
        () =>
            [...currentProject.columns]
                .sort((a, b) => a.position - b.position)
                .map((column) => {
                    const options = columnOptionsQuery.data ?? [];
                    const colorOption = options.find(
                        (option) => option.id === column.colorOptionId,
                    );
                    const fallback = columnStyles[column.id] ?? {
                        color: "#94a3b8",
                    };
                    return {
                        ...column,
                        color: colorOption?.value ?? fallback.color,
                    };
                }),
        [currentProject.columns, columnOptionsQuery.data],
    );
    const taskQuery = useQuery({
        queryKey: taskQueryKey(project.id, currentUserId ?? null),
        queryFn: () => getTasks(project.id),
        initialData: project.tasks,
        enabled: Boolean(currentUserId),
    });
    const projectLabelsQuery = useQuery({
        queryKey: projectLabelsQueryKey(project.id, currentUserId ?? null),
        queryFn: () => getProjectLabels(project.id),
        enabled: Boolean(currentUserId),
    });
    const projectMembersQuery = useQuery({
        queryKey: ["users", currentUserId ?? null, "projects", project.id, "members"],
        queryFn: () => getProjectMembers(project.id),
        enabled: Boolean(currentUserId),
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
    const tasks = taskQuery.data ?? [];
    const taskOrderRevision = useRef(0);
    const taskReordering = useRef(false);
    const taskMutationInFlight = useRef(false);
    const pendingRealtimeSync = useRef(false);
    function flushPendingRealtimeSync() {
        if (!pendingRealtimeSync.current || taskReordering.current || taskMutationInFlight.current) return;
        pendingRealtimeSync.current = false;
        const receivedRevision = taskOrderRevision.current;
        void getProject(project.id).then((updatedProject) => {
            if (taskReordering.current || taskMutationInFlight.current || receivedRevision !== taskOrderRevision.current) {
                pendingRealtimeSync.current = true;
                flushPendingRealtimeSync();
                return;
            }
            setCurrentProject(updatedProject);
            queryClient.setQueryData(taskQueryKey(project.id, currentUserId ?? null), updatedProject.tasks ?? []);
        }).catch(() => {
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id, currentUserId ?? null) });
        });
    }
    useEffect(() => subscribeToProject(project.id, (message) => {
        if (message.scope === "comments") {
            void queryClient.invalidateQueries({
                queryKey: taskTimelineQueryPrefix(project.id, currentUserId ?? null),
            });
            return;
        }
        if (message.scope === "agenda") return;
        const receivedRevision = taskOrderRevision.current;
        void getProject(project.id).then((updatedProject) => {
            if (taskReordering.current || taskMutationInFlight.current || receivedRevision !== taskOrderRevision.current) {
                pendingRealtimeSync.current = true;
                flushPendingRealtimeSync();
                return;
            }
            const updatedTasks = updatedProject.tasks ?? [];
            setCurrentProject(updatedProject);
            queryClient.setQueryData(taskQueryKey(project.id, currentUserId ?? null), updatedTasks);
            setSelectedTask((current) => {
                if (!current) return current;
                return updatedTasks.find((task) => task.id === current.id) ?? current;
            });
            if (message.scope === "labels") {
                void queryClient.invalidateQueries({ queryKey: projectLabelsQueryKey(project.id, currentUserId ?? null) });
            }
            if (message.scope === "members") {
                void queryClient.invalidateQueries({ queryKey: ["users", currentUserId ?? null, "projects", project.id, "members"] });
            }
        }).catch(() => {
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id, currentUserId ?? null) });
        });
    }), [project.id, queryClient, currentUserId]);
    function setTasks(updater: Task[] | ((previous: Task[]) => Task[])) {
        queryClient.setQueryData<Task[]>(taskQueryKey(project.id, currentUserId ?? null), (current) => {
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
    const deepLinkTaskRef = useRef<string | null>(null);
    useEffect(() => {
        const taskId = new URLSearchParams(window.location.search).get("task");
        if (!taskId) {
            deepLinkTaskRef.current = null;
            return;
        }
        const task = tasks.find((item) => item.id === taskId);
        if (!task || deepLinkTaskRef.current === taskId) return;
        deepLinkTaskRef.current = taskId;
        setSelectedTask(task);
        setSelectedProject(null);
        setActiveModal("task");
    }, [tasks]);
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
    const [columnDragSnapshot, setColumnDragSnapshot] = useState<ColumnDragSnapshot | null>(null);
    const boardScrollRef = useRef<HTMLDivElement>(null);
    const boardPanPointerRef = useRef<BoardPanPointer | null>(null);
    const [isBoardPanning, setIsBoardPanning] = useState(false);
    const [hasHorizontalBoardOverflow, setHasHorizontalBoardOverflow] = useState(false);
    const previousUserSelectRef = useRef("");
    const [pendingDelete, setPendingDelete] = useState<"task" | "project" | null>(null);
    const [columnToCompleteAll, setColumnToCompleteAll] = useState<string | null>(null);
    const [isCompletingAll, setIsCompletingAll] = useState(false);
    const [columnToArchiveTasks, setColumnToArchiveTasks] = useState<string | null>(null);
    const [isArchivingTasks, setIsArchivingTasks] = useState(false);
    const [isReorderingColumns, setIsReorderingColumns] = useState(false);
    const [columnEditor, setColumnEditor] = useState<{
        id: string | null;
        name: string;
        iconOptionId: string | null;
        colorOptionId: string;
        focus: ColumnEditFocus;
    } | null>(null);
    const [isColumnIconPickerOpen, setIsColumnIconPickerOpen] = useState(false);
    const columnIconPickerTriggerRef = useRef<HTMLButtonElement>(null);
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
    const [columnDeleteStrategy, setColumnDeleteStrategy] = useState<"move" | "archive">("move");
    const [columnDeleteTargetId, setColumnDeleteTargetId] = useState("");
    const [taskToRestore, setTaskToRestore] = useState<Task | null>(null);
    const [restoreTargetColumnId, setRestoreTargetColumnId] = useState("");
    const [isRestoringTask, setIsRestoringTask] = useState(false);
    const freeColumnLimitReached =
        !isPremium &&
        currentProject.columns.filter((column) => column.isCustom).length >= 1;
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 240, tolerance: 12 } }),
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
    useEffect(() => {
        const board = boardScrollRef.current;
        if (!board || taskView !== "board") {
            setHasHorizontalBoardOverflow(false);
            return;
        }

        const updateOverflow = () => {
            const hasOverflow = board.scrollWidth > board.clientWidth;
            setHasHorizontalBoardOverflow((current) =>
                current === hasOverflow ? current : hasOverflow,
            );
        };
        const resizeObserver = new ResizeObserver(updateOverflow);
        resizeObserver.observe(board);
        Array.from(board.children).forEach((child) => resizeObserver.observe(child));
        const mutationObserver = new MutationObserver(() => {
            updateOverflow();
            Array.from(board.children).forEach((child) => resizeObserver.observe(child));
        });
        mutationObserver.observe(board, { childList: true, subtree: true, attributes: true });
        updateOverflow();

        return () => {
            resizeObserver.disconnect();
            mutationObserver.disconnect();
        };
    }, [taskView, visibleColumns.length]);

    useEffect(() => () => {
        document.documentElement.style.userSelect = previousUserSelectRef.current;
    }, []);
    const tasksByStatus = useMemo(() => {
        const grouped: Record<string, Task[]> = Object.fromEntries(
            columns.map((column) => [column.id, []]),
        );

        for (const task of activeTasks) {
            (grouped[task.status] ??= []).push(task);
        }

        for (const columnTasks of Object.values(grouped)) {
            columnTasks.sort((a, b) => a.position - b.position || a.createdAt.getTime() - b.createdAt.getTime());
        }

        return grouped;
    }, [activeTasks, columns]);
    const filteredTasksByStatus = useMemo(() => {
        const filtered: Record<string, Task[]> = {};
        for (const column of columns) {
            const filteredColumnTasks = filterAndSortColumnTasks(
                tasksByStatus[column.id] ?? [],
                columnTaskFilters[column.id] ?? DEFAULT_COLUMN_TASK_FILTERS,
                selectedLabelIds,
            );
            filtered[column.id] = assignedToMeOnly && currentUserId
                ? filteredColumnTasks.filter((task) => task.assignees.some((assignee) => assignee.id === currentUserId))
                : filteredColumnTasks;
        }
        return filtered;
    }, [assignedToMeOnly, columnTaskFilters, columns, currentUserId, selectedLabelIds, tasksByStatus]);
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
    const searchQuery = archivedSearch.trim().toLocaleLowerCase("pt-BR");
    const searchedArchivedTasks = filteredArchivedTasks
        .filter((task) => task.title.toLocaleLowerCase("pt-BR").includes(searchQuery))
        .sort((first, second) => {
            if (archivedSort === "name-asc") return first.title.localeCompare(second.title, "pt-BR", { sensitivity: "base" });
            if (archivedSort === "name-desc") return second.title.localeCompare(first.title, "pt-BR", { sensitivity: "base" });
            if (archivedSort === "due") return (first.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER) - (second.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER);
            return (second.archivedAt?.getTime() ?? 0) - (first.archivedAt?.getTime() ?? 0);
        });
    const searchedArchivedColumns = archivedColumns
        .filter((column) => column.name.toLocaleLowerCase("pt-BR").includes(searchQuery))
        .sort((first, second) => (archivedSort === "name-desc" ? -1 : 1) * first.name.localeCompare(second.name, "pt-BR", { sensitivity: "base" }));
    const activeArchivedSort = archivedTab === "tasks"
        ? archivedSort
        : archivedSort === "name-desc" ? "name-desc" : "name-asc";
    const completingColumn = columns.find((column) => column.id === columnToCompleteAll);
    const completingTaskCount = columnToCompleteAll
        ? tasksByStatus[columnToCompleteAll]?.filter((task) => !task.completedAt).length ?? 0
        : 0;
    const archivingColumn = columns.find((column) => column.id === columnToArchiveTasks);
    const archivingTaskCount = columnToArchiveTasks
        ? tasksByStatus[columnToArchiveTasks]?.length ?? 0
        : 0;
    const deletingColumnTaskCount = columnToDelete
        ? tasksByStatus[columnToDelete.id]?.length ?? 0
        : 0;
    const deleteColumnDestinations = columnToDelete
        ? visibleColumns.filter((column) => column.id !== columnToDelete.id)
        : [];
    const cannotDeleteLastActiveColumn = Boolean(
        columnToDelete && !columnToDelete.archivedAt && visibleColumns.length <= 1,
    );

    async function changeTaskStatus(task: Task, completed: boolean) {
        const previousTasks = tasks;
        taskMutationInFlight.current = true;
        const optimisticCompletedAt = completed ? new Date() : null;
        setTasks((items) =>
            items.map((item) => item.id === task.id ? { ...item, completedAt: optimisticCompletedAt } : item),
        );
        setSelectedTask((current) => current?.id === task.id ? { ...current, completedAt: optimisticCompletedAt } : current);

        try {
            const updatedTask = await updateTask(project.id, task.id, { completedAt: optimisticCompletedAt });
            setTasks((items) => items.map((item) => item.id === updatedTask.id ? { ...updatedTask, position: item.position } : item));
            setSelectedTask((current) => current?.id === updatedTask.id ? { ...updatedTask, position: current.position } : current);
            if (!completed) toast.success("Tarefa reaberta.");
        } catch {
            setTasks(previousTasks);
            setSelectedTask((current) => current?.id === task.id
                ? previousTasks.find((item) => item.id === task.id) ?? current
                : current);
            toast.error("Não foi possível atualizar o status da tarefa.");
        } finally {
            taskMutationInFlight.current = false;
            flushPendingRealtimeSync();
        }
    }
    function startQuickCreate(columnId: string) {
        setQuickCreateColumnId(columnId);
        setQuickCreateTitle("");
    }

    async function submitQuickCreate() {
        const title = quickCreateTitle.trim();
        const status = quickCreateColumnId;
        if (!title || title.length > 500 || !status || isQuickCreating) return;
        setIsQuickCreating(true);
        try {
            const created = await createTask(project.id, { title, status, priority: "low", projectId: project.id, dueDate: null });
            setTasks((items) => [...items, created]);
            setQuickCreateTitle("");
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id, currentUserId ?? null) });
        } catch {
            toast.error("Não foi possível criar a tarefa. O título continua no campo.");
        } finally {
            setIsQuickCreating(false);
        }
    }

    async function changeTaskArchivedState(task: Task, archived: boolean, targetColumnId?: string) {
        const previousTasks = tasks;
        const archivedAt = archived ? new Date() : null;
        setTasks((items) =>
            items.map((item) =>
                item.id === task.id
                    ? { ...item, ...(targetColumnId ? { status: targetColumnId } : {}), archivedAt, updatedAt: new Date() }
                    : item,
            ),
        );

        try {
            const updatedTask = await setTaskArchived(
                project.id,
                task.id,
                archived,
                targetColumnId,
            );
            setTasks((items) =>
                items.map((item) =>
                    item.id === updatedTask.id ? updatedTask : item,
                ),
            );
            toast.success(
                archived ? "Tarefa arquivada." : "Tarefa restaurada.",
            );
            return true;
        } catch (error) {
            setTasks(previousTasks);
            void queryClient.invalidateQueries({
                queryKey: taskQueryKey(project.id, currentUserId ?? null),
            });
            toast.error(
                error instanceof Error
                    ? error.message
                    : archived
                      ? "Não foi possível arquivar a tarefa."
                      : "Não foi possível restaurar a tarefa.",
            );
            return false;
        }
    }

    function requestRestoreArchivedTask(task: Task) {
        if (visibleColumns.some((column) => column.id === task.status)) {
            void changeTaskArchivedState(task, false);
            return;
        }
        const target = visibleColumns[0];
        if (!target) {
            toast.error("Restaure ou crie uma coluna ativa antes de restaurar esta tarefa.");
            return;
        }
        setTaskToRestore(task);
        setRestoreTargetColumnId(target.id);
    }

    async function confirmRestoreArchivedTask() {
        if (!taskToRestore || !restoreTargetColumnId || isRestoringTask) return;
        setIsRestoringTask(true);
        try {
            const restored = await changeTaskArchivedState(
                taskToRestore,
                false,
                restoreTargetColumnId,
            );
            if (restored) setTaskToRestore(null);
        } finally {
            setIsRestoringTask(false);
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
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id, currentUserId ?? null) });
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
                void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id, currentUserId ?? null) });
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
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id, currentUserId ?? null) });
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

    async function confirmArchiveColumnTasks() {
        const columnId = columnToArchiveTasks;
        if (!columnId || isArchivingTasks) return;
        setIsArchivingTasks(true);
        try {
            const result = await archiveTasksInColumn(project.id, columnId);
            const archivedAt = new Date();
            const archivedIds = new Set(result.taskIds);
            setTasks((items) => items.map((task) => archivedIds.has(task.id)
                ? { ...task, archivedAt, updatedAt: archivedAt }
                : task));
            setColumnToArchiveTasks(null);
            if (result.count === 0) {
                toast("Não há tarefas ativas nesta coluna.");
            } else {
                toast.success(`${result.count} ${result.count === 1 ? "tarefa arquivada" : "tarefas arquivadas"}.`);
            }
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id, currentUserId ?? null) });
        } catch (error) {
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id, currentUserId ?? null) });
            toast.error(error instanceof Error ? error.message : "Não foi possível arquivar as tarefas.");
        } finally {
            setIsArchivingTasks(false);
        }
    }

    function selectTaskView(view: "board" | "archived") {
        setTaskView(view);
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
            iconOptionId: column.iconOptionId ?? null,
            colorOptionId: column.colorOptionId ?? selectableColorOptions[0]?.id ?? "",
            focus,
        });
        setIsColumnIconPickerOpen(focus === "icon");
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

        const colorOptionId =
            column.colorOptionId ?? selectableColorOptions[0]?.id ?? "";
        if (!colorOptionId) {
            toast.error("Selecione uma cor para a coluna.");
            return;
        }

        isSavingColumnNameRef.current = true;
        setIsSavingColumnName(true);
        try {
            const updatedColumn = await renameProjectColumn(
                project.id,
                column.id,
                { name, colorOptionId },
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
        if (!columnEditor.colorOptionId) {
            toast.error("Selecione uma cor para a coluna.");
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

    function requestDeleteColumn(column: ColumnView) {
        const destinations = visibleColumns.filter((item) => item.id !== column.id);
        setColumnDeleteStrategy(destinations.length ? "move" : "archive");
        setColumnDeleteTargetId(destinations[0]?.id ?? "");
        setColumnToDelete(column);
    }

    async function confirmDeleteColumn() {
        if (!columnToDelete || isDeletingColumn || cannotDeleteLastActiveColumn) return;
        setIsDeletingColumn(true);

        try {
            const result = await deleteProjectColumn(project.id, columnToDelete.id, {
                expectedTaskCount: deletingColumnTaskCount,
                ...(deletingColumnTaskCount > 0
                    ? {
                        strategy: columnDeleteStrategy,
                        ...(columnDeleteStrategy === "move" ? { targetColumnId: columnDeleteTargetId } : {}),
                    }
                    : {}),
            });
            setCurrentProject((current) => ({ ...current, columns: result.columns }));
            if (result.taskChanges.length) {
                const changes = new Map(result.taskChanges.map((change) => [change.id, change]));
                setTasks((current) => current.map((task) => {
                    const change = changes.get(task.id);
                    return change ? { ...task, ...change } : task;
                }));
            }
            setColumnToDelete(null);
            toast.success(
                deletingColumnTaskCount > 0 && columnDeleteStrategy === "move"
                    ? "Tarefas movidas e coluna excluída."
                    : deletingColumnTaskCount > 0
                      ? "Tarefas arquivadas e coluna excluída."
                      : "Coluna excluída.",
            );
        } catch (error) {
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id, currentUserId ?? null) });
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
            const columnElement = document.getElementById(`column-panel-${columnId}`);
            if (columnElement) {
                const width = columnElement.offsetWidth;
                const height = columnElement.offsetHeight;
                const clone = columnElement.cloneNode(true) as HTMLElement;
                clone.removeAttribute("id");
                clone.classList.remove("opacity-0");
                clone.style.transform = "none";
                clone.style.transition = "none";
                clone.style.opacity = "1";
                clone.style.width = `${width}px`;
                clone.style.height = `${height}px`;
                clone.style.maxWidth = "none";
                clone.style.maxHeight = "none";

                const sourceNodes = [columnElement, ...columnElement.querySelectorAll<HTMLElement>("*")];
                const clonedNodes = [clone, ...clone.querySelectorAll<HTMLElement>("*")];
                sourceNodes.forEach((source, index) => {
                    const cloned = clonedNodes[index];
                    if (!cloned) return;
                    if (source instanceof HTMLInputElement && cloned instanceof HTMLInputElement) {
                        cloned.value = source.value;
                        cloned.checked = source.checked;
                    }
                    if (source instanceof HTMLTextAreaElement && cloned instanceof HTMLTextAreaElement) {
                        cloned.value = source.value;
                    }
                    if (source instanceof HTMLElement && cloned instanceof HTMLElement) {
                        cloned.scrollTop = source.scrollTop;
                        cloned.scrollLeft = source.scrollLeft;
                        if (source !== columnElement) cloned.removeAttribute("id");
                    }
                });

                setColumnDragSnapshot({
                    html: clone.outerHTML,
                    width,
                    height,
                });
            } else {
                setColumnDragSnapshot(null);
            }
            setActiveColumnId(columnId);
            setActiveTaskId(null);
            return;
        }

        setColumnDragSnapshot(null);
        setActiveColumnId(null);
        setActiveTaskId(activeId);
    }

    function endBoardPan(pointerId?: number) {
        const pointer = boardPanPointerRef.current;
        if (!pointer || (pointerId !== undefined && pointer.pointerId !== pointerId)) return;
        boardPanPointerRef.current = null;
        if (pointer.isPanning) {
            document.documentElement.style.userSelect = previousUserSelectRef.current;
            setIsBoardPanning(false);
        }
    }

    function handleBoardPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
        const board = event.currentTarget;
        if (
            event.button !== 0 ||
            event.pointerType !== "mouse" ||
            board.scrollWidth <= board.clientWidth
        ) return;

        const rect = board.getBoundingClientRect();
        const x = event.clientX - rect.left - board.clientLeft;
        const y = event.clientY - rect.top - board.clientTop;
        if (x < 0 || y < 0 || x >= board.clientWidth || y >= board.clientHeight) return;

        const target = event.target;
        if (
            target instanceof Element &&
            target.closest(
                "section[role='region'], article, button, a, input, textarea, select, option, summary, [role='button'], [role='menu'], [role='menuitem'], [contenteditable='true'], [data-column-drag-handle]",
            )
        ) return;

        boardPanPointerRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            startScrollLeft: board.scrollLeft,
            isPanning: false,
        };
    }

    useEffect(() => {
        if (!isHeaderActionsOpen) return;
        const closeOutside = (event: PointerEvent) => {
            if (event.target instanceof Node && !headerActionsRef.current?.contains(event.target)) setIsHeaderActionsOpen(false);
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") setIsHeaderActionsOpen(false);
        };
        document.addEventListener("pointerdown", closeOutside);
        document.addEventListener("keydown", closeOnEscape);
        return () => {
            document.removeEventListener("pointerdown", closeOutside);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [isHeaderActionsOpen]);

    function handleBoardPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
        const pointer = boardPanPointerRef.current;
        if (!pointer || pointer.pointerId !== event.pointerId) return;

        const deltaX = event.clientX - pointer.startX;
        const deltaY = event.clientY - pointer.startY;
        if (!pointer.isPanning) {
            if (Math.abs(deltaX) < 5 && Math.abs(deltaY) < 5) return;
            if (Math.abs(deltaX) <= Math.abs(deltaY)) {
                endBoardPan(event.pointerId);
                return;
            }

            pointer.isPanning = true;
            previousUserSelectRef.current = document.documentElement.style.userSelect;
            document.documentElement.style.userSelect = "none";
            setIsBoardPanning(true);
            try {
                event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
                // The pointer may have been released before capture was requested.
            }
        }

        event.preventDefault();
        event.currentTarget.scrollLeft = pointer.startScrollLeft - deltaX;
    }

    function handleBoardPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
        endBoardPan(event.pointerId);
    }

    async function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        if (!getColumnIdFromDndId(String(active.id))) {
            dragClickGuardRef.current = { taskId: String(active.id), expiresAt: Date.now() + 800 };
        }
        setActiveTaskId(null);
        setActiveColumnId(null);
        setColumnDragSnapshot(null);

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
        const reorderRevision = ++taskOrderRevision.current;
        taskReordering.current = true;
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

            await Promise.all(changedTasks.map((task) => updateTask(project.id, task.id, {
                status: task.status,
                position: task.position,
            })));
            if (taskOrderRevision.current === reorderRevision) taskOrderRevision.current += 1;
            taskReordering.current = false;
            flushPendingRealtimeSync();
        } catch {
            if (taskOrderRevision.current === reorderRevision) taskOrderRevision.current += 1;
            taskReordering.current = false;
            flushPendingRealtimeSync();
            setTasks(previousTasks);
            void queryClient.invalidateQueries({
                queryKey: taskQueryKey(project.id, currentUserId ?? null),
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
                    void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id, currentUserId ?? null) });
                    toast.success("Tarefa excluída.");
                }
                catch {
                    setTasks((items) => [...items, target]);
                    void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id, currentUserId ?? null) });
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
                    queryKey: taskQueryKey(project.id, currentUserId ?? null),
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
                    queryKey: taskQueryKey(project.id, currentUserId ?? null),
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
            queryKey: taskQueryKey(project.id, currentUserId ?? null),
        });
    }

    function handleProjectLabelsChanged(updatedLabels: ProjectLabel[]) {
        queryClient.setQueryData(projectLabelsQueryKey(project.id, currentUserId ?? null), updatedLabels);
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
        <div className={`flex min-w-0 flex-col gap-2 md:w-full text-foreground ${taskView === "board" ? "min-h-0 flex-1" : ""}`}>
            <header className="flex shrink-0 flex-col gap-1 pb-0.5 md:w-full">
              <div className="flex min-h-11 min-w-0 items-center justify-between gap-2 md:w-full">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                    <Link
                        href="/projects"
                        aria-label="Voltar para projetos"
                        title="Voltar para projetos"
                        className="grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:size-6"
                    >
                        <ArrowLeft size={19} aria-hidden="true" />
                    </Link>
                    <h1 title={currentProject.name} className="min-w-0 flex-1 truncate text-base font-semibold leading-5 tracking-tight sm:text-lg">{currentProject.name}</h1>
                </div>
                <div ref={headerActionsRef} className="relative shrink-0 md:hidden">
                    <button type="button" aria-label="Mais ações do projeto" title="Mais ações do projeto" aria-expanded={isHeaderActionsOpen} onClick={() => setIsHeaderActionsOpen((open) => !open)} className="grid size-10 place-items-center rounded-md text-muted-foreground transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden">
                        <MoreHorizontal size={18} aria-hidden="true" />
                    </button>
                    <div onClickCapture={(event) => { if ((event.target as HTMLElement).closest("button")) setIsHeaderActionsOpen(false); }} className={`${isHeaderActionsOpen ? "flex" : "hidden"} absolute right-0 top-full z-[90] mt-1 max-h-[calc(100dvh-5rem-env(safe-area-inset-bottom))] w-[min(15rem,calc(100vw-2rem))] flex-col gap-0.5 overflow-y-auto rounded-xl border border-border bg-popover p-1.5 shadow-lg`}>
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
                    <button
                        type="button"
                        onClick={() => {
                            setIsHeaderActionsOpen(false);
                            setIsLabelsModalOpen(true);
                        }}
                        aria-label={`Etiquetas${selectedLabelIds.length ? `, ${selectedLabelIds.length} filtros ativos` : ""}`}
                        aria-haspopup="dialog"
                        aria-pressed={selectedLabelIds.length > 0}
                        title="Filtrar e gerenciar etiquetas"
                        className={`group relative isolate flex min-h-11 w-full shrink-0 items-center justify-start gap-3 overflow-visible rounded-md px-3 text-left transition hover:bg-secondary hover:text-foreground md:grid md:size-10 md:min-h-0 md:w-10 md:shrink-0 md:place-items-center md:justify-center md:gap-0 md:rounded-md md:border-0 md:bg-transparent md:px-0 md:hover:bg-secondary md:focus-visible:outline-none md:focus-visible:ring-2 md:focus-visible:ring-ring ${selectedLabelIds.length ? "text-primary md:bg-primary/10" : "text-muted-foreground"}`}
                    >
                        <Tag size={16} aria-hidden="true" />
                        <span className="text-sm md:hidden">Etiquetas</span><span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-visible:opacity-100 md:block">Etiquetas</span>
                        {selectedLabelIds.length > 0 && <span aria-hidden="true" className="absolute right-0 top-0 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold leading-none text-primary-foreground">{selectedLabelIds.length}</span>}
                    </button>
                    <button
                        type="button"
                        onClick={() => setAssignedToMeOnly((current) => !current)}
                        aria-label="Filtrar tarefas atribuídas a mim"
                        aria-pressed={assignedToMeOnly}
                        title={assignedToMeOnly ? "Mostrar todas as tarefas" : "Atribuídas a mim"}
                        className={`group relative flex min-h-11 w-full shrink-0 items-center justify-start gap-3 rounded-md px-3 text-left transition hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 md:grid md:size-10 md:min-h-0 md:w-10 md:shrink-0 md:place-items-center md:justify-center md:gap-0 md:rounded-md md:border-0 md:bg-transparent md:px-0 md:hover:bg-secondary md:focus-visible:outline-none md:focus-visible:ring-2 md:focus-visible:ring-ring ${assignedToMeOnly ? "text-primary md:bg-primary/10" : "text-muted-foreground"}`}
                    >
                        <UserRoundCheck size={16} aria-hidden="true" />
                        <span className="text-sm md:hidden">Atribuídas a mim</span><span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-visible:opacity-100 md:block">Atribuídas a mim</span>
                    </button>
                    {isOwner && (
                        <button
                            type="button"
                            onClick={() => setIsMembersModalOpen(true)}
                            aria-label="Gerenciar membros do projeto"
                            title="Membros do projeto"
                            className="group relative flex min-h-11 w-full shrink-0 items-center justify-start gap-3 rounded-md px-3 text-left text-muted-foreground transition hover:bg-secondary hover:text-foreground md:grid md:size-10 md:min-h-0 md:w-10 md:shrink-0 md:place-items-center md:justify-center md:gap-0 md:rounded-md md:border-0 md:bg-transparent md:px-0 md:hover:bg-secondary md:focus-visible:outline-none md:focus-visible:ring-2 md:focus-visible:ring-ring"
                        >
                            <Users size={16} aria-hidden="true" />
                            <span className="text-sm md:hidden">Membros do projeto</span><span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-visible:opacity-100 md:block">Membros do projeto</span>
                        </button>
                    )}
                    {isOwner && (
                        <button
                            type="button"
                            onClick={() => openEditProjectModal(currentProject)}
                            aria-label="Editar projeto"
                            title="Editar projeto"
                            className="group relative flex min-h-11 w-full shrink-0 items-center justify-start gap-3 rounded-md px-3 text-left text-muted-foreground transition hover:bg-secondary hover:text-foreground md:grid md:size-10 md:min-h-0 md:w-10 md:shrink-0 md:place-items-center md:justify-center md:gap-0 md:rounded-md md:border-0 md:bg-transparent md:px-0 md:hover:bg-secondary md:focus-visible:outline-none md:focus-visible:ring-2 md:focus-visible:ring-ring"
                        >
                            <Settings size={16} aria-hidden="true" />
                            <span className="text-sm md:hidden">Editar projeto</span><span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-visible:opacity-100 md:block">Editar projeto</span>
                        </button>
                    )}
                    </div>
                </div>
                <div className="hidden shrink-0 items-center gap-1 md:ml-auto md:flex">
                    {taskQuery.isFetching && !taskQuery.isPending && <span role="status" aria-label="Atualizando tarefas" title="Atualizando tarefas" className="grid size-5 place-items-center text-muted-foreground"><LoaderCircle size={16} className="animate-spin" aria-hidden="true" /></span>}
                    <ProjectActionTooltip label="Etiquetas">
                        <button type="button" onClick={() => setIsLabelsModalOpen(true)} aria-label={`Etiquetas${selectedLabelIds.length ? `, ${selectedLabelIds.length} filtros ativos` : ""}`} aria-haspopup="dialog" aria-pressed={selectedLabelIds.length > 0} className={`relative grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedLabelIds.length ? "bg-primary/10 text-primary" : ""}`}>
                            <Tag size={16} aria-hidden="true" />
                            {selectedLabelIds.length > 0 && <span aria-hidden="true" className="absolute right-0 top-0 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold leading-none text-primary-foreground">{selectedLabelIds.length}</span>}
                        </button>
                    </ProjectActionTooltip>
                    <ProjectActionTooltip label={assignedToMeOnly ? "Mostrar todas as tarefas" : "Atribuídas a mim"}>
                        <button type="button" onClick={() => setAssignedToMeOnly((current) => !current)} aria-label="Filtrar tarefas atribuídas a mim" aria-pressed={assignedToMeOnly} className={`grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${assignedToMeOnly ? "bg-primary/10 text-primary" : ""}`}>
                            <UserRoundCheck size={16} aria-hidden="true" />
                        </button>
                    </ProjectActionTooltip>
                    {isOwner && <ProjectActionTooltip label="Membros do projeto">
                        <button type="button" onClick={() => setIsMembersModalOpen(true)} aria-label="Gerenciar membros do projeto" className="grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Users size={16} aria-hidden="true" /></button>
                    </ProjectActionTooltip>}
                    {isOwner && <ProjectActionTooltip label="Editar projeto">
                        <button type="button" onClick={() => openEditProjectModal(currentProject)} aria-label="Editar projeto" className="grid size-10 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><Settings size={16} aria-hidden="true" /></button>
                    </ProjectActionTooltip>}
                </div>
              </div>
              <UnderlineTabs label="Visualização do projeto" items={[
                { id: "board", label: "Quadro", count: visibleColumns.length, selected: taskView === "board", onSelect: () => selectTaskView("board"), panelId: "project-board-panel" },
                { id: "archived", label: "Arquivados", count: archivedTaskCount + archivedColumns.length, selected: taskView === "archived", onSelect: () => selectTaskView("archived"), panelId: "project-archive-panel" },
              ]} />
            </header>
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
                            setColumnDragSnapshot(null);
                        }}
                    >
                        <SortableContext
                            items={(taskView === "board" ? visibleColumns : []).map(
                                (column) => `${COLUMN_DND_ID_PREFIX}${column.id}`,
                            )}
                            strategy={horizontalListSortingStrategy}
                        >
                        <div
                            ref={boardScrollRef}
                            role="tabpanel"
                            id={taskView === "board" ? "project-board-panel" : "project-archive-panel"}
                            aria-labelledby={taskView === "board" ? "tab-board" : "tab-archived"}
                            tabIndex={0}
                            onPointerDown={handleBoardPointerDown}
                            onPointerMove={handleBoardPointerMove}
                            onPointerUp={handleBoardPointerUp}
                            onPointerCancel={handleBoardPointerUp}
                            onLostPointerCapture={handleBoardPointerUp}
                            onClickCapture={(event) => {
                                const guard = dragClickGuardRef.current;
                                const card = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-task-id]") : null;
                                if (!guard || Date.now() > guard.expiresAt) {
                                    dragClickGuardRef.current = null;
                                    return;
                                }
                                if (card?.dataset.taskId === guard.taskId) {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    dragClickGuardRef.current = null;
                                }
                            }}
                            className={`${taskView === "board"
                                ? "flex min-h-0 min-w-0 flex-1 items-start gap-3 overflow-x-auto overflow-y-hidden overscroll-x-contain pt-3 pb-4 md:gap-3"
                            : "flex min-w-0 w-full flex-col overflow-visible pb-3"} ${taskView === "board" && hasHorizontalBoardOverflow ? "cursor-grab" : ""} ${isBoardPanning ? "cursor-grabbing select-none" : ""}`}
                        >
                            {(taskView === "board" ? visibleColumns : []).map((column) => {
                                const columnTasks = filteredTasksByStatus[column.id] ?? [];
                                const columnFilters = columnTaskFilters[column.id]
                                    ?? DEFAULT_COLUMN_TASK_FILTERS;
                                const columnFilterCount = getColumnTaskFilterCount(columnFilters);
                                const isColumnFiltered = assignedToMeOnly || selectedLabelIds.length > 0
                                    || columnFilterCount > 0;
                                const disableTaskDrag = isColumnFiltered
                                    || columnFilters.sort !== "custom";
                                const isColumnSortable =
                                    isOwner &&
                                    taskView === "board" &&
                                    !assignedToMeOnly &&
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
                                className={`relative z-30 mb-2.5 flex items-center justify-between gap-2 border-b border-border/75 px-1 pb-2.5 pt-1 ${isColumnSortable ? "cursor-grab active:cursor-grabbing" : ""}`}
                            >
                                {isEditingColumnName ? (
                                    <div className="flex min-w-0 flex-1 items-center gap-2">
                                        <ProjectColumnIcon iconId={column.iconOptionId} size={17} style={{ color: column.color }} aria-hidden="true" />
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
                                        <ProjectColumnIcon iconId={column.iconOptionId} size={17} style={{ color: column.color }} aria-hidden="true" />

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
                                        canDelete={isOwner && column.isCustom && (Boolean(column.archivedAt) || visibleColumns.length > 1)}
                                        canArchive={column.isCustom}
                                        canArchiveTasks
                                        canCompleteAll={taskView === "board" && columnTasks.some((task) => !task.completedAt)}
                                        isCompletingAll={isCompletingAll || taskQuery.isPending}
                                        isArchivingTasks={isArchivingTasks || taskQuery.isPending}
                                        onCompleteAll={() => setColumnToCompleteAll(column.id)}
                                        onArchiveTasks={() => setColumnToArchiveTasks(column.id)}
                                        onArchive={() => void changeColumnArchivedState(column, true)}
                                        onEdit={(focus) =>
                                            focus === "name"
                                                ? startColumnNameEditing(column)
                                                : editColumn(column, focus)
                                        }
                                        onDelete={() => requestDeleteColumn(column)}
                                    />
                                </div>
                            </div>

                            {/* Task cards */}
                            <SortableContext
                                items={columnTasks.map((task) => task.id)}
                                strategy={verticalListSortingStrategy}
                            >
                                <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain pr-1">
                                    {columnTasks.length > 0 ? (
                                        columnTasks.map((task) => (
                                            <TaskCard
                                                key={task.id}
                                                task={task}
                                                initialNow={initialNow}
                                                onEdit={openEditModal}
                                                onComplete={(item) => void changeTaskStatus(item, true)}
                                                onReopen={(item) => void changeTaskStatus(item, false)}
                                                onArchive={(item) => void changeTaskArchivedState(item, true)}
                                                disableDrag={disableTaskDrag}
                                            />
                                        ))
                                    ) : (
                                        <div className="flex min-h-24 flex-col items-start justify-center rounded-md border border-dashed border-border/80 bg-background/40 px-3 py-4 text-left">
                                            <p className="text-xs leading-5 text-muted-foreground">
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
                            {taskView === "board" && (
                                <div className="mt-2 shrink-0 border-t border-dashed border-border/80 pt-2">
                                    {quickCreateColumnId === column.id ? (
                                        <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void submitQuickCreate(); }}>
                                            <input autoFocus aria-label="Título da nova tarefa" maxLength={500} value={quickCreateTitle} onChange={(event) => setQuickCreateTitle(event.target.value)} placeholder="Digite o título da tarefa" className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary" onKeyDown={(event) => { if (event.key === "Escape") { setQuickCreateColumnId(null); setQuickCreateTitle(""); } }} />
                                            <div className="flex justify-end gap-2">
                                                <button type="button" onClick={() => { setQuickCreateColumnId(null); setQuickCreateTitle(""); }} className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-secondary">Cancelar</button>
                                                <Button type="submit" size="sm" loading={isQuickCreating} disabled={!quickCreateTitle.trim() || isQuickCreating}>Adicionar</Button>
                                            </div>
                                        </form>
                                    ) : (
                                        <button type="button" onClick={() => startQuickCreate(column.id)} className="button-ghost flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors">
                                            <Plus size={15} aria-hidden="true" /> Adicionar tarefa
                                        </button>
                                    )}
                                </div>
                            )}
                                </>
                            )}
                        </TaskColumn>;
                            })}
                            {taskView === "archived" && (
                                <section aria-label="Itens arquivados do projeto" className="w-full min-w-0 pb-4">
                                    <header className="border-b border-border pb-4 pt-1">
                                        <h2 className="text-lg font-semibold tracking-tight">Arquivados</h2>
                                        <p className="mt-1 text-sm text-muted-foreground">Restaure tarefas e colunas para continuar o trabalho.</p>
                                    </header>
                                    <UnderlineTabs label="Tipo de item arquivado" items={[
                                        { id: "tasks", label: "Tarefas", count: archivedTaskCount, selected: archivedTab === "tasks", onSelect: () => setArchivedTab("tasks"), panelId: "project-archive-items-panel" },
                                        { id: "columns", label: "Colunas", count: archivedColumns.length, selected: archivedTab === "columns", onSelect: () => setArchivedTab("columns"), panelId: "project-archive-items-panel" },
                                    ]} />
                                    <div className="flex flex-wrap items-center gap-3 border-b border-border py-3">
                                        <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-input bg-background px-3 text-muted-foreground focus-within:border-primary sm:max-w-md">
                                            <Search size={15} aria-hidden="true" />
                                            <input type="search" aria-label={archivedTab === "tasks" ? "Buscar tarefa arquivada" : "Buscar coluna arquivada"} placeholder={archivedTab === "tasks" ? "Buscar tarefa" : "Buscar coluna"} value={archivedSearch} onChange={(event) => setArchivedSearch(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground" />
                                        </label>
                                        <Select
                                            aria-label="Ordenar itens arquivados"
                                            size="sm"
                                            value={activeArchivedSort}
                                            onValueChange={(value) => setArchivedSort(value as typeof archivedSort)}
                                            options={archivedTab === "tasks" ? [
                                                { value: "newest", label: "Arquivados recentemente" },
                                                { value: "due", label: "Prazo mais próximo" },
                                                { value: "name-asc", label: "Nome: A–Z" },
                                                { value: "name-desc", label: "Nome: Z–A" },
                                            ] : [
                                                { value: "name-asc", label: "Nome: A–Z" },
                                                { value: "name-desc", label: "Nome: Z–A" },
                                            ]}
                                        />
                                        <span role="status" className="text-xs text-muted-foreground">
                                            {archivedTab === "tasks" ? searchedArchivedTasks.length : searchedArchivedColumns.length} {archivedTab === "tasks" ? "tarefas" : "colunas"}
                                        </span>
                                    </div>
                                    <div role="tabpanel" id="project-archive-items-panel" aria-labelledby={`tab-${archivedTab}`} tabIndex={0}>
                                    {archivedTab === "tasks" ? (
                                        searchedArchivedTasks.length > 0 ? (
                                            <div role="list" aria-label="Tarefas arquivadas" className="divide-y divide-border">
                                                {searchedArchivedTasks.map((task) => (
                                                    <article role="listitem" key={task.id} className="grid min-w-0 gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center sm:gap-5">
                                                        <div className="min-w-0">
                                                            <button type="button" onClick={() => openEditModal(task)} className="block max-w-full break-words text-left text-sm font-medium text-foreground hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{task.title}</button>
                                                            {task.labels.length > 0 && <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{task.labels.map((label) => <ProjectLabelBadge key={label.id} label={label} colorOnly />)}</div>}
                                                        </div>
                                                        <time dateTime={task.dueDate?.toISOString()} className="text-xs text-muted-foreground">
                                                            {task.dueDate ? new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${task.dueDate.toISOString().slice(0, 10)}T00:00:00Z`)) : "Sem prazo"}
                                                        </time>
                                                        <Button type="button" variant="ghost" size="sm" onClick={() => requestRestoreArchivedTask(task)} className="justify-self-start sm:justify-self-end"><ArchiveRestore size={14} aria-hidden="true" />Restaurar</Button>
                                                    </article>
                                                ))}
                                            </div>
                                        ) : (
                                            <p className="py-10 text-center text-sm text-muted-foreground">
                                                {archivedTasks.length === 0 ? "Nenhuma tarefa arquivada neste projeto." : "Nenhuma tarefa corresponde à busca e aos filtros atuais."}
                                            </p>
                                        )
                                    ) : searchedArchivedColumns.length > 0 ? (
                                        <div role="list" aria-label="Colunas arquivadas" className="divide-y divide-border">
                                            {searchedArchivedColumns.map((column) => {
                                                const count = archivedTasks.filter((task) => task.status === column.id).length;
                                                return <article role="listitem" key={column.id} className="flex min-w-0 items-center justify-between gap-3 py-3">
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        <ProjectColumnIcon iconId={column.iconOptionId} size={17} style={{ color: column.color }} aria-hidden="true" />
                                                        <span className="break-words text-sm font-medium">{column.name}</span>
                                                        <span className="shrink-0 rounded bg-secondary px-1.5 py-0.5 text-xs text-muted-foreground">{count}</span>
                                                    </div>
                                                    {isOwner && <Button type="button" variant="ghost" size="sm" onClick={() => void changeColumnArchivedState(column, false)} aria-label={`Restaurar coluna ${column.name}`}><ArchiveRestore size={14} aria-hidden="true" />Restaurar</Button>}
                                                </article>;
                                            })}
                                        </div>
                                    ) : (
                                        <p className="py-10 text-center text-sm text-muted-foreground">
                                            {archivedColumns.length === 0 ? "Nenhuma coluna arquivada neste projeto." : "Nenhuma coluna corresponde à busca."}
                                        </p>
                                    )}
                                    </div>
                                </section>
                            )}                            {isOwner && taskView === "board" && (
                        <button
                            type="button"
                            onClick={() => { setColumnEditor({
                                id: null,
                                name: "",
                                iconOptionId: "icon-list",
                                colorOptionId: selectableColorOptions[0]?.id ?? "",
                                focus: "name",
                            }); setIsColumnIconPickerOpen(false);}}
                            disabled={freeColumnLimitReached}
                            title={freeColumnLimitReached ? "O plano Free permite uma coluna personalizada por projeto" : undefined}
                            className="flex h-fit max-h-full w-[min(88vw,17.5rem)] shrink-0 items-center gap-2 self-start rounded-lg border border-border bg-secondary/70 px-3 py-3 text-sm font-medium text-foreground transition hover:border-primary/50 hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50 md:w-[17.5rem]"
                        >
                            <span className="grid size-5 place-items-center">
                                <Plus size={18} />
                            </span>
                            <span className="font-medium">Nova coluna</span>
                            <span className="hidden max-w-48 text-xs">
                                {freeColumnLimitReached
                                    ? "Limite do plano Free atingido"
                                    : "Adicione uma etapa ao seu fluxo"}
                            </span>
                        </button>
                            )}
                        </div>
                        </SortableContext>
                        <DragOverlay dropAnimation={null}>
                            {activeColumn && columnDragSnapshot ? (
                                <ColumnDragPreview {...columnDragSnapshot} />
                            ) : activeTask ? (
                                <TaskCard
                                    task={activeTask}
                                    initialNow={initialNow}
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
                open={isLabelsModalOpen}
                projectId={project.id}
                labels={projectLabels}
                selectedLabelIds={selectedLabelIds}
                canManage={isOwner}
                isLoading={projectLabelsQuery.isPending}
                isError={projectLabelsQuery.isError}
                onClose={() => setIsLabelsModalOpen(false)}
                onLabelsChanged={handleProjectLabelsChanged}
                onSelectedLabelIdsChange={setSelectedLabelIds}
                onRetryLabels={() => void projectLabelsQuery.refetch()}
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
                            <p className="text-sm text-muted-foreground">Carregando cores…</p>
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
                                    <button
                                        ref={columnIconPickerTriggerRef}
                                        type="button"
                                        aria-haspopup="dialog"
                                        aria-label={columnEditor.iconOptionId ? "Alterar ícone da coluna" : "Escolher ícone para a coluna"}
                                        onClick={() => setIsColumnIconPickerOpen(true)}
                                        className="flex h-11 w-full items-center gap-3 rounded-lg border border-border bg-background px-3 text-sm transition hover:border-primary/50 hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                    >
                                        {columnEditor.iconOptionId ? (
                                            <ProjectColumnIcon iconId={columnEditor.iconOptionId} size={18} className="shrink-0 text-primary" aria-hidden="true" />
                                        ) : (
                                            <span className="grid size-[18px] shrink-0 place-items-center rounded border border-dashed border-muted-foreground/50" aria-hidden="true" />
                                        )}
                                        <span className="min-w-0 flex-1 truncate text-left">
                                            {columnEditor.iconOptionId ? "Alterar ícone" : "Sem ícone — escolher"}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            {columnEditor.iconOptionId ? columnEditor.iconOptionId.replace(/^icon-/, "") : "Opcional"}
                                        </span>
                                    </button>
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
                                {selectableColorOptions.length === 0 && (
                                    <p className="text-xs text-warning">Um administrador precisa disponibilizar ao menos uma cor.</p>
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
                                disabled={isSavingColumn || columnOptionsQuery.isPending || columnOptionsQuery.isError || selectableColorOptions.length === 0 || !columnEditor.colorOptionId}
                                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                            >
                                {isSavingColumn ? "Salvando..." : "Salvar"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
            {columnEditor && isColumnIconPickerOpen && (
                <ColumnIconPickerModal
                    selectedIconId={columnEditor.iconOptionId}
                    onClose={() => {
                        setIsColumnIconPickerOpen(false);
                        requestAnimationFrame(() => columnIconPickerTriggerRef.current?.focus());
                    }}
                    onApply={(iconOptionId) => {
                        setColumnEditor((current) => current ? { ...current, iconOptionId } : current);
                        setIsColumnIconPickerOpen(false);
                        requestAnimationFrame(() => columnIconPickerTriggerRef.current?.focus());
                    }}
                />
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
                        className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl"
                    >
                        <header className="flex items-start gap-3">
                            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-danger/10 text-danger">
                                <Trash2 size={17} aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                                <h2 id="delete-column-title" className="text-lg font-semibold">
                                    Excluir coluna
                                </h2>
                                <p id="delete-column-description" className="mt-1 truncate text-sm text-muted-foreground">
                                    {columnToDelete.name}
                                </p>
                            </div>
                        </header>

                        {deletingColumnTaskCount > 0 && (
                            <div className="mt-5 space-y-4">
                                <p className="text-sm leading-5 text-muted-foreground">
                                    {deletingColumnTaskCount} {deletingColumnTaskCount === 1 ? "tarefa ativa será afetada." : "tarefas ativas serão afetadas."}
                                </p>
                                <div role="radiogroup" aria-label="Como tratar as tarefas" className="space-y-2">
                                    <button
                                        type="button"
                                        role="radio"
                                        aria-checked={columnDeleteStrategy === "move"}
                                        disabled={!deleteColumnDestinations.length || isDeletingColumn}
                                        onClick={() => setColumnDeleteStrategy("move")}
                                        className={columnDeleteStrategy === "move" ? "flex w-full items-start gap-3 rounded-lg border border-primary bg-primary/5 p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50" : "flex w-full items-start gap-3 rounded-lg border border-border p-3 text-left transition hover:bg-secondary/60 disabled:cursor-not-allowed disabled:opacity-50"}
                                    >
                                        <ArrowRight size={17} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
                                        <span>
                                            <span className="block text-sm font-medium">Mover tarefas</span>
                                            <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">Mantenha as tarefas ativas em outra coluna do projeto.</span>
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        role="radio"
                                        aria-checked={columnDeleteStrategy === "archive"}
                                        disabled={isDeletingColumn}
                                        onClick={() => setColumnDeleteStrategy("archive")}
                                        className={columnDeleteStrategy === "archive" ? "flex w-full items-start gap-3 rounded-lg border border-primary bg-primary/5 p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50" : "flex w-full items-start gap-3 rounded-lg border border-border p-3 text-left transition hover:bg-secondary/60 disabled:cursor-not-allowed disabled:opacity-50"}
                                    >
                                        <Archive size={17} className="mt-0.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                        <span>
                                            <span className="block text-sm font-medium">Arquivar tarefas</span>
                                            <span className="mt-0.5 block text-xs leading-5 text-muted-foreground">As tarefas ficam disponíveis na área de arquivados.</span>
                                        </span>
                                    </button>
                                </div>

                                {columnDeleteStrategy === "move" && (
                                    <label className="block space-y-1.5 text-sm font-medium">
                                        <span>Coluna de destino</span>
                                        <Select
                                            aria-label="Coluna de destino"
                                            value={columnDeleteTargetId}
                                            onValueChange={setColumnDeleteTargetId}
                                            disabled={isDeletingColumn || !deleteColumnDestinations.length}
                                            options={deleteColumnDestinations.map((destination) => ({ value: destination.id, label: destination.name }))}
                                            className="w-full"
                                        />
                                    </label>
                                )}
                            </div>
                        )}

                        {cannotDeleteLastActiveColumn && (
                            <p className="mt-4 rounded-md border border-danger/20 bg-danger/5 px-3 py-2 text-sm text-danger">
                                O projeto precisa manter ao menos uma coluna ativa.
                            </p>
                        )}
                        <p className="mt-4 text-xs text-muted-foreground">
                            Nenhuma tarefa será excluída permanentemente.
                        </p>

                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setColumnToDelete(null)}
                                disabled={isDeletingColumn}
                                autoFocus
                                className="rounded-md border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary disabled:opacity-50"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={() => void confirmDeleteColumn()}
                                disabled={isDeletingColumn || cannotDeleteLastActiveColumn || (deletingColumnTaskCount > 0 && (columnDeleteStrategy === "move" && (!columnDeleteTargetId || !deleteColumnDestinations.some((column) => column.id === columnDeleteTargetId))))}
                                className="inline-flex items-center gap-2 rounded-md bg-danger px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isDeletingColumn && <LoaderCircle size={15} className="animate-spin" />}
                                {isDeletingColumn
                                    ? "Processando..."
                                    : deletingColumnTaskCount > 0
                                      ? columnDeleteStrategy === "move" ? "Mover e excluir" : "Arquivar e excluir"
                                      : "Excluir coluna"}
                            </button>
                        </div>
                    </section>
                </div>
            )}            {taskToRestore && (
                <div className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-sm">
                    <section role="dialog" aria-modal="true" aria-labelledby="restore-task-title" className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
                        <h2 id="restore-task-title" className="text-lg font-semibold">Restaurar tarefa</h2>
                        <p className="mt-2 text-sm leading-5 text-muted-foreground">
                            A coluna original foi excluída. Escolha uma coluna ativa para restaurar “{taskToRestore.title}”.
                        </p>
                        <label className="mt-5 block space-y-1.5 text-sm font-medium">
                            <span>Coluna de destino</span>
                            <Select
                                aria-label="Coluna de destino"
                                value={restoreTargetColumnId}
                                onValueChange={setRestoreTargetColumnId}
                                disabled={isRestoringTask}
                                options={visibleColumns.map((column) => ({ value: column.id, label: column.name }))}
                                className="w-full"
                            />
                        </label>
                        <p className="mt-4 text-xs text-muted-foreground">Os dados, etiquetas, responsáveis, comentários e estado de conclusão serão preservados.</p>
                        <div className="mt-6 flex justify-end gap-2">
                            <button type="button" onClick={() => setTaskToRestore(null)} disabled={isRestoringTask} className="rounded-md border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary disabled:opacity-50">Cancelar</button>
                            <button type="button" onClick={() => void confirmRestoreArchivedTask()} disabled={isRestoringTask || !restoreTargetColumnId} className="rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50">
                                {isRestoringTask && <LoaderCircle size={15} className="mr-1 inline animate-spin" />}
                                Restaurar tarefa
                            </button>
                        </div>
                    </section>
                </div>
            )}            {pendingDelete && <div className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"><section role="alertdialog" aria-modal="true" className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl"><h2 className="text-lg font-semibold">Excluir {pendingDelete === "task" ? "tarefa" : "projeto"}?</h2><p className="mt-2 text-sm leading-6 text-muted-foreground">{pendingDelete === "task" ? `A tarefa “${selectedTask?.title}” será removida. Você terá 7 segundos para desfazer.` : `O projeto “${selectedProject?.name}” e suas tarefas serão ocultados agora e excluídos permanentemente em 10 segundos. Use o botão Restaurar na notificação para cancelar.`}</p><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setPendingDelete(null)} className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary">Cancelar</button><button type="button" onClick={confirmDelete} className="rounded-lg bg-danger px-4 py-2.5 text-sm font-semibold text-white hover:brightness-110">Excluir</button></div></section></div>}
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
            {columnToArchiveTasks && archivingColumn && (
                <div className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-sm">
                    <section role="alertdialog" aria-modal="true" aria-labelledby="archive-column-tasks-title" aria-describedby="archive-column-tasks-description" className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
                        <h2 id="archive-column-tasks-title" className="text-lg font-semibold">Arquivar todas as tarefas?</h2>
                        <p id="archive-column-tasks-description" className="mt-2 text-sm leading-6 text-muted-foreground">
                            {archivingTaskCount} {archivingTaskCount === 1 ? "tarefa ativa será arquivada" : "tarefas ativas serão arquivadas"} da coluna {archivingColumn.name}. A coluna e os dados das tarefas serão preservados.
                        </p>
                        <div className="mt-6 flex justify-end gap-2">
                            <button type="button" onClick={() => setColumnToArchiveTasks(null)} disabled={isArchivingTasks} className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary disabled:opacity-50">Cancelar</button>
                            <button type="button" onClick={() => void confirmArchiveColumnTasks()} disabled={isArchivingTasks || archivingTaskCount === 0} className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:cursor-wait disabled:opacity-50">
                                {isArchivingTasks && <LoaderCircle size={15} className="animate-spin" />}
                                {isArchivingTasks ? "Arquivando..." : "Arquivar tarefas"}
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
}
