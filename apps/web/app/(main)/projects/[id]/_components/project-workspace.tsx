"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Project } from "../../../../src/schemas/project";
import type { Task } from "../../../../src/schemas/tasks";
import {
    createTask,
    deleteTask,
    getTasks,
    taskQueryKey,
    updateTask,
    completeAllTasks,
    undoCompleteAllTasks,
} from "../../../../src/services/tasks";
import {
    CheckCheck,
    ChevronLeft,
    ChevronRight,
    Circle,
    CircleCheck,
    Clock3,
    FolderKanban,
    Filter,
    GripVertical,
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
    rectSortingStrategy,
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
    updateProject,
} from "../../../../src/services/projects-client";
import { showProjectDeletionToast } from "../../_components/project-deletion-toast";
import { PageHeader } from "../../../_components/page-header";
import ProjectLabelsModal from "./project-labels-modal";
import ProjectMembersModal from "./project-members-modal";
import ProjectLabelBadge from "./project-label-badge";
import type { ProjectLabel } from "../../../../src/schemas/project-labels";
import {
    getProjectLabels,
    projectLabelsQueryKey,
} from "../../../../src/services/project-labels";
import { getProjectColumnIcon } from "../../../../src/utils/project-column-options";
import { filterTasksByLabelIds } from "../../../../src/utils/filter-tasks-by-labels";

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
    completed: { icon: CircleCheck, color: "#22c55e" },
};

interface TaskColumnProps {
    column: ColumnView;
    children: (reorderControls: ReactNode) => ReactNode;
    isActiveOnMobile: boolean;
    showReorderControls: boolean;
    isSortable: boolean;
    canMoveLeft: boolean;
    canMoveRight: boolean;
    onMoveLeft: () => void;
    onMoveRight: () => void;
}

type ColumnEditFocus = "name" | "icon" | "color";

interface ColumnActionsMenuProps {
    columnId: string;
    columnName: string;
    canDelete: boolean;
    onEdit: (focus: ColumnEditFocus) => void;
    onDelete: () => void;
}

function ColumnActionsMenu({
    columnId,
    columnName,
    canDelete,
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
                event.target instanceof Node &&
                !menuRef.current?.contains(event.target)
            ) {
                setIsOpen(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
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
                    className="absolute right-0 top-full z-[80] mt-1 min-w-48 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl"
                >
                    <button
                        type="button"
                        onClick={() => selectAction(() => onEdit("name"))}
                        className="block w-full rounded-md px-3 py-2 text-left text-sm transition hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none"
                    >
                        Editar nome
                    </button>
                    <button
                        type="button"
                        onClick={() => selectAction(() => onEdit("icon"))}
                        className="block w-full rounded-md px-3 py-2 text-left text-sm transition hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none"
                    >
                        Alterar ícone
                    </button>
                    <button
                        type="button"
                        onClick={() => selectAction(() => onEdit("color"))}
                        className="block w-full rounded-md px-3 py-2 text-left text-sm transition hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none"
                    >
                        Alterar cor do ícone
                    </button>
                    {canDelete && (
                        <>
                            <div className="my-1 border-t border-border" />
                            <button
                                type="button"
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
    onToggleLabel: (labelId: string) => void;
    onClear: () => void;
    onRetry: () => void;
}

function ProjectLabelFilter({
    projectId,
    labels,
    selectedLabelIds,
    isLoading,
    isError,
    onToggleLabel,
    onClear,
    onRetry,
}: ProjectLabelFilterProps) {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const selectedIds = useMemo(
        () => new Set(selectedLabelIds),
        [selectedLabelIds],
    );
    const selectedLabels = labels.filter((label) => selectedIds.has(label.id));
    const menuId = `project-label-filter-${projectId}`;

    useEffect(() => {
        if (!isOpen) return;

        function handlePointerDown(event: PointerEvent) {
            if (
                event.target instanceof Node &&
                !containerRef.current?.contains(event.target)
            ) {
                setIsOpen(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape") {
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

    return (
        <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div ref={containerRef} className="relative">
                <button
                    ref={triggerRef}
                    type="button"
                    aria-label={`Filtrar por etiquetas${selectedLabelIds.length ? `, ${selectedLabelIds.length} selecionadas` : ""}`}
                    aria-expanded={isOpen}
                    aria-controls={menuId}
                    aria-pressed={selectedLabelIds.length > 0}
                    onClick={() => setIsOpen((open) => !open)}
                    className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                        selectedLabelIds.length
                            ? "border-primary/50 bg-primary/10 text-foreground"
                            : "border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground"
                    }`}
                >
                    <Filter size={15} aria-hidden="true" />
                    <span>Etiquetas</span>
                    {selectedLabelIds.length > 0 && (
                        <span className="grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-5 text-primary-foreground">
                            {selectedLabelIds.length}
                        </span>
                    )}
                </button>
                {isOpen && (
                    <div
                        id={menuId}
                        role="dialog"
                        aria-label="Filtrar tarefas por etiquetas"
                        className="absolute right-0 top-full z-[70] mt-2 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl"
                    >
                        <div className="border-b border-border px-3.5 py-3">
                            <p className="text-sm font-semibold">Etiquetas do projeto</p>
                            <p className="mt-1 text-xs leading-5 text-muted-foreground">
                                Com várias seleções, serão exibidas tarefas com qualquer uma delas (OU).
                            </p>
                        </div>
                        {isLoading ? (
                            <p role="status" className="px-3.5 py-4 text-sm text-muted-foreground">
                                Carregando etiquetas...
                            </p>
                        ) : isError && labels.length === 0 ? (
                            <div className="space-y-2 px-3.5 py-4">
                                <p role="alert" className="text-sm text-danger">
                                    Não foi possível carregar as etiquetas.
                                </p>
                                <button
                                    type="button"
                                    onClick={onRetry}
                                    className="text-xs font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                >
                                    Tentar novamente
                                </button>
                            </div>
                        ) : labels.length > 0 ? (
                            <fieldset className="max-h-64 overflow-y-auto p-2">
                                <legend className="sr-only">
                                    Selecione uma ou mais etiquetas
                                </legend>
                                {labels.map((label) => (
                                    <label
                                        key={label.id}
                                        className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition hover:bg-secondary"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={selectedIds.has(label.id)}
                                            onChange={() => onToggleLabel(label.id)}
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
                            <p className="px-3.5 py-4 text-sm text-muted-foreground">
                                Este projeto ainda não possui etiquetas.
                            </p>
                        )}
                    </div>
                )}
            </div>
            {selectedLabels.map((label) => (
                <span
                    key={label.id}
                    className="inline-flex max-w-48 items-center gap-1 rounded-md border border-border bg-card py-1 pl-1"
                >
                    <ProjectLabelBadge label={label} />
                    <button
                        type="button"
                        onClick={() => onToggleLabel(label.id)}
                        aria-label={`Remover filtro da etiqueta ${label.name}`}
                        title={`Remover ${label.name}`}
                        className="rounded p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        <X size={13} aria-hidden="true" />
                    </button>
                </span>
            ))}
            {selectedLabelIds.length > 0 && (
                <button
                    type="button"
                    onClick={onClear}
                    className="inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-muted-foreground underline-offset-2 transition hover:bg-secondary hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                    Limpar filtros
                </button>
            )}
        </div>
    );
}

function TaskColumn({
    column,
    children,
    isActiveOnMobile,
    showReorderControls,
    isSortable,
    canMoveLeft,
    canMoveRight,
    onMoveLeft,
    onMoveRight,
}: TaskColumnProps) {
    const {
        attributes,
        listeners,
        isDragging,
        isOver,
        setNodeRef,
        transform,
        transition,
    } = useSortable({
        id: `${COLUMN_DND_ID_PREFIX}${column.id}`,
        disabled: !isSortable,
    });

    const reorderControls = showReorderControls && (
        <>
            <button
                type="button"
                onClick={onMoveLeft}
                disabled={!canMoveLeft}
                aria-label={`Mover a coluna ${column.name} para a esquerda`}
                className="rounded p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-default disabled:opacity-40 md:hidden"
            >
                <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button
                type="button"
                onClick={onMoveRight}
                disabled={!canMoveRight}
                aria-label={`Mover a coluna ${column.name} para a direita`}
                className="rounded p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-default disabled:opacity-40 md:hidden"
            >
                <ChevronRight size={16} aria-hidden="true" />
            </button>
            <button
                type="button"
                {...attributes}
                {...listeners}
                disabled={!isSortable}
                aria-label={`Mover a coluna ${column.name}`}
                title="Arraste para reordenar a coluna"
                className="hidden rounded p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:cursor-default disabled:opacity-40 md:inline-flex"
            >
                <GripVertical size={16} aria-hidden="true" />
            </button>
        </>
    );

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
            role="tabpanel"
            aria-labelledby={`column-tab-${column.id}`}
            tabIndex={0}
            className={`${isActiveOnMobile ? "flex" : "hidden"} max-h-[420px] w-full shrink-0 min-h-0 min-w-0 flex-col rounded-xl border p-3 transition-colors md:max-h-[calc(100dvh-310px)] md:w-auto md:flex-1 ${isOver
                ? "border-primary/70 bg-primary/10"
                : "border-border bg-card"
                } ${isDragging ? "relative z-10 opacity-60" : ""} md:flex`}
        >
            {children(reorderControls)}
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
    const [taskView, setTaskView] = useState<"board" | "completed">("board");
    const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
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
    const projectLabels = projectLabelsQuery.data ?? EMPTY_PROJECT_LABELS;
    const availableLabelIds = useMemo(
        () => new Set(projectLabels.map((label) => label.id)),
        [projectLabels],
    );
    useEffect(() => {
        setSelectedLabelIds((current) => {
            const next = current.filter((id) => availableLabelIds.has(id));
            return next.length === current.length ? current : next;
        });
    }, [availableLabelIds]);
    const tasks = taskQuery.data ?? [];
    function setTasks(updater: Task[] | ((previous: Task[]) => Task[])) {
        queryClient.setQueryData<Task[]>(taskQueryKey(project.id), (current) => {
            const previous = current ?? [];
            return typeof updater === "function" ? updater(previous) : updater;
        });
    }

    const [activeModal, setActiveModal] = useState<"task" | "project" | null>(null);
    const [isLabelsModalOpen, setIsLabelsModalOpen] = useState(false);
    const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);
    const [selectedProject, setSelectedProject] = useState<Project | null>(null);
    const [selectedTask, setSelectedTask] = useState<Task | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
    const [activeMobileColumn, setActiveMobileColumn] = useState<TaskStatus>("todo");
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
    const visibleColumns = columns.filter((column) =>
        taskView === "completed"
            ? column.id === "completed"
            : column.id !== "completed",
    );
    const tasksByStatus = useMemo(() => {
        const grouped: Record<string, Task[]> = Object.fromEntries(
            columns.map((column) => [column.id, []]),
        );

        for (const task of tasks) {
            (grouped[task.status] ??= []).push(task);
        }

        for (const columnTasks of Object.values(grouped)) {
            columnTasks.sort((a, b) => a.position - b.position);
        }

        return grouped;
    }, [columns, tasks]);
    const filteredTasksByStatus = useMemo(() => {
        const filtered: Record<string, Task[]> = {};
        for (const column of columns) {
            filtered[column.id] = filterTasksByLabelIds(
                tasksByStatus[column.id] ?? [],
                selectedLabelIds,
            );
        }
        return filtered;
    }, [columns, selectedLabelIds, tasksByStatus]);
    const visibleTaskCount = useMemo(
        () =>
            Object.values(filteredTasksByStatus).reduce(
                (total, columnTasks) => total + columnTasks.length,
                0,
            ),
        [filteredTasksByStatus],
    );
    const completedTaskCount = filteredTasksByStatus.completed?.length ?? 0;
    const completingColumn = columns.find((column) => column.id === columnToCompleteAll);
    const completingTaskCount = columnToCompleteAll
        ? tasksByStatus[columnToCompleteAll]?.length ?? 0
        : 0;
    const deletingColumnTaskCount = columnToDelete
        ? tasksByStatus[columnToDelete.id]?.length ?? 0
        : 0;

    function toggleSelectedLabel(labelId: string) {
        setSelectedLabelIds((current) =>
            current.includes(labelId)
                ? current.filter((id) => id !== labelId)
                : [...current, labelId],
        );
    }

    async function changeTaskStatus(task: Task, status: TaskStatus) {
        const previousTasks = tasks;
        setTasks((items) =>
            items.map((item) => item.id === task.id ? { ...item, status } : item),
        );

        try {
            await updateTask(project.id, task.id, { status });
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
            toast.success(status === "completed" ? "Tarefa concluída." : "Tarefa reaberta.");
        } catch {
            setTasks(previousTasks);
            void queryClient.invalidateQueries({ queryKey: taskQueryKey(project.id) });
            toast.error("Não foi possível atualizar o status da tarefa.");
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
                            status: snapshot.previousStatus,
                            position: snapshot.previousPosition,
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
        const columnTaskCount = tasksByStatus[columnId]?.length ?? 0;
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

            const completedTasks = new Map(
                completion.tasks.map((task) => [task.id, task.completedPosition]),
            );
            setTasks((items) =>
                items.map((task) => {
                    const position = completedTasks.get(task.id);
                    return position === undefined
                        ? task
                        : {
                            ...task,
                            status: "completed",
                            position,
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

    function selectTaskView(view: "board" | "completed") {
        setTaskView(view);
        setActiveMobileColumn(
            view === "completed"
                ? "completed"
                : columns.find((column) => column.id !== "completed")?.id ?? "todo",
        );
    }

    function openCreateModal() {
        setSelectedTask(null);
        setSelectedProject(null);
        setError(null);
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

            setCurrentProject((current) => ({
                ...current,
                columns: columnEditor.id
                    ? current.columns.map((item) =>
                        item.id === column.id ? column : item,
                    )
                    : [...current.columns, column],
            }));
            if (!columnEditor.id) setActiveMobileColumn(column.id);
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
            if (activeMobileColumn === columnToDelete.id) {
                setActiveMobileColumn(
                    columns.find((column) => column.id !== "completed")?.id ?? "todo",
                );
            }
            setColumnToDelete(null);
            toast.success("Coluna excluída.");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível excluir a coluna.");
        } finally {
            setIsDeletingColumn(false);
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

    function moveColumn(columnId: string, offset: -1 | 1) {
        const orderedColumnIds = visibleColumns.map((column) => column.id);
        const currentIndex = orderedColumnIds.indexOf(columnId);
        const nextIndex = currentIndex + offset;
        if (
            currentIndex < 0 ||
            nextIndex < 0 ||
            nextIndex >= orderedColumnIds.length
        ) {
            return;
        }

        const [column] = orderedColumnIds.splice(currentIndex, 1);
        if (!column) return;
        orderedColumnIds.splice(nextIndex, 0, column);
        void saveColumnOrder(orderedColumnIds);
    }

    function handleDragStart(event: DragStartEvent) {
        const activeId = String(event.active.id);
        if (!getColumnIdFromDndId(activeId)) {
            setActiveTaskId(activeId);
        }
    }

    async function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        setActiveTaskId(null);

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
        <div className="min-h-0 space-y-6 text-foreground">
            <PageHeader
                eyebrow={isOwner ? "Projeto" : "Projeto compartilhado"}
                icon={FolderKanban}
                title={currentProject.name}
                description={currentProject.description || "Organize as tarefas deste projeto."}
                className="shrink-0"
                actions={(
                    <>
                        {isOwner && <button
                            type="button"
                            onClick={() => setIsLabelsModalOpen(true)}
                            aria-label="Gerenciar etiquetas do projeto"
                            title="Etiquetas do projeto"
                            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground shadow-sm transition hover:border-primary/50 hover:bg-secondary"
                        >
                            <Tag size={16} />
                            <span className="hidden sm:inline">Etiquetas</span>
                        </button>}
                        {isOwner && <button
                            type="button"
                            onClick={() => setIsMembersModalOpen(true)}
                            aria-label="Gerenciar membros do projeto"
                            title="Membros do projeto"
                            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground shadow-sm transition hover:border-primary/50 hover:bg-secondary"
                        >
                            <Users size={16} />
                            <span className="hidden sm:inline">Membros</span>
                        </button>}
                        {isOwner && <button
                            type="button"
                            onClick={() => openEditProjectModal(currentProject)}
                            aria-label="Editar projeto"
                            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground shadow-sm transition hover:border-primary/50 hover:bg-secondary"
                        >
                            <Settings size={16} />
                        </button>}
                        <button
                            type="button"
                            onClick={openCreateModal}
                            disabled={taskQuery.isPending}
                            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/20 transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <Plus size={16} />
                            Nova tarefa
                        </button>
                    </>
                )}
            />

            {/* Summary */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border pb-5 text-sm">
                <span className="font-medium text-foreground">Quadro</span>
                <span className="text-muted-foreground">
                    {selectedLabelIds.length > 0
                        ? `${visibleTaskCount} de ${tasks.length} tarefas visíveis`
                        : `${tasks.length} ${tasks.length === 1 ? "tarefa" : "tarefas"}`}
                </span>
                {taskQuery.isFetching && !taskQuery.isPending && (
                    <span role="status" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                        <LoaderCircle size={13} className="animate-spin" />
                        Atualizando tarefas...
                    </span>
                )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="group" aria-label="Visualização das tarefas" className="flex gap-2">
                    <button
                        type="button"
                        aria-pressed={taskView === "board"}
                        onClick={() => selectTaskView("board")}
                        className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${taskView === "board" ? "border-primary/50 bg-primary/10 text-foreground" : "border-border bg-card text-muted-foreground hover:bg-secondary"}`}
                    >
                        Quadro
                    </button>
                    <button
                        type="button"
                        aria-pressed={taskView === "completed"}
                        onClick={() => selectTaskView("completed")}
                        className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${taskView === "completed" ? "border-primary/50 bg-primary/10 text-foreground" : "border-border bg-card text-muted-foreground hover:bg-secondary"}`}
                    >
                        Concluídas <span className="ml-1 rounded bg-secondary px-1.5 py-0.5 text-xs">{completedTaskCount}</span>
                    </button>
                </div>
                <ProjectLabelFilter
                    projectId={project.id}
                    labels={projectLabels}
                    selectedLabelIds={selectedLabelIds}
                    isLoading={projectLabelsQuery.isPending}
                    isError={projectLabelsQuery.isError}
                    onToggleLabel={toggleSelectedLabel}
                    onClear={() => setSelectedLabelIds([])}
                    onRetry={() => void projectLabelsQuery.refetch()}
                />
            </div>

            {error && (
                <p role="alert" className="rounded-lg border border-danger/20 bg-danger/10 px-4 py-3 text-sm text-danger">
                    {error}
                </p>
            )}

            {/* Kanban */}
            {taskQuery.isPending ? (
                <div role="status" aria-label="Carregando tarefas" className="grid min-h-64 place-items-center rounded-xl border border-border bg-card">
                    <span className="flex items-center gap-2 text-sm text-muted-foreground">
                        <LoaderCircle size={18} className="animate-spin" />
                        Carregando tarefas...
                    </span>
                </div>
            ) : taskQuery.isError && !taskQuery.data ? (
                <div role="alert" className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-danger/20 bg-danger/5 px-5 text-center">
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
                    <div role="tablist" aria-label="Colunas do quadro" className="mb-4 flex gap-2 overflow-x-auto md:hidden">
                        {visibleColumns.map((column) => {
                            const Icon = column.icon;
                            const isSelected = activeMobileColumn === column.id;
                            const count = filteredTasksByStatus[column.id]?.length ?? 0;

                            return (
                                <button
                                    key={column.id}
                                    id={`column-tab-${column.id}`}
                                    type="button"
                                    role="tab"
                                    aria-selected={isSelected}
                                    aria-controls={`column-panel-${column.id}`}
                                    onClick={() => setActiveMobileColumn(column.id)}
                                    className={`flex min-w-0 items-center justify-center gap-1.5 rounded-lg border px-2 py-2.5 text-xs font-medium transition ${isSelected
                                        ? "border-primary/50 bg-primary/10 text-foreground"
                                        : "border-border bg-card text-muted-foreground hover:bg-secondary"
                                        } shrink-0`}
                                >
                                    <Icon size={14} style={{ color: column.color }} />
                                    <span className="truncate">{column.name}</span>
                                    <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px]">{count}</span>
                                </button>
                            );
                        })}
                    </div>
                    <DndContext
                        id="project-workspace-dnd"
                        sensors={sensors}
                        collisionDetection={projectCollisionDetection}
                        onDragStart={handleDragStart}
                        onDragEnd={handleDragEnd}
                        onDragCancel={() => setActiveTaskId(null)}
                    >
                        <SortableContext
                            items={visibleColumns.map(
                                (column) => `${COLUMN_DND_ID_PREFIX}${column.id}`,
                            )}
                            strategy={rectSortingStrategy}
                        >
                        <div className="grid min-w-0 grid-cols-1 items-start gap-5 pb-2 md:flex md:gap-5">
                            {visibleColumns.map((column) => {
                                const Icon = column.icon;
                                const columnTasks = filteredTasksByStatus[column.id] ?? [];

                                return <TaskColumn
                                    key={column.id}
                                    column={column}
                                    isActiveOnMobile={activeMobileColumn === column.id}
                                    showReorderControls={isOwner && taskView === "board" && visibleColumns.length > 1}
                                    isSortable={isOwner && taskView === "board" && visibleColumns.length > 1 && !isReorderingColumns}
                                    canMoveLeft={taskView === "board" && visibleColumns.indexOf(column) > 0 && !isReorderingColumns}
                                    canMoveRight={taskView === "board" && visibleColumns.indexOf(column) < visibleColumns.length - 1 && !isReorderingColumns}
                                    onMoveLeft={() => moveColumn(column.id, -1)}
                                    onMoveRight={() => moveColumn(column.id, 1)}
                                >
                            {(reorderControls) => (
                                <>
                            {/* Column header */}
                            <div className="relative z-30 mb-4 flex items-center justify-between gap-2 px-1 py-1">
                                <div className="flex items-center gap-2.5">
                                    <Icon size={17} style={{ color: column.color }} />

                                    <h2 className="text-sm font-semibold text-card-foreground">
                                        {column.name}
                                    </h2>

                                    <span className="rounded-md bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
                                        {columnTasks.length}
                                    </span>
                                </div>
                                <div className="flex shrink-0 items-center gap-1">
                                    {taskView === "board" && columnTasks.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setColumnToCompleteAll(column.id)}
                                            disabled={isCompletingAll || taskQuery.isPending}
                                            aria-label={`Concluir todas as tarefas em ${column.name}`}
                                            title="Concluir todas as tarefas desta coluna"
                                            className="rounded-lg border border-border p-1.5 text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            <CheckCheck size={14} aria-hidden="true" />
                                        </button>
                                    )}
                                    {isOwner && <ColumnActionsMenu
                                        columnId={column.id}
                                        columnName={column.name}
                                        canDelete={column.isCustom}
                                        onEdit={(focus) => editColumn(column, focus)}
                                        onDelete={() => setColumnToDelete(column)}
                                    />}
                                    <button
                                        type="button"
                                        onClick={openCreateModal}
                                        aria-label={`Adicionar tarefa em ${column.name}`}
                                        className="rounded-lg border border-border p-1.5 text-muted-foreground transition hover:border-primary/50 hover:bg-secondary hover:text-foreground"
                                    >
                                        <Plus size={16} />
                                    </button>
                                    {reorderControls}
                                </div>
                            </div>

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
                                                onComplete={taskView === "board" ? (item) => void changeTaskStatus(item, "completed") : undefined}
                                                onReopen={taskView === "completed" ? (item) => void changeTaskStatus(item, "todo") : undefined}
                                            />
                                        ))
                                    ) : (
                                        <div className="flex min-h-28 flex-col items-center justify-center rounded-lg border border-dashed border-border px-4 py-6 text-center">
                                            <p className="text-xs text-muted-foreground">
                                                {selectedLabelIds.length > 0
                                                    ? "Nenhuma tarefa corresponde às etiquetas selecionadas."
                                                    : tasks.length === 0
                                                        ? "Crie sua primeira tarefa para começar."
                                                        : "Nenhuma tarefa por aqui"}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </SortableContext>

                            <button
                                type="button"
                                onClick={openCreateModal}
                                className="mt-3 flex w-full shrink-0 items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2.5 text-sm font-medium text-muted-foreground transition hover:border-primary/60 hover:bg-primary/5 hover:text-primary"
                            >
                                <Plus size={15} />
                                Adicionar tarefa
                            </button>
                                </>
                            )}
                        </TaskColumn>;
                            })}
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
                            className="flex min-h-40 w-full shrink-0 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card/40 px-5 text-center text-sm text-muted-foreground transition hover:border-primary/60 hover:bg-primary/5 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 md:max-h-[calc(100dvh-310px)] md:min-h-56 md:w-auto md:flex-1 md:min-w-0"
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
                            {activeTask ? (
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
                columns={currentProject.columns}
                projectLabels={projectLabels}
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
                            {completingTaskCount} {completingTaskCount === 1 ? "tarefa aberta será movida" : "tarefas abertas serão movidas"} da coluna {completingColumn.name} para Concluídas. Você poderá desfazer por 10 segundos.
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
