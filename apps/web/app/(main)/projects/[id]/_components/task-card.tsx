"use client"

import { Archive, ArchiveRestore, CalendarDays, CircleCheck, Circle } from "lucide-react"
import { useLayoutEffect, useState } from "react"
import { useSortable } from "@dnd-kit/sortable"
import type { Task } from "../../../../src/schemas/tasks"
import ProjectLabelBadge from "./project-label-badge"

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
    preview?: boolean
    initialNow?: number
}

export default function TaskCard({
    task,
    onEdit,
    onComplete,
    onReopen,
    onArchive,
    onRestore,
    isOverlay = false,
    disableDrag = false,
    compact = false,
    preview = false,
    initialNow = 0,
}: TaskCardProps) {
    const [now, setNow] = useState(initialNow)
    useLayoutEffect(() => {
        if (initialNow > 0) setNow(Date.now())
    }, [initialNow])
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({
        id: task.id,
        disabled: isOverlay || disableDrag || preview,
    })

    const hasCompletionControl =
        !isOverlay &&
        Boolean(
            (onComplete && !task.completedAt) ||
            (onReopen && task.completedAt)
        )

    const contentRow =
        task.labels.length > 0 ? "row-start-2" : "row-start-1"

    const contentColumn =
        hasCompletionControl ? "col-start-2" : "col-start-1"

    const actionsColumn =
        hasCompletionControl ? "col-start-3" : "col-start-2"

    const labelsColumn =
        hasCompletionControl
            ? "col-start-2 col-end-4"
            : "col-start-1 col-end-3"

    const gridColumns =
        hasCompletionControl
            ? "grid-cols-[16px_minmax(0,1fr)_auto]"
            : "grid-cols-[minmax(0,1fr)_auto]"

    return (
        <article
            ref={setNodeRef}
            style={{
                transform:
                    !isOverlay && transform
                        ? `translate3d(${transform.x}px, ${transform.y}px, 0)`
                        : undefined,
                transition: isOverlay
                    ? undefined
                    : transition ??
                      "transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)",
                willChange:
                    !isOverlay && isDragging
                        ? "transform"
                        : undefined,
            }}
            {...(!preview ? attributes : {})}
            {...(!preview ? listeners : {})}
            data-task-id={task.id}
            tabIndex={isOverlay || preview ? -1 : 0}
            onClick={() => {
                if (isOverlay || preview) return
                onEdit(task)
            }}
            onTouchStartCapture={(event) => {
                const target = event.target
                if (target instanceof Element && target.closest("button, a, input, textarea, select, option, summary, [role='button'], [role='menu'], [role='menuitem'], [contenteditable='true'], [data-no-task-drag]")) {
                    event.stopPropagation()
                }
            }}
            onContextMenu={(event) => {
                if (!isOverlay && !preview && event.button === 0) event.preventDefault()
            }}
            onKeyDown={(event) => {
                if (preview) return

                if (
                    !isOverlay &&
                    event.target === event.currentTarget &&
                    event.key === "Enter"
                ) {
                    event.preventDefault()
                    onEdit(task)
                    return
                }

                listeners?.onKeyDown?.(event)
            }}
            className={`group rounded-md border border-border bg-card ${
                compact ? "p-2.5" : "p-3"
            } text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.08)] transition-[background-color,border-color,box-shadow] ${
                preview
                    ? ""
                    : "hover:border-border hover:bg-[var(--popover)] hover:shadow-[0_3px_8px_rgb(0_0_0/0.12)]"
            } ${
                isDragging && !isOverlay ? "z-10 opacity-0" : ""
            } ${
                isOverlay
                    ? "w-full cursor-grabbing shadow-lg shadow-black/25"
                    : preview
                        ? "cursor-default"
                        : "cursor-pointer hover:bg-card"
            }`}
        >
            <div className={`grid ${gridColumns} items-start gap-x-3`}>
                {task.labels.length > 0 && (
                    <div
                        className={`${labelsColumn} row-start-1 mb-1 flex flex-wrap items-center gap-1.5`}
                    >
                        {task.labels.slice(0, 3).map((label) => (
                            <ProjectLabelBadge
                                key={label.id}
                                label={label}
                                colorOnly
                            />
                        ))}

                        {task.labels.length > 3 && (
                            <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                +{task.labels.length - 3}
                            </span>
                        )}
                    </div>
                )}

                {onComplete && !task.completedAt && !isOverlay && (
                    <button
                        type="button"
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                            event.stopPropagation()
                            onComplete(task)
                        }}
                        aria-label={`Concluir tarefa ${task.title}`}
                        title="Concluir tarefa"
                        className={`${contentRow} col-start-1 mt-1 grid size-4 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-success/10 hover:text-success`}
                    >
                        <Circle size={16} strokeWidth={1.6} />
                    </button>
                )}

                {onReopen && task.completedAt && !isOverlay && (
                    <button
                        type="button"
                        onPointerDown={(event) => event.stopPropagation()}
                        onClick={(event) => {
                            event.stopPropagation()
                            onReopen(task)
                        }}
                        aria-label={`Reabrir tarefa ${task.title}`}
                        title="Reabrir tarefa"
                        className={`${contentRow} col-start-1 mt-1 grid size-4 shrink-0 place-items-center rounded-full bg-success/10 text-success transition hover:bg-success/20`}
                    >
                        <CircleCheck size={16} />
                    </button>
                )}

                <h3
                    className={`${contentRow} ${contentColumn} min-w-0 break-words pt-0.5 text-sm font-medium leading-5 text-foreground [overflow-wrap:anywhere]`}
                >
                    {task.title}
                </h3>

                <div
                    className={`${contentRow} ${actionsColumn} flex min-h-6 shrink-0 items-center gap-1`}
                >
                    {onArchive && !isOverlay && (
                        <button
                            type="button"
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                                event.stopPropagation()
                                onArchive(task)
                            }}
                            aria-label={`Arquivar tarefa ${task.title}`}
                            title="Arquivar tarefa"
                            className="rounded p-1 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                        >
                            <Archive size={16} aria-hidden="true" />
                        </button>
                    )}

                    {onRestore && !isOverlay && (
                        <button
                            type="button"
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => {
                                event.stopPropagation()
                                onRestore(task)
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

            {/* {task.description?.trim() && (
                <p
                    className={`${
                        compact
                            ? "mt-1 line-clamp-1"
                            : "mt-2 line-clamp-3"
                    } whitespace-pre-line text-xs leading-5 text-muted-foreground`}
                >
                    {task.description}
                </p>
            )} */}

            <div
                className={`${
                    compact ? "mt-2" : "mt-3"
                } flex items-center gap-1.5 border-t border-border pt-2 text-[11px] font-medium ${
                    task.dueDate &&
                    new Date(task.dueDate).getTime() < now
                        ? "text-danger"
                        : "text-muted-foreground"
                }`}
            >
                <CalendarDays size={13} aria-hidden="true" />

                {task.dueDate ? (
                    <time dateTime={new Date(task.dueDate).toISOString()}>
                        {new Date(task.dueDate).toLocaleDateString("pt-BR", {
                            day: "numeric",
                            month: "short",
                            timeZone: "America/Sao_Paulo",
                        })}
                    </time>
                ) : (
                    <span>Sem prazo</span>
                )}
            </div>
        </article>
    )
}
