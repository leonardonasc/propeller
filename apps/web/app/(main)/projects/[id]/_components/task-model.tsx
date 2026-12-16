"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createPortal } from "react-dom";
import DatePicker from "react-datepicker";
import "../../../../datepicker.css";
import { Activity, CalendarDays, ChevronDown, CheckCircle2, Flag, LoaderCircle, MessageSquare, Paperclip, Pencil, Plus, Search, Send, Tag, Trash2, UserRound, X, Check } from "lucide-react"
import { addTaskLabel, createTaskComment, deleteTaskComment, getTask, getTaskActivities, getTaskComments, removeTaskLabel, taskActivitiesQueryKey, taskCommentsQueryKey, TaskConflictError, updateTask, updateTaskComment } from "../../../../src/services/tasks";
import type { Task, TaskActivity, TaskComment, UpdateTaskInput } from "../../../../src/schemas/tasks";
import type { ProjectLabel } from "../../../../src/schemas/project-labels";
import { createTaskSchemaForPlan, getTaskDescriptionLimit, updateTaskSchemaForPlan, type TaskPlan } from "../../../../src/schemas/tasks";
import { toast } from "sonner";
import { authClient } from "../../../../../lib/auth-client";
import { UserAvatar } from "../../../../../components/user-avatar";
import type { ProjectColumn } from "../../../../src/schemas/project";
import ProjectLabelBadge from "./project-label-badge";
import { Select } from "../../../../src/components/select";

export type TaskStatus = string
export interface TaskFormData {
    title: string
    description: string
    status: TaskStatus
    priority: "low" | "medium" | "high"
    dueDate: Date | null
}
interface StoredDescriptionDraft {
    value: string
    baseDescription: string
    savedAt: number
}

interface StoredCommentDraft {
    value: string
    savedAt: number
}

const localDraftMaxAge = 30 * 24 * 60 * 60 * 1000

function getDescriptionDraftKey(userId: string, projectId: string, taskId: string) {
    return `propeller:task-description-draft:${encodeURIComponent(userId)}:${encodeURIComponent(projectId)}:${encodeURIComponent(taskId)}`
}

function isStoredDescriptionDraft(value: unknown): value is StoredDescriptionDraft {
    return typeof value === "object" &&
        value !== null &&
        "value" in value &&
        typeof value.value === "string" &&
        "baseDescription" in value &&
        typeof value.baseDescription === "string" &&
        "savedAt" in value &&
        typeof value.savedAt === "number" &&
        Number.isFinite(value.savedAt)
}

function getCommentDraftKey(userId: string, projectId: string, taskId: string) {
    return `propeller:task-comment-draft:${encodeURIComponent(userId)}:${encodeURIComponent(projectId)}:${encodeURIComponent(taskId)}`
}

function isStoredCommentDraft(value: unknown): value is StoredCommentDraft {
    return typeof value === "object" &&
        value !== null &&
        "value" in value &&
        typeof value.value === "string" &&
        "savedAt" in value &&
        typeof value.savedAt === "number" &&
        Number.isFinite(value.savedAt)
}

function formatTimelineDate(date: Date) {
    return new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Sao_Paulo",
    }).format(date)
}

function formatCompletedAt(date: Date) {
    const datePart = new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "America/Sao_Paulo",
    }).format(date)
    const timePart = new Intl.DateTimeFormat("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "America/Sao_Paulo",
    }).format(date)
    return `${datePart} às ${timePart}`
}

function formatActivityDate(value: string | null) {
    if (!value) return "sem data"
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return value
    return new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        timeZone: "UTC",
    }).format(date)
}

function getActivitySummary(activity: TaskActivity) {
    if (activity.action === "created") {
        const title = activity.changes.find((change) => change.field === "title")?.newValue
        return title ? `criou a tarefa "${title}"` : "criou a tarefa"
    }

    return activity.changes.map((change) => {
        const oldValue = change.oldValue ?? "vazio"
        const newValue = change.newValue ?? "vazio"
        switch (change.field) {
            case "title":
                return `alterou o título de "${oldValue}" para "${newValue}"`
            case "description":
                return "alterou a descrição"
            case "priority":
                return `alterou a prioridade de ${oldValue} para ${newValue}`
            case "dueDate":
                return `mudou a data de entrega de ${formatActivityDate(change.oldValue)} para ${formatActivityDate(change.newValue)}`
            case "status":
                return `moveu a tarefa de ${oldValue} para ${newValue}`
        }
    }).join("; ") || "atualizou a tarefa"
}

type TimelineEntry =
    | { kind: "comment"; item: TaskComment }
    | { kind: "activity"; item: TaskActivity }

interface TaskModalProps {
    open: boolean; projectId: string; onClose: () => void; onSubmit: (data: TaskFormData) => Promise<boolean> | boolean; onDelete?: () => void;
    plan: TaskPlan;
    onTaskUpdated: (task: Task) => void;
    columns: ProjectColumn[];
    initialColumnId: string;
    projectLabels: ProjectLabel[];
    availableAssignees: { id: string; name: string; image: string | null }[];
    task?: Task | null
}
const initialForm: TaskFormData = { title: "", description: "", priority: "low", status: "todo", dueDate: null }

export default function TaskModal({ open, projectId, onClose, onSubmit, onDelete, plan, onTaskUpdated, columns, initialColumnId, projectLabels, availableAssignees, task }: TaskModalProps) {
    const [form, setForm] = useState<TaskFormData>(initialForm)
    const [savedDescription, setSavedDescription] = useState("")
    const [descriptionBaseUpdatedAt, setDescriptionBaseUpdatedAt] = useState<string | null>(null)
    const [descriptionDraft, setDescriptionDraft] = useState("")
    const [isEditingDescription, setIsEditingDescription] = useState(false)
    const [hasDescriptionDraft, setHasDescriptionDraft] = useState(false)
    const [isStaleDescriptionDraft, setIsStaleDescriptionDraft] = useState(false)
    const [savingDescription, setSavingDescription] = useState(false)
    const [comment, setComment] = useState("")
    const [hasCommentDraft, setHasCommentDraft] = useState(false)
    const [sending, setSending] = useState(false)
    const [editingCommentId, setEditingCommentId] = useState<string | null>(null)
    const [editingText, setEditingText] = useState("")
    const [isDeleting, setIsDeleting] = useState(false)
    const [confirmTaskDelete, setConfirmTaskDelete] = useState(false)
    const [commentToDelete, setCommentToDelete] = useState<TaskComment | null>(null)
    const [isDeletingComment, setIsDeletingComment] = useState(false)
    const [isLabelPickerOpen, setIsLabelPickerOpen] = useState(false)
    const [labelSearch, setLabelSearch] = useState("")
    const [labelPickerPosition, setLabelPickerPosition] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null)
    const labelPickerTriggerRef = useRef<HTMLButtonElement>(null)
    const [isTitleEditing, setIsTitleEditing] = useState(false)
    const [mobileTab, setMobileTab] = useState<"details" | "comments">("details")
    const [isMobileViewport, setIsMobileViewport] = useState(false)
    const [taskConflict, setTaskConflict] = useState<Task | null>(null)
    const [updatingLabelId, setUpdatingLabelId] = useState<string | null>(null)
    const [updatingAssigneeId, setUpdatingAssigneeId] = useState<string | null>(null)
    const [isAssigneePickerOpen, setIsAssigneePickerOpen] = useState(false)
    const [assigneePickerPosition, setAssigneePickerPosition] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null)
    const assigneePickerTriggerRef = useRef<HTMLButtonElement>(null)
    const [assigneeSearch, setAssigneeSearch] = useState("")
    const isEditing = Boolean(task)
    const descriptionLimit = getTaskDescriptionLimit(plan)
    const { data: session } = authClient.useSession()
    const userId = session?.user.id
    const queryClient = useQueryClient()
    const commentsQuery = useQuery({
        queryKey: taskCommentsQueryKey(projectId, task?.id ?? "", userId ?? null),
        queryFn: () => getTaskComments(projectId, task!.id),
        enabled: open && Boolean(task && userId),
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnMount: true,
    })
    const activitiesQuery = useQuery({
        queryKey: taskActivitiesQueryKey(projectId, task?.id ?? "", userId ?? null),
        queryFn: () => getTaskActivities(projectId, task!.id),
        enabled: open && Boolean(task && userId),
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnMount: true,
    })
    const comments = commentsQuery.data ?? []
    const activities = activitiesQuery.data ?? []
    const loadingComments = commentsQuery.isPending
    const loadingActivities = activitiesQuery.isPending
    const matchingLabels = projectLabels.filter((label) =>
        label.name.toLocaleLowerCase("pt-BR").includes(labelSearch.trim().toLocaleLowerCase("pt-BR")),
    )
    const matchingAssignees = availableAssignees.filter((assignee) =>
        assignee.name.toLocaleLowerCase("pt-BR").includes(assigneeSearch.trim().toLocaleLowerCase("pt-BR")),
    )
    const currentAssignees = task?.assignees ?? []

    useEffect(() => {
        const mediaQuery = window.matchMedia("(max-width: 767px)")
        const updateViewport = () => setIsMobileViewport(mediaQuery.matches)
        updateViewport()
        mediaQuery.addEventListener("change", updateViewport)
        return () => mediaQuery.removeEventListener("change", updateViewport)
    }, [])

    useLayoutEffect(() => {
        if (!isAssigneePickerOpen) return
        const updatePosition = () => {
            const rect = assigneePickerTriggerRef.current?.getBoundingClientRect()
            if (!rect) return
            const width = Math.min(280, window.innerWidth - 16)
            const maxHeight = Math.min(320, window.innerHeight - 24)
            const opensAbove = rect.bottom + maxHeight + 8 > window.innerHeight
            setAssigneePickerPosition({
                top: opensAbove ? Math.max(12, rect.top - maxHeight - 8) : rect.bottom + 8,
                left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
                width,
                maxHeight,
            })
        }
        const dismiss = (event: PointerEvent) => {
            if (event.target instanceof Element && !event.target.closest("[data-assignee-picker]")) setIsAssigneePickerOpen(false)
        }
        updatePosition()
        document.addEventListener("pointerdown", dismiss)
        window.addEventListener("resize", updatePosition)
        document.addEventListener("scroll", updatePosition, true)
        return () => {
            document.removeEventListener("pointerdown", dismiss)
            window.removeEventListener("resize", updatePosition)
            document.removeEventListener("scroll", updatePosition, true)
        }
    }, [isAssigneePickerOpen])

    useLayoutEffect(() => {
        if (!isLabelPickerOpen) return
        const updatePosition = () => {
            const rect = labelPickerTriggerRef.current?.getBoundingClientRect()
            if (!rect) return
            const width = Math.min(300, window.innerWidth - 16)
            const maxHeight = Math.min(320, window.innerHeight - 24)
            const opensAbove = rect.bottom + maxHeight + 8 > window.innerHeight
            setLabelPickerPosition({
                top: opensAbove ? Math.max(12, rect.top - maxHeight - 8) : rect.bottom + 8,
                left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)),
                width,
                maxHeight,
            })
        }
        const dismiss = (event: PointerEvent) => {
            if (event.target instanceof Element && !event.target.closest("[data-label-picker]")) setIsLabelPickerOpen(false)
        }
        updatePosition()
        document.addEventListener("pointerdown", dismiss)
        window.addEventListener("resize", updatePosition)
        document.addEventListener("scroll", updatePosition, true)
        return () => {
            document.removeEventListener("pointerdown", dismiss)
            window.removeEventListener("resize", updatePosition)
            document.removeEventListener("scroll", updatePosition, true)
        }
    }, [isLabelPickerOpen])
    const createdActivity = activities.find((activity) => activity.action === "created")
    const createdAtLabel = task
        ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(task.createdAt)
        : null
    const descriptionDraftKey = userId
        ? getDescriptionDraftKey(userId, projectId, task?.id ?? "new")
        : null
    const commentDraftKey = userId && task
        ? getCommentDraftKey(userId, projectId, task.id)
        : null
    const storageErrorNotified = useRef(false)
    const initializedTaskKey = useRef<string | null>(null)
    const autosaveTimers = useRef<Partial<Record<"status" | "priority" | "dueDate", ReturnType<typeof setTimeout>>>>({})
    const autosaveQueue = useRef<Promise<void>>(Promise.resolve())
    const autosaveFailures = useRef(new Set<string>())
    const pendingAutosaveFields = useRef(new Set<"status" | "priority" | "dueDate">())
    const titleSave = useRef<{ value: string; promise: Promise<boolean> } | null>(null)
    const taskVersion = useRef<string | null>(null)
    const versionConflict = useRef(false)
    const cancelTitleEdit = useRef(false)

    useEffect(() => {
        if (!open) {
            initializedTaskKey.current = null
            return
        }
        const currentTaskKey = `${descriptionDraftKey ?? "no-user"}:${commentDraftKey ?? "no-comment"}:${projectId}:${task?.id ?? "new"}:${initialColumnId}`
        if (initializedTaskKey.current === currentTaskKey) return
        initializedTaskKey.current = currentTaskKey
        setMobileTab("details")
        const currentDescription = task?.description ?? ""
        setForm(task ? { title: task.title, description: currentDescription, status: task.status, priority: task.priority, dueDate: task.dueDate } : { ...initialForm, status: initialColumnId || columns[0]?.id || "todo" })
        setIsTitleEditing(false)
        setSavedDescription(currentDescription)
        setDescriptionBaseUpdatedAt(task?.updatedAt.toISOString() ?? null)
        taskVersion.current = task?.updatedAt.toISOString() ?? null
        versionConflict.current = false
        setTaskConflict(null)
        setDescriptionDraft(currentDescription)
        setIsEditingDescription(false)
        setHasDescriptionDraft(false)
        setIsStaleDescriptionDraft(false)
        setComment("")
        setHasCommentDraft(false)
        setEditingCommentId(null); setEditingText("");
        setIsLabelPickerOpen(false)
        setIsAssigneePickerOpen(false)
        setAssigneeSearch("")
        setUpdatingLabelId(null)
        if (commentDraftKey) {
            try {
                const storedDraft = window.localStorage.getItem(commentDraftKey)
                if (storedDraft) {
                    const parsedDraft: unknown = JSON.parse(storedDraft)
                    if (!isStoredCommentDraft(parsedDraft)) {
                        window.localStorage.removeItem(commentDraftKey)
                        toast.error("O rascunho local do comentário estava inválido e foi removido.")
                    } else if (
                        Date.now() - parsedDraft.savedAt > localDraftMaxAge ||
                        parsedDraft.savedAt > Date.now() + 60_000
                    ) {
                        window.localStorage.removeItem(commentDraftKey)
                        toast.info("Um rascunho antigo do comentário expirou.")
                    } else {
                        setComment(parsedDraft.value)
                        setHasCommentDraft(true)
                    }
                }
            } catch {
                toast.error("Não foi possível recuperar o rascunho local do comentário.")
            }
        }
        if (descriptionDraftKey) {
            try {
                const storedDraft = window.localStorage.getItem(descriptionDraftKey)
                if (storedDraft) {
                    const parsedDraft: unknown = JSON.parse(storedDraft)
                    if (!isStoredDescriptionDraft(parsedDraft)) {
                        window.localStorage.removeItem(descriptionDraftKey)
                        toast.error("O rascunho local da descrição estava inválido e foi removido.")
                    } else if (
                        Date.now() - parsedDraft.savedAt > localDraftMaxAge ||
                        parsedDraft.savedAt > Date.now() + 60_000
                    ) {
                        window.localStorage.removeItem(descriptionDraftKey)
                        toast.info("Um rascunho antigo da descrição expirou.")
                    } else if (parsedDraft.value !== currentDescription) {
                        setDescriptionDraft(parsedDraft.value)
                        setHasDescriptionDraft(true)
                        setIsStaleDescriptionDraft(
                            parsedDraft.baseDescription !== currentDescription,
                        )
                    } else {
                        window.localStorage.removeItem(descriptionDraftKey)
                    }
                }
            } catch {
                toast.error("Não foi possível recuperar o rascunho local da descrição.")
            }
        }
    }, [open, task, projectId, columns, initialColumnId, descriptionDraftKey, commentDraftKey])

    useEffect(() => {
        if (commentsQuery.isError && !commentsQuery.data) {
            toast.error("Não foi possível carregar os comentários.")
        }
    }, [commentsQuery.data, commentsQuery.isError])

    useEffect(() => {
        if (activitiesQuery.isError && !activitiesQuery.data) {
            toast.error("Não foi possível carregar o histórico de atividades.")
        }
    }, [activitiesQuery.data, activitiesQuery.isError])

    useEffect(() => {
        if (!open || !task || !initializedTaskKey.current) return;
        const focusedId = document.activeElement instanceof HTMLElement ? document.activeElement.id : "";
        const editingField = isTitleEditing || isEditingDescription || hasDescriptionDraft ||
            pendingAutosaveFields.current.size > 0 || updatingAssigneeId !== null ||
            focusedId === "task-status" || focusedId === "task-priority" || focusedId === "task-due-date";
        setForm((current) => ({
            ...current,
            title: isTitleEditing ? current.title : task.title,
            status: focusedId === "task-status" || pendingAutosaveFields.current.has("status") ? current.status : task.status,
            priority: focusedId === "task-priority" || pendingAutosaveFields.current.has("priority") ? current.priority : task.priority,
            dueDate: focusedId === "task-due-date" || pendingAutosaveFields.current.has("dueDate") ? current.dueDate : task.dueDate,
            description: isEditingDescription || hasDescriptionDraft ? current.description : task.description ?? "",
        }));
        if (!isEditingDescription && !hasDescriptionDraft) {
            setSavedDescription(task.description ?? "");
            setDescriptionDraft(task.description ?? "");
            setDescriptionBaseUpdatedAt(task.updatedAt.toISOString());
        }
        if (!editingField) taskVersion.current = task.updatedAt.toISOString();
    }, [open, task, isTitleEditing, isEditingDescription, hasDescriptionDraft, updatingAssigneeId]);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            if (confirmTaskDelete) setConfirmTaskDelete(false);
            else if (commentToDelete) setCommentToDelete(null);
                    else if (isAssigneePickerOpen) {
                        setIsAssigneePickerOpen(false);
                        assigneePickerTriggerRef.current?.focus();
                    }
            else if (isLabelPickerOpen) {
                setIsLabelPickerOpen(false);
                labelPickerTriggerRef.current?.focus();
            }
            else requestClose();
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
        }, [open, confirmTaskDelete, commentToDelete, isAssigneePickerOpen, isLabelPickerOpen, isEditing, isTitleEditing, task, form.title, form.description, form.status, form.priority, form.dueDate, initialColumnId, columns, requestClose]);

    if (!open) return null
    const timelineEntries: TimelineEntry[] = [
        ...comments.map((item) => ({ kind: "comment" as const, item })),
        ...activities.map((item) => ({ kind: "activity" as const, item })),
    ].sort((first, second) =>
        first.item.createdAt.getTime() - second.item.createdAt.getTime(),
    )
    const assignedLabels = task?.labels ?? []

    function removeDescriptionDraft() {
        if (!descriptionDraftKey) return
        try {
            window.localStorage.removeItem(descriptionDraftKey)
        } catch {
            toast.error("Não foi possível remover o rascunho local da descrição.")
        }
    }

    function removeCommentDraft() {
        if (!commentDraftKey) return
        try {
            window.localStorage.removeItem(commentDraftKey)
        } catch {
            toast.error("Não foi possível remover o rascunho local do comentário.")
        }
    }

    function changeCommentDraft(value: string) {
        setComment(value)
        setHasCommentDraft(true)
        if (!commentDraftKey) return
        try {
            window.localStorage.setItem(commentDraftKey, JSON.stringify({
                value,
                savedAt: Date.now(),
            }))
            storageErrorNotified.current = false
        } catch {
            if (!storageErrorNotified.current) {
                toast.error("Não foi possível salvar o rascunho local do comentário.")
                storageErrorNotified.current = true
            }
        }
    }

    function discardCommentDraft() {
        removeCommentDraft()
        setComment("")
        setHasCommentDraft(false)
    }

    function startDescriptionEdit(recoverDraft = false) {
        setDescriptionBaseUpdatedAt(task?.updatedAt.toISOString() ?? null)
        if (!recoverDraft) {
            setDescriptionDraft(task ? savedDescription : form.description)
        }
        setIsEditingDescription(true)
    }

    function changeDescriptionDraft(value: string) {
        setDescriptionDraft(value)
        if (!descriptionDraftKey) return
        const baseDescription = task ? savedDescription : ""
        if (value === baseDescription) {
            removeDescriptionDraft()
            setHasDescriptionDraft(false)
            setIsStaleDescriptionDraft(false)
            return
        }
        try {
            window.localStorage.setItem(descriptionDraftKey, JSON.stringify({
                value,
                baseDescription,
                savedAt: Date.now(),
            }))
            setHasDescriptionDraft(true)
            setIsStaleDescriptionDraft(false)
            storageErrorNotified.current = false
        } catch {
            if (!storageErrorNotified.current) {
                toast.error("Não foi possível salvar o rascunho local da descrição.")
                storageErrorNotified.current = true
            }
        }
    }

    function discardDescriptionEdit() {
        removeDescriptionDraft()
        setDescriptionDraft(savedDescription)
        setForm((current) => ({ ...current, description: savedDescription }))
        setHasDescriptionDraft(false)
        setIsStaleDescriptionDraft(false)
        setIsEditingDescription(false)
    }

    async function saveDescription() {
        const normalizedDescription = descriptionDraft.trim()
        const normalizedSavedDescription = savedDescription.trim()
        if (normalizedDescription === normalizedSavedDescription) {
            removeDescriptionDraft()
            setDescriptionDraft(savedDescription)
            setHasDescriptionDraft(false)
            setIsStaleDescriptionDraft(false)
            setIsEditingDescription(false)
            return
        }

        const descriptionValue = normalizedDescription || null
        const descriptionSchema = isEditing
            ? updateTaskSchemaForPlan(plan).shape.description
            : createTaskSchemaForPlan(plan).shape.description
        const descriptionResult = descriptionSchema.safeParse(descriptionValue)
        if (!descriptionResult.success) {
            toast.error(descriptionResult.error.issues[0]?.message ?? "A descrição excede o limite do seu plano.")
            return
        }

        if (!task) {
            setForm((current) => ({ ...current, description: normalizedDescription }))
            setSavedDescription(normalizedDescription)
            setDescriptionDraft(normalizedDescription)
            setIsEditingDescription(false)
            toast.success("Descrição adicionada. Salve a tarefa para gravá-la.")
            return
        }

        setSavingDescription(true)
        try {
            const updatedTask = await updateTaskWithVersion({
                description: descriptionValue,
            })
            removeDescriptionDraft()
            setSavedDescription(updatedTask.description ?? "")
            setDescriptionBaseUpdatedAt(updatedTask.updatedAt.toISOString())
            setDescriptionDraft(updatedTask.description ?? "")
            setForm((current) => ({
                ...current,
                description: updatedTask.description ?? "",
            }))
            setHasDescriptionDraft(false)
            setIsStaleDescriptionDraft(false)
            setIsEditingDescription(false)
            onTaskUpdated(updatedTask)
            void queryClient.invalidateQueries({
                queryKey: taskActivitiesQueryKey(projectId, task.id, userId ?? null),
                exact: true,
            })
            toast.success("Descrição atualizada.")
        } catch (error) {
            if (error instanceof TaskConflictError) {
                versionConflict.current = true;
                try {
                    const latestTask = await getTask(projectId, task.id)
                    setTaskConflict(latestTask)
                    onTaskUpdated(latestTask)
                    setSavedDescription(latestTask.description ?? "")
                    setDescriptionBaseUpdatedAt(latestTask.updatedAt.toISOString())
                    setForm((current) => ({
                        ...current,
                        description: latestTask.description ?? "",
                    }))
                    setHasDescriptionDraft(true)
                    setIsStaleDescriptionDraft(true)
                    setIsEditingDescription(false)
                    toast.error("A descrição foi atualizada em outro lugar. O rascunho foi mantido para revisão.")
                } catch {
                    toast.error("A tarefa mudou no servidor, mas não foi possível recarregar a versão atual. O rascunho foi mantido.")
                }
            } else {
                toast.error(error instanceof Error ? error.message : "Não foi possível salvar a descrição.")
            }
        } finally {
            setSavingDescription(false)
        }
    }

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!form.title.trim()) return;
        const descriptionForSubmit = !task && isEditingDescription
            ? descriptionDraft.trim()
            : form.description;
        if (!task) {
            const descriptionResult = createTaskSchemaForPlan(plan)
                .shape.description.safeParse(descriptionForSubmit || null);
            if (!descriptionResult.success) {
                toast.error(descriptionResult.error.issues[0]?.message ?? "A descrição excede o limite do seu plano.");
                return;
            }
        }
        if (task) {
            await new Promise((resolve) => setTimeout(resolve, 275));
            await autosaveQueue.current;
            if (autosaveFailures.current.size > 0) {
                toast.error("Uma ou mais alterações ainda não foram salvas. Tente novamente antes de fechar.");
                return;
            }
            if (!(await persistTitle(form.title.trim()))) return;
            onClose();
            return;
        }
        const succeeded = await onSubmit({
            ...form,
            title: form.title.trim(),
            description: task ? descriptionForSubmit : descriptionForSubmit.trim(),
        })
        if (!task && succeeded) {
            removeDescriptionDraft()
            setHasDescriptionDraft(false)
        }
    }
    async function handleComment(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault(); if (!task || !comment.trim()) return;
        setSending(true);
        try {
            const created = await createTaskComment(projectId, task.id, comment)
            queryClient.setQueryData<TaskComment[]>(
                taskCommentsQueryKey(projectId, task.id, userId ?? null),
                (items = []) => items.some((item) => item.id === created.id) ? items : [...items, created],
            )
            removeCommentDraft()
            setComment("")
            setHasCommentDraft(false)
        }
        catch { toast.error("Não foi possível enviar o comentário."); }
        finally { setSending(false); }
    }
    async function saveComment(commentId: string) {
        if (!task || !editingText.trim()) return;
        try {
            const updated = await updateTaskComment(projectId, task.id, commentId, editingText);
            queryClient.setQueryData<TaskComment[]>(
                taskCommentsQueryKey(projectId, task.id, userId ?? null),
                (items = []) => items.map((item) => item.id === commentId ? updated : item),
            )
            setEditingCommentId(null);
            setEditingText("");
            toast.success("Comentário atualizado.");
        } catch {
            toast.error("Não foi possível editar o comentário.");
        }
    }
    async function removeComment(commentId: string) {
        if (!task) return;
        setIsDeletingComment(true);
        try {
            await deleteTaskComment(projectId, task.id, commentId);
            queryClient.setQueryData<TaskComment[]>(
                taskCommentsQueryKey(projectId, task.id, userId ?? null),
                (items = []) => items.filter((item) => item.id !== commentId),
            )
            setEditingCommentId(null);
            setCommentToDelete(null);
            toast.success("Coment\u00e1rio exclu\u00eddo.");
        } catch {
            toast.error("N\u00e3o foi poss\u00edvel excluir o comentário.");
        } finally {
            setIsDeletingComment(false);
        }
    }
    async function handleDelete() {
        if (!onDelete || !task) return;
        setIsDeleting(true);
        try { await onDelete(); } finally { setIsDeleting(false); setConfirmTaskDelete(false); }
    }

    async function toggleTaskLabel(label: ProjectLabel) {
        if (!task || updatingLabelId) return

        setUpdatingLabelId(label.id)
        try {
            const isAssigned = task.labels.some((item) => item.id === label.id)
            const labels = isAssigned
                ? await removeTaskLabel(projectId, task.id, label.id)
                : await addTaskLabel(projectId, task.id, label.id)
            onTaskUpdated({ ...task, labels })
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível atualizar as etiquetas da tarefa.")
        } finally {
            setUpdatingLabelId(null)
        }
    }

    async function toggleAssignee(userId: string) {
        if (!task || updatingAssigneeId) return;
        setUpdatingAssigneeId(userId);
        const currentIds = task.assignees.map((assignee) => assignee.id);
        const assignedUserIds = currentIds.includes(userId)
            ? currentIds.filter((id) => id !== userId)
            : [...currentIds, userId];
        try {
            const updatedTask = await updateTaskWithVersion({ assignedUserIds });
            setDescriptionBaseUpdatedAt(updatedTask.updatedAt.toISOString());
            onTaskUpdated(updatedTask);
        } catch (error) {
            void handleTaskConflict(error);
            toast.error(error instanceof Error ? error.message : "Não foi possível atualizar os responsáveis.");
        } finally {
            setUpdatingAssigneeId(null);
        }
    }

    function autosaveField(field: "status" | "priority" | "dueDate", value: string | Date | null) {
        if (!task) return;
        const timer = autosaveTimers.current[field];
        if (timer) clearTimeout(timer);
        autosaveTimers.current[field] = setTimeout(() => {
            autosaveTimers.current[field] = undefined;
            pendingAutosaveFields.current.add(field);
            void updateTaskWithVersion({ [field]: value } as Omit<UpdateTaskInput, "expectedUpdatedAt">).then((updatedTask) => {
                pendingAutosaveFields.current.delete(field);
                autosaveFailures.current.delete(field);
                if (!hasDescriptionDraft && !isEditingDescription) setDescriptionBaseUpdatedAt(updatedTask.updatedAt.toISOString());
                onTaskUpdated(updatedTask);
            }).catch((error: unknown) => {
                pendingAutosaveFields.current.delete(field);
                autosaveFailures.current.add(field);
                void handleTaskConflict(error);
                toast.error(error instanceof Error ? error.message : "N\u00e3o foi poss\u00edvel salvar a altera\u00e7\u00e3o.");
            });
        }, 250);
    }

    async function persistTitle(value: string) {
        if (!task || !value || value === task.title) return true;
        if (titleSave.current?.value === value) return titleSave.current.promise;
        const promise = updateTaskWithVersion({ title: value }).then((updatedTask) => {
            setDescriptionBaseUpdatedAt(updatedTask.updatedAt.toISOString());
            onTaskUpdated(updatedTask);
            return true;
        }).catch((error: unknown) => {
            void handleTaskConflict(error);
            toast.error(error instanceof Error ? error.message : "N\u00e3o foi poss\u00edvel salvar o t\u00edtulo.");
            return false;
        }).finally(() => {
            if (titleSave.current?.value === value) titleSave.current = null;
        });
        titleSave.current = { value, promise };
        return promise;
    }

    function updateTaskWithVersion(data: Omit<UpdateTaskInput, "expectedUpdatedAt">) {
        if (!task) return Promise.reject(new Error("Tarefa não encontrada."));
        const save = autosaveQueue.current.catch(() => undefined).then(() => {
            if (versionConflict.current) throw new TaskConflictError("Carregue as alterações antes de salvar novamente.");
            return updateTask(projectId, task.id, {
                ...data,
                expectedUpdatedAt: taskVersion.current ?? task.updatedAt.toISOString(),
            });
        });
        autosaveQueue.current = save.then((updatedTask) => {
            taskVersion.current = updatedTask.updatedAt.toISOString();
        }, () => undefined);
        return save;
    }

    async function handleTaskConflict(error: unknown) {
        if (!(error instanceof TaskConflictError) || !task) return;
        versionConflict.current = true;
        try {
            const latestTask = await getTask(projectId, task.id);
            setTaskConflict(latestTask);
            onTaskUpdated(latestTask);
        } catch {
            toast.error("A tarefa mudou no servidor. Reabra-a para conferir as alterações.");
        }
    }

    function loadConflictingTask() {
        if (!taskConflict) return;
        for (const timer of Object.values(autosaveTimers.current)) {
            if (timer) clearTimeout(timer);
        }
        autosaveTimers.current = {};
        taskVersion.current = taskConflict.updatedAt.toISOString();
        versionConflict.current = false;
        autosaveFailures.current.clear();
        pendingAutosaveFields.current.clear();
        setForm({ title: taskConflict.title, description: taskConflict.description ?? "", status: taskConflict.status, priority: taskConflict.priority, dueDate: taskConflict.dueDate });
        setSavedDescription(taskConflict.description ?? "");
        setDescriptionBaseUpdatedAt(taskConflict.updatedAt.toISOString());
        setDescriptionDraft(taskConflict.description ?? "");
        setIsEditingDescription(false);
        setHasDescriptionDraft(false);
        setIsStaleDescriptionDraft(false);
        removeDescriptionDraft();
        setTaskConflict(null);
        setIsTitleEditing(false);
    }

    async function finishTitleEditing() {
        if (!task) return;
        const title = form.title.trim();
        if (!title || title.length > 500) {
            setForm((current) => ({ ...current, title: task.title }));
            setIsTitleEditing(false);
            return;
        }
        const saved = await persistTitle(title);
        if (!saved) setForm((current) => ({ ...current, title: task.title }));
        setIsTitleEditing(false);
    }

    function requestClose() {
        const titleChanged = isEditing
            ? isTitleEditing && Boolean(task && form.title.trim() !== task.title)
            : Boolean(
                form.title.trim() ||
                form.description.trim() ||
                form.status !== (initialColumnId || columns[0]?.id || "todo") ||
                form.priority !== initialForm.priority ||
                form.dueDate,
            );
        if (titleChanged && !window.confirm("Há alterações não salvas. Deseja descartá-las?")) return;
        onClose();
    }

    return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-sm sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
        <div role="dialog" aria-modal="true" aria-labelledby="task-modal-title" className="flex h-[min(100%,820px)] max-h-[88dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl md:h-auto">
            <header className="flex shrink-0 items-center justify-between border-b border-border px-5 py-3 sm:px-7">
                {isEditing ? <Select id="task-status" aria-label="Coluna da tarefa" value={form.status} onValueChange={(status) => { setForm((v) => ({ ...v, status })); autosaveField("status", status); }} options={columns.map((column) => ({ value: column.id, label: column.name }))} size="sm" className="max-w-[65%]" /> : <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground">Nova tarefa</span>}
                <div className="flex items-center gap-1">
                    {isEditing && onDelete && <button type="button" onClick={() => setConfirmTaskDelete(true)} aria-label="Excluir tarefa" title="Excluir tarefa" className="rounded-lg p-2 text-muted-foreground transition hover:bg-danger/10 hover:text-danger"><Trash2 size={17}/></button>}
                    <button type="button" onClick={requestClose} aria-label="Fechar modal" className="rounded-lg p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground"><X size={18}/></button>
                </div>
            </header>
            <div role="tablist" aria-label="Conteúdo da tarefa" className="grid shrink-0 grid-cols-2 border-b border-border md:hidden">
                <button id="task-details-tab" type="button" role="tab" aria-controls="task-details-panel" aria-selected={mobileTab === "details"} onClick={() => setMobileTab("details")} className={`min-h-11 border-b-2 px-3 text-sm font-medium ${mobileTab === "details" ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>Detalhes</button>
                <button id="task-comments-tab" type="button" role="tab" aria-controls="task-comments-panel" aria-selected={mobileTab === "comments"} onClick={() => setMobileTab("comments")} className={`min-h-11 border-b-2 px-3 text-sm font-medium ${mobileTab === "comments" ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>Comentários</button>
            </div>
            <div className="grid min-h-0 flex-1 md:grid-cols-[1.2fr_0.88fr]">
                {(!isMobileViewport || mobileTab === "details") && <form id="task-details-panel" role="tabpanel" aria-labelledby="task-details-tab" onSubmit={handleSubmit} aria-label="Detalhes da tarefa" className={`min-h-0 flex-col overflow-y-auto p-4 sm:p-7 ${mobileTab === "details" ? "flex" : "hidden"} md:flex`}>
                    <h2 id="task-modal-title" className="sr-only">{task?.title ?? "Nova tarefa"}</h2>
                    {task && createdAtLabel ? (
                        <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <p>
                                {createdActivity?.author?.name
                                    ? `Criada por ${createdActivity.author.name} em ${createdAtLabel}`
                                    : `Criada em ${createdAtLabel}`}
                            </p>
                            {task.completedAt && <p className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-success"><CheckCircle2 size={13} aria-hidden="true" />Esta tarefa foi concluída em {formatCompletedAt(task.completedAt)}</p>}
                        </div>
                    ) : <div className="mb-5" />}
                    <div className="space-y-2">
                        {task && !isTitleEditing ? (
                            <button id="task-title" type="button" onClick={() => setIsTitleEditing(true)} disabled={Boolean(taskConflict)} className="block w-full break-words rounded-lg border border-transparent px-1 py-1 text-left text-xl font-semibold [overflow-wrap:anywhere] transition hover:border-border hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed">
                                <span className="sr-only">Editar título: </span>{task.title}
                            </button>
                        ) : (
                            <input id="task-title" aria-label={task ? "Editar título da tarefa" : "Título"} autoComplete="off" autoFocus={Boolean(task)} required maxLength={500} value={form.title} onChange={(e) => setForm((v) => ({...v,title:e.target.value}))} onBlur={() => { if (cancelTitleEdit.current) { cancelTitleEdit.current = false; return; } if (task && isTitleEditing) void finishTitleEditing(); }} onKeyDown={(event) => {
                                if (task && event.key === "Enter") { event.preventDefault(); void finishTitleEditing(); }
                                if (task && event.key === "Escape") { event.preventDefault(); cancelTitleEdit.current = true; setForm((current) => ({ ...current, title: task.title })); setIsTitleEditing(false); }
                            }} placeholder="Ex.: Criar página de login" className="w-full rounded-lg border border-input bg-background px-3.5 py-3 text-base font-medium outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"/>
                        )}
                    </div>
                    {taskConflict && <div role="alert" className="mt-3 flex flex-col gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-foreground sm:flex-row sm:items-center sm:justify-between">
                        <span>Outra pessoa alterou esta tarefa. Suas mudanças locais foram mantidas, mas ainda não foram salvas.</span>
                        <button type="button" onClick={loadConflictingTask} className="shrink-0 rounded-md border border-border px-2.5 py-1.5 font-medium hover:bg-secondary">Carregar alterações</button>
                    </div>}
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-y border-border py-3">
                        <Select id="task-priority" aria-label="Prioridade" leadingIcon={<Flag size={14} className="shrink-0 text-muted-foreground"/>} value={form.priority} onValueChange={(value) => { const priority = value as TaskFormData["priority"]; setForm((v) => ({...v,priority})); autosaveField("priority", priority); }} options={[{ value: "low", label: "Baixa" }, { value: "medium", label: "Média" }, { value: "high", label: "Alta" }]} size="sm" className="max-w-[12rem]" />
                        <div className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-border bg-background/60 px-2 py-1.5"><CalendarDays size={14} className="shrink-0 text-muted-foreground"/><DatePicker id="task-due-date" autoComplete="off" selected={form.dueDate} onChange={(date: Date | null) => { setForm((v) => ({...v,dueDate:date})); autosaveField("dueDate", date); }} dateFormat="dd/MM/yyyy" placeholderText="Datas" className="w-[6.5rem] min-w-0 bg-transparent text-xs outline-none placeholder:text-muted-foreground"/><button type="button" aria-label="Remover data de entrega" onClick={() => { setForm((v) => ({...v,dueDate:null})); autosaveField("dueDate", null); }} disabled={!form.dueDate} className="rounded px-1 text-xs text-muted-foreground hover:text-primary disabled:hidden">Limpar</button></div>
                    <section className="mt-0 flex flex-wrap items-center gap-2 py-1">
                        {isEditing && <>
                            {projectLabels.length > 0 && <button ref={labelPickerTriggerRef} data-label-picker type="button" aria-label="Etiquetas" aria-expanded={isLabelPickerOpen} onClick={() => setIsLabelPickerOpen((current) => !current)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Tag size={14} className="text-muted-foreground"/>Etiquetas{assignedLabels.length > 0 && <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px]">{assignedLabels.length}</span>}<ChevronDown size={13} className={`text-muted-foreground transition-transform ${isLabelPickerOpen ? "rotate-180" : ""}`}/></button>}
                            {assignedLabels.map((label) => <ProjectLabelBadge key={label.id} label={label}/>)}
                            {isLabelPickerOpen && labelPickerPosition && typeof document !== "undefined" && createPortal(
                                <div data-label-picker role="group" aria-label="Etiquetas disponíveis para a tarefa" style={{ position: "fixed", top: labelPickerPosition.top, left: labelPickerPosition.left, width: labelPickerPosition.width, maxHeight: labelPickerPosition.maxHeight }} className="z-[120] space-y-1 overflow-y-auto rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-xl">
                                    <label className="flex h-9 items-center gap-2 rounded-md border border-input bg-background px-2.5 text-muted-foreground focus-within:border-primary"><Search size={14}/><input autoFocus type="search" aria-label="Buscar etiquetas" placeholder="Buscar etiqueta" value={labelSearch} onChange={(event) => setLabelSearch(event.target.value)} className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"/></label>
                                    {matchingLabels.map((label) => {
                                        const isAssigned = assignedLabels.some((item) => item.id === label.id)
                                        return <button key={label.id} type="button" role="checkbox" aria-checked={isAssigned} onClick={() => void toggleTaskLabel(label)} disabled={updatingLabelId !== null} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-secondary disabled:cursor-wait disabled:opacity-60">
                                            <span aria-hidden="true" className={`grid size-4 place-items-center rounded border ${isAssigned ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>{isAssigned && <Check size={11}/>}</span>
                                            <ProjectLabelBadge label={label}/>
                                            {updatingLabelId === label.id && <LoaderCircle size={13} className="ml-auto animate-spin"/>}
                                        </button>
                                    })}
                                    {matchingLabels.length === 0 && <p className="px-2 py-3 text-xs text-muted-foreground">Nenhuma etiqueta encontrada.</p>}
                                </div>, document.body,
                            )}
                        </>}
                    </section>
                    <section className="mt-0 flex flex-wrap items-center gap-2 py-1">
                        {isEditing ? <>
                            <div className="flex items-center justify-between gap-3">
                                <h3 className="flex shrink-0 items-center gap-2 text-xs font-medium text-muted-foreground"><UserRound size={14}/>Responsáveis</h3>
                                <div className="flex min-w-0 items-center gap-2">
                                {currentAssignees.length > 0 && <div className="flex -space-x-2">{currentAssignees.slice(0, 5).map((assignee) => <span key={assignee.id} title={assignee.name} className="rounded-full ring-2 ring-card"><UserAvatar name={assignee.name} image={assignee.image} className="size-7 rounded-full text-[9px]" /></span>)}{currentAssignees.length > 5 && <span className="grid size-7 place-items-center rounded-full bg-secondary text-[10px] ring-2 ring-card">+{currentAssignees.length - 5}</span>}</div>}
                <button ref={assigneePickerTriggerRef} data-assignee-picker type="button" aria-label="Adicionar ou remover responsáveis" aria-expanded={isAssigneePickerOpen} onClick={() => setIsAssigneePickerOpen((open) => !open)} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-secondary"><UserRound size={14} className="text-muted-foreground"/>Atribuir<Plus size={13} className="text-muted-foreground"/></button>
                                </div>
                                {isAssigneePickerOpen && assigneePickerPosition && typeof document !== "undefined" && createPortal(<div data-assignee-picker style={{ position: "fixed", top: assigneePickerPosition.top, left: assigneePickerPosition.left, width: assigneePickerPosition.width, maxHeight: assigneePickerPosition.maxHeight }} className="z-[120] space-y-2 overflow-y-auto rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-xl">
                            {userId && availableAssignees.some((assignee) => assignee.id === userId) && (
                                <button type="button" onClick={() => void toggleAssignee(userId)} disabled={updatingAssigneeId !== null} className="text-xs font-medium text-primary hover:underline disabled:opacity-50">
                                    {currentAssignees.some((assignee) => assignee.id === userId) ? "Remover minha atribuição" : "Atribuir a mim"}
                                </button>
                            )}
                            <label className="flex h-9 items-center gap-2 rounded-md border border-input bg-background px-2.5 text-muted-foreground focus-within:border-primary">
                                <Search size={14} aria-hidden="true" />
                                <input autoFocus type="search" aria-label="Buscar membros do projeto" placeholder="Buscar membro" value={assigneeSearch} onChange={(event) => setAssigneeSearch(event.target.value)} className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground" />
                            </label>
                            <div role="group" aria-label="Membros do projeto" className="max-h-40 space-y-0.5 overflow-y-auto">
                                {matchingAssignees.map((assignee) => {
                                    const assigned = currentAssignees.some((item) => item.id === assignee.id)
                                    return <button key={assignee.id} type="button" role="checkbox" aria-checked={assigned} disabled={updatingAssigneeId !== null} onClick={() => void toggleAssignee(assignee.id)} className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-xs transition hover:bg-secondary disabled:opacity-60 ${assigned ? "bg-secondary/60" : ""}`}>
                                        <span aria-hidden="true" className={`grid size-4 shrink-0 place-items-center rounded border ${assigned ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>{assigned && <Check size={10} />}</span>
                                        <UserAvatar name={assignee.name} image={assignee.image} className="size-6 rounded-full text-[9px]" />
                                        <span className="min-w-0 flex-1 truncate">{assignee.name}</span>
                                        {updatingAssigneeId === assignee.id && <LoaderCircle size={12} className="animate-spin" />}
                                    </button>
                                })}
                                {matchingAssignees.length === 0 && <p className="px-2 py-3 text-xs text-muted-foreground">Nenhum membro encontrado.</p>}
                            </div></div>, document.body)}
                            </div>
                        </> : <p className="text-xs text-muted-foreground">Crie a tarefa antes de atribuir responsáveis.</p>}
                    </section>
                    </div>
                    <section className="mt-6 space-y-3">
                        <div className="flex items-center justify-between gap-3">
                            <h3 className="flex items-center gap-2 text-sm font-semibold"><Activity size={16}/>Descrição</h3>
                            {!isEditingDescription && <button type="button" onClick={() => startDescriptionEdit()} className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"><Pencil size={13}/>{savedDescription.trim() ? "Editar" : "Adicionar descrição"}</button>}
                        </div>
                        {isEditingDescription ? <>
                            <textarea id="task-description" rows={5} maxLength={descriptionDraft.length <= descriptionLimit ? descriptionLimit : undefined} value={descriptionDraft} onChange={(event) => changeDescriptionDraft(event.target.value)} placeholder="Adicione uma descrição mais detalhada..." className="w-full resize-y rounded-lg border border-input bg-background px-3.5 py-3 text-sm outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-2 focus:ring-primary/20"/>
                            <p className={`text-right text-xs ${descriptionDraft.length > descriptionLimit ? "text-warning" : "text-muted-foreground"}`}>{descriptionDraft.length.toLocaleString("pt-BR")} / {descriptionLimit.toLocaleString("pt-BR")}</p>
                            {isEditing && savedDescription.length > descriptionLimit && <p className="text-xs text-warning">Esta descrição salva excede o limite do seu plano. Reduza-a para atualizá-la; os demais campos podem ser salvos normalmente.</p>}
                            <div className="flex justify-end gap-2">
                                <button type="button" onClick={discardDescriptionEdit} disabled={savingDescription} className="rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-secondary disabled:opacity-50">Cancelar</button>
                                <button type="button" onClick={() => void saveDescription()} disabled={savingDescription || descriptionDraft.trim() === savedDescription.trim()} className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50">{savingDescription && <LoaderCircle size={14} className="animate-spin"/>}Salvar descrição</button>
                            </div>
                        </> : <>
                            {savedDescription.trim()
                                ? <p className="whitespace-pre-wrap break-words text-sm leading-6 text-card-foreground">{savedDescription}</p>
                                : <p className="rounded-lg border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">Sem descrição. Adicione uma para dar mais contexto à tarefa.</p>}
                            {hasDescriptionDraft && <div role="status" className="flex flex-col gap-2 rounded-lg border border-warning/30 bg-warning/5 p-3 sm:flex-row sm:items-center sm:justify-between">
                                <p className="text-xs text-muted-foreground">{isStaleDescriptionDraft ? "O rascunho é baseado em uma descrição anterior. Ele não foi aplicado porque a descrição salva mudou." : "Há uma descrição não enviada salva como rascunho local."}</p>
                                <div className="flex shrink-0 gap-2">
                                    <button type="button" onClick={() => startDescriptionEdit(true)} className="text-xs font-semibold text-primary hover:underline">{isStaleDescriptionDraft ? "Revisar rascunho" : "Continuar edição"}</button>
                                    <button type="button" onClick={discardDescriptionEdit} className="text-xs font-medium text-muted-foreground hover:text-foreground">Descartar</button>
                                </div>
                            </div>}
                            {isEditing && savedDescription.length > descriptionLimit && <p className="text-xs text-warning">A descrição salva excede o limite do seu plano. Você pode atualizar os demais campos sem alterá-la.</p>}
                        </>}
                    </section>
                    <div className="mt-5 flex items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground"><Paperclip size={14}/><span className="font-medium text-foreground">Anexos</span><span>Em breve</span></div>
                    {!isEditing && <div className="mt-7 flex justify-end border-t border-border pt-5"><button type="submit" disabled={!form.title.trim() || updatingLabelId !== null} className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50">Criar tarefa</button></div>}
                </form>}
                {(!isMobileViewport || mobileTab === "comments") && <aside id="task-comments-panel" role="tabpanel" aria-labelledby="task-comments-tab" aria-label="Comentários e atividade" className={`min-h-0 min-w-0 flex-col border-t border-border bg-background/40 md:border-l md:border-t-0 ${mobileTab === "comments" ? "flex" : "hidden"} md:flex`}>
                    <div className="flex items-center gap-2 border-b border-border px-5 py-4 text-sm font-semibold"><MessageSquare size={17}/>Comentários e atividade</div>
                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                        {isEditing
                            ? loadingComments && loadingActivities && timelineEntries.length === 0
                                ? <p className="text-sm text-muted-foreground">Carregando comentários e atividades...</p>
                                : timelineEntries.length > 0
                                    ? timelineEntries.map((entry) => {
                                        if (entry.kind === "comment") {
                                            const item = entry.item
                                            const authorName = item.author?.name ?? "Usuário"
                                            return <article key={`comment-${item.id}`} className="flex gap-3">
                                                <UserAvatar name={authorName} image={item.author?.image} className="size-8 rounded-full text-xs"/>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <p className="text-sm">
                                                            <span className="font-semibold">{authorName}</span>
                                                            <time dateTime={item.createdAt.toISOString()} className="ml-2 text-xs text-muted-foreground">{formatTimelineDate(item.createdAt)}</time>
                                                        </p>
                                                        {item.userId === session?.user.id && editingCommentId !== item.id && <button type="button" onClick={() => { setEditingCommentId(item.id); setEditingText(item.content); }} aria-label="Editar comentário" className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"><Pencil size={14}/></button>}
                                                    </div>
                                                    {editingCommentId === item.id
                                                        ? <div className="mt-2">
                                                            <textarea autoFocus rows={3} maxLength={2000} value={editingText} onChange={(event) => setEditingText(event.target.value)} className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary"/>
                                                            <div className="mt-2 flex justify-end gap-2">
                                                                <button type="button" onClick={() => setCommentToDelete(item)} className="mr-auto inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-danger hover:bg-danger/10"><Trash2 size={13}/>Excluir</button>
                                                                <button type="button" onClick={() => setEditingCommentId(null)} className="rounded-md border border-border px-2.5 py-1.5 text-xs">Cancelar</button>
                                                                <button type="button" onClick={() => saveComment(item.id)} disabled={!editingText.trim()} className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"><Check size={13}/>Salvar</button>
                                                            </div>
                                                        </div>
                                                        : <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-card-foreground">{item.content}</p>}
                                                </div>
                                            </article>
                                        }

                                        const activity = entry.item
                                        const authorName = activity.author?.name ?? "Usuário"
                                        const descriptionChanges = activity.changes.filter((change) => change.field === "description")
                                        return <article key={`activity-${activity.id}`} className="flex gap-3">
                                            <div className="relative size-8 shrink-0">
                                                <UserAvatar name={authorName} image={activity.author?.image} className="size-8 rounded-full text-xs"/>
                                                <span aria-hidden="true" className="absolute -bottom-0.5 -right-0.5 grid size-4 place-items-center rounded-full border border-card bg-secondary text-muted-foreground"><Activity size={10}/></span>
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm leading-5"><span className="font-semibold">{authorName}</span> {getActivitySummary(activity)}.</p>
                                                <time dateTime={activity.createdAt.toISOString()} className="mt-1 block text-xs text-muted-foreground">{formatTimelineDate(activity.createdAt)}</time>
                                                {descriptionChanges.map((change, index) => <details key={`${activity.id}-description-${index}`} className="mt-2 rounded-md bg-secondary/60 px-2.5 py-2 text-xs">
                                                    <summary className="cursor-pointer font-medium text-muted-foreground">Ver descrição anterior e atual</summary>
                                                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                                        <div><p className="font-semibold text-muted-foreground">Antes</p><p className="mt-1 max-h-24 overflow-y-auto whitespace-pre-wrap break-words">{change.oldValue ?? "Sem descrição"}</p></div>
                                                        <div><p className="font-semibold text-muted-foreground">Depois</p><p className="mt-1 max-h-24 overflow-y-auto whitespace-pre-wrap break-words">{change.newValue ?? "Sem descrição"}</p></div>
                                                    </div>
                                                </details>)}
                                            </div>
                                        </article>
                                    })
                                    : <p className="text-sm text-muted-foreground">Ainda não há comentários ou atividades. Comece a conversa.</p>
                            : <p className="text-sm text-muted-foreground">Os comentários ficarão disponíveis depois de criar a tarefa.</p>}
                    </div>
                    {isEditing && <form onSubmit={handleComment} className="shrink-0 border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-4">
                        <textarea rows={2} maxLength={2000} value={comment} onChange={(event) => changeCommentDraft(event.target.value)} placeholder="Escrever um comentário..." className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none placeholder:text-muted-foreground focus:border-primary"/>
                        <div className="mt-2 flex justify-between gap-2">
                            {hasCommentDraft && <button type="button" onClick={discardCommentDraft} className="rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground">Descartar rascunho</button>}
                            <button type="submit" disabled={!comment.trim() || sending} className="ml-auto inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-50">{sending ? <LoaderCircle size={15} className="animate-spin"/> : <Send size={15}/>}Comentar</button>
                        </div>
                    </form>}
                </aside>}
            </div>
        </div>
        {confirmTaskDelete && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !isDeleting) setConfirmTaskDelete(false); }}><section role="alertdialog" aria-modal="true" aria-labelledby="delete-task-title" className="w-full max-w-sm rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl"><h2 id="delete-task-title" className="font-semibold">Excluir tarefa?</h2><p className="mt-2 text-sm text-muted-foreground">“{task?.title}” será excluída permanentemente.</p><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={isDeleting} onClick={() => setConfirmTaskDelete(false)} className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-secondary disabled:opacity-50">Cancelar</button><button type="button" disabled={isDeleting} onClick={() => void handleDelete()} className="inline-flex items-center gap-2 rounded-lg bg-danger px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{isDeleting && <LoaderCircle size={15} className="animate-spin"/>}Excluir tarefa</button></div></section></div>}
        {commentToDelete && <div className="fixed inset-0 z-[60] grid place-items-center bg-black/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !isDeletingComment) setCommentToDelete(null); }}><section role="alertdialog" aria-modal="true" aria-labelledby="delete-comment-title" aria-describedby="delete-comment-description" className="w-full max-w-sm rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl"><div className="flex items-start gap-3"><div className="grid size-9 shrink-0 place-items-center rounded-lg bg-danger/10 text-danger"><Trash2 size={17}/></div><div><h2 id="delete-comment-title" className="font-semibold">Excluir comentário?</h2><p id="delete-comment-description" className="mt-1 text-sm text-muted-foreground">Esta ação não pode ser desfeita.</p><p className="mt-3 line-clamp-3 whitespace-pre-wrap rounded-md bg-background/60 px-3 py-2 text-sm">{commentToDelete.content}</p></div></div><div className="mt-5 flex justify-end gap-2"><button type="button" disabled={isDeletingComment} onClick={() => setCommentToDelete(null)} className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-50">Cancelar</button><button type="button" disabled={isDeletingComment} onClick={() => void removeComment(commentToDelete.id)} className="inline-flex items-center gap-2 rounded-lg bg-danger px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{isDeletingComment && <LoaderCircle size={15} className="animate-spin"/>}Excluir comentário</button></div></section></div>}
    </div>
}
