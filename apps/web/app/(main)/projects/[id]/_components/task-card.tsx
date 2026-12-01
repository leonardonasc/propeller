"use client"

import { CalendarDays, CircleCheck, Circle, MoreHorizontal } from "lucide-react"
import { useSortable } from "@dnd-kit/sortable"
import type { Task } from "../../../../src/schemas/tasks"
import ProjectLabelBadge from "./project-label-badge"

const priorityLabels: Record<Task["priority"], string> = {
    low: "Baixa",
    medium: "Média",
    high: "Alta",
}

const priorityStyles: Record<Task["priority"], string> = {
    low: "bg-secondary text-muted-foreground",
    medium: "bg-warning/10 text-warning",
    high: "bg-danger/10 text-danger",
}

interface TaskCardProps {
    task: Task
    onEdit: (task: Task) => void
    onComplete?: (task: Task) => void
    onReopen?: (task: Task) => void
    isOverlay?: boolean
}

export default function TaskCard({ task, onEdit, onComplete, onReopen, isOverlay = false }: TaskCardProps) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: task.id, disabled: isOverlay })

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
                if (!isOverlay) onEdit(task);
            }}
            onKeyDown={(event) => {
                if (!isOverlay && event.target === event.currentTarget && event.key === "Enter") {
                    event.preventDefault();
                    onEdit(task);
                    return;
                }
                listeners?.onKeyDown?.(event);
            }}
            className={`group rounded-xl border border-border bg-background p-4 text-foreground shadow-sm transition hover:border-primary/40 hover:shadow-md ${isDragging && !isOverlay ? "z-10 opacity-0" : ""
                } ${isOverlay ? "w-full cursor-grabbing shadow-2xl shadow-black/30" : "cursor-pointer hover:bg-card"
                }`}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    {task.labels.length > 0 && (
                        <div className="mb-1 flex flex-wrap items-center gap-1.5">
                            {task.labels.slice(0, 3).map((label) => (
                                <ProjectLabelBadge key={label.id} label={label} />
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
                    <span className={`w-fit rounded-full px-2 py-0.5 text-[10px] font-semibold ${priorityStyles[task.priority]}`}>
                        {priorityLabels[task.priority]}
                    </span>
                </div>


                <div className="flex shrink-0 items-center gap-1">
                    {onComplete && !isOverlay && (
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
                    {onReopen && !isOverlay && (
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
                    <button
                        type="button"
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                            event.stopPropagation();
                            onEdit(task);
                        }}
                        aria-label={`Opções da tarefa ${task.title}`}
                        className="rounded p-1 text-muted-foreground opacity-100 transition hover:bg-secondary hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100"
                    >
                        <MoreHorizontal size={17} />
                    </button>
                </div>
            </div>

            {task.description?.trim() && (
                <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs leading-5 text-muted-foreground">
                    {task.description}
                </p>
            )}

            {task.dueDate && (
                <div
                    className={`mt-3 inline-flex w-fit items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium ${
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
