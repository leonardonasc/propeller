"use client"

import { Archive, ArchiveRestore, CalendarDays, CircleCheck, Circle, Check } from "lucide-react"
import { useSortable } from "@dnd-kit/sortable"
import type { Task } from "../../../../src/schemas/tasks"
import ProjectLabelBadge from "./project-label-badge"
import { UserAvatar } from "../../../../../components/user-avatar"

interface TaskCardProps {
    task: Task
    onEdit: (task: Task) => void
    onComplete?: (task: Task) => void
    onReopen?: (task: Task) => void
    onArchive?: (task: Task) => void
    onRestore?: (task: Task) => void
    isOverlay?: boolean
    disableDrag?: boolean
    compact?: boolean
    selectionMode?: boolean
    selected?: boolean
    onToggleSelection?: (task: Task) => void
}

export default function TaskCard({ task, onEdit, onComplete, onReopen, onArchive, onRestore, isOverlay = false, disableDrag = false, compact = false, selectionMode = false, selected = false, onToggleSelection }: TaskCardProps) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: task.id, disabled: isOverlay || disableDrag || selectionMode })

    return (
        <article
            ref={setNodeRef}
            style={{
                transform: !isOverlay && transform
                    ? `translate3d(${transform.x}px, ${transform.y}px, 0)`
                    : undefined,
                transition: isOverlay
                    ? undefined
                    : transition ?? "transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)",
                willChange: !isOverlay && isDragging ? "transform" : undefined,
            }}
            {...attributes}
            {...listeners}
            tabIndex={isOverlay ? -1 : 0}
            onClick={() => {
                if (isOverlay) return;
                if (selectionMode) onToggleSelection?.(task);
                else onEdit(task);
            }}
            onKeyDown={(event) => {
                if (!isOverlay && event.target === event.currentTarget && event.key === "Enter") {
                    event.preventDefault();
                    if (selectionMode) onToggleSelection?.(task);
                    else onEdit(task);
                    return;
                }
                listeners?.onKeyDown?.(event);
            }}
            className={`group rounded-xl border border-border bg-background ${compact ? "p-2.5" : "p-4"} text-foreground shadow-sm transition hover:border-primary/40 hover:shadow-md ${isDragging && !isOverlay ? "z-10 opacity-0" : ""
                } ${isOverlay ? "w-full cursor-grabbing shadow-2xl shadow-black/30" : "cursor-pointer hover:bg-card"
                }`}
        >
            <div className="flex items-start justify-between gap-3">
                {selectionMode && !isOverlay && <button type="button" aria-label={`${selected ? "Desmarcar" : "Selecionar"} ${task.title}`} aria-pressed={selected} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); onToggleSelection?.(task); }} className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded border ${selected ? "border-primary bg-primary text-primary-foreground" : "border-input text-transparent"}`}><Check size={13}/></button>}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    {task.labels.length > 0 && (
                        <div className="mb-1 flex flex-wrap items-center gap-1.5">
                            {task.labels.slice(0, 3).map((label) => (
                                <ProjectLabelBadge key={label.id} label={label} colorOnly />
                            ))}
                            {task.labels.length > 3 && (
                                <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                    +{task.labels.length - 3}
                                </span>
                            )}
                        </div>
                    )}
                    <h3 className="min-w-0 text-sm leading-5 font-medium text-foreground">
                        {task.title}
                    </h3>
                </div>


                <div className="flex shrink-0 items-center gap-1">
                    {!selectionMode && onComplete && !task.completedAt && !isOverlay && (
                        <button
                            type="button"
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                                event.stopPropagation();
                                onComplete(task);
                            }}
                            aria-label={`Concluir tarefa ${task.title}`}
                            title="Concluir tarefa"
                            className="rounded p-1 text-muted-foreground transition hover:bg-success/10 hover:text-success"
                        >
                            <CircleCheck size={17} />
                        </button>
                    )}
                    {!selectionMode && onReopen && task.completedAt && !isOverlay && (
                        <button
                            type="button"
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                                event.stopPropagation();
                                onReopen(task);
                            }}
                            aria-label={`Reabrir tarefa ${task.title}`}
                            title="Reabrir tarefa"
                            className="rounded p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                        >
                        <Circle size={17} />
                        </button>
                    )}
                    {!selectionMode && onArchive && !isOverlay && (
                        <button
                            type="button"
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                                event.stopPropagation();
                                onArchive(task);
                            }}
                            aria-label={`Arquivar tarefa ${task.title}`}
                            title="Arquivar tarefa"
                            className="rounded p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                        >
                            <Archive size={16} aria-hidden="true" />
                        </button>
                    )}
                    {!selectionMode && onRestore && !isOverlay && (
                        <button
                            type="button"
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                                event.stopPropagation();
                                onRestore(task);
                            }}
                            aria-label={`Restaurar tarefa ${task.title}`}
                            title="Restaurar tarefa"
                            className="rounded p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                        >
                            <ArchiveRestore size={16} aria-hidden="true" />
                        </button>
                    )}
                </div>
            </div>

            {task.description?.trim() && (
                <p className={`${compact ? "mt-1 line-clamp-1" : "mt-2 line-clamp-3"} whitespace-pre-line text-xs leading-5 text-muted-foreground`}>
                    {task.description}
                </p>
            )}

            {task.assignees.length > 0 && (
                <div className="mt-2 flex -space-x-2" aria-label={`Responsáveis: ${task.assignees.map((assignee) => assignee.name).join(", ")}`}>
                    {task.assignees.slice(0, 4).map((assignee) => (
                        <UserAvatar key={assignee.id} name={assignee.name} image={assignee.image} className="size-6 rounded-full border-2 border-background text-[9px]" />
                    ))}
                    {task.assignees.length > 4 && <span className="grid size-6 place-items-center rounded-full border-2 border-background bg-secondary text-[9px] font-semibold">+{task.assignees.length - 4}</span>}
                </div>
            )}

            {task.dueDate && (
                <div
                    className={`${compact ? "mt-1.5" : "mt-3"} inline-flex w-fit items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium ${
                        new Date(task.dueDate) < new Date()
                            ? "bg-danger/10 text-danger"
                            : "bg-secondary text-muted-foreground"
                    }`}
                >
                    <CalendarDays size={13} aria-hidden="true" />
                    <time dateTime={new Date(task.dueDate).toISOString()}>
                        {new Date(task.dueDate).toLocaleDateString("pt-BR", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                        })}
                    </time>
                </div>
            )}
        </article>
    )
}
