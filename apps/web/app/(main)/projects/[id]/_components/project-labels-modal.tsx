"use client"

import { useEffect, useState } from "react"
import { LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import type { ProjectLabel } from "../../../../src/schemas/project-labels"
import {
    createProjectLabel,
    deleteProjectLabel,
    updateProjectLabel,
} from "../../../../src/services/project-labels"
import ProjectLabelBadge, { getReadableTextColor } from "./project-label-badge"

interface ProjectLabelsModalProps {
    open: boolean
    projectId: string
    labels: ProjectLabel[]
    selectedLabelIds: string[]
    canManage: boolean
    isLoading: boolean
    isError: boolean
    onClose: () => void
    onLabelsChanged: (labels: ProjectLabel[]) => void
    onSelectedLabelIdsChange: (labelIds: string[]) => void
    onRetryLabels: () => void
}

const defaultColor = "#3B82F6"

export default function ProjectLabelsModal({
    open,
    projectId,
    labels,
    selectedLabelIds,
    canManage,
    isLoading,
    isError,
    onClose,
    onLabelsChanged,
    onSelectedLabelIdsChange,
    onRetryLabels,
}: ProjectLabelsModalProps) {
    const [activeTab, setActiveTab] = useState<"filter" | "manage">("filter")
    const [name, setName] = useState("")
    const [color, setColor] = useState(defaultColor)
    const [textColor, setTextColor] = useState(() => getReadableTextColor(defaultColor))
    const [isTextColorCustom, setIsTextColorCustom] = useState(false)
    const [editingId, setEditingId] = useState<string | null>(null)
    const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    const [deletingId, setDeletingId] = useState<string | null>(null)

    useEffect(() => {
        if (open && !canManage) setActiveTab("filter")
        if (!open) {
            setActiveTab("filter")
            setName("")
            setColor(defaultColor)
            setTextColor(getReadableTextColor(defaultColor))
            setIsTextColorCustom(false)
            setEditingId(null)
            setPendingDeleteId(null)
        }
    }, [canManage, open])

    if (!open) return null

    function resetForm() {
        setName("")
        setColor(defaultColor)
        setTextColor(getReadableTextColor(defaultColor))
        setIsTextColorCustom(false)
        setEditingId(null)
    }

    function startEditing(label: ProjectLabel) {
        setName(label.name)
        setColor(label.color)
        setTextColor(label.textColor ?? getReadableTextColor(label.color))
        setIsTextColorCustom(label.textColor !== null)
        setEditingId(label.id)
        setPendingDeleteId(null)
    }

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setIsSaving(true)

        try {
            if (editingId) {
                const updated = await updateProjectLabel(projectId, editingId, {
                    name,
                    color,
                    textColor,
                })
                onLabelsChanged(
                    labels.map((label) => label.id === updated.id ? updated : label),
                )
                toast.success("Etiqueta atualizada.")
            } else {
                const created = await createProjectLabel(projectId, {
                    name,
                    color,
                    textColor,
                })
                onLabelsChanged([...labels, created].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")))
                toast.success("Etiqueta criada.")
            }
            resetForm()
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível salvar a etiqueta.")
        } finally {
            setIsSaving(false)
        }
    }

    async function confirmDelete(label: ProjectLabel) {
        setDeletingId(label.id)
        try {
            await deleteProjectLabel(projectId, label.id)
            onLabelsChanged(labels.filter((item) => item.id !== label.id))
            if (editingId === label.id) resetForm()
            setPendingDeleteId(null)
            toast.success("Etiqueta excluída.")
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível excluir a etiqueta.")
        } finally {
            setDeletingId(null)
        }
    }

    return (
        <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !isSaving && !deletingId) onClose()
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="project-labels-title"
                className="flex max-h-[min(85dvh,680px)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
            >
                <header className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
                    <div>
                        <h2 id="project-labels-title" className="text-base font-semibold">Etiquetas</h2>
                        <p className="text-xs text-muted-foreground">Filtre e organize as etiquetas do projeto.</p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Fechar etiquetas"
                        className="rounded-lg p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                    >
                        <X size={18} />
                    </button>
                </header>

                <div className="border-b border-border px-5 sm:px-6">
                    <div role="tablist" aria-label="Etiquetas do projeto" className="flex gap-5">
                        <button type="button" role="tab" id="project-labels-filter-tab" aria-selected={activeTab === "filter"} aria-controls="project-labels-filter-panel" tabIndex={activeTab === "filter" ? 0 : -1} onClick={() => setActiveTab("filter")} className={`relative py-3 text-sm transition ${activeTab === "filter" ? "font-medium text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                            Filtrar
                        </button>
                        {canManage && <button type="button" role="tab" id="project-labels-manage-tab" aria-selected={activeTab === "manage"} aria-controls="project-labels-manage-panel" tabIndex={activeTab === "manage" ? 0 : -1} onClick={() => setActiveTab("manage")} className={`relative py-3 text-sm transition ${activeTab === "manage" ? "font-medium text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                            Gerenciar
                        </button>}
                    </div>
                </div>

                <div className="min-h-0 flex-1">
                <div id="project-labels-filter-panel" role="tabpanel" aria-labelledby="project-labels-filter-tab" hidden={activeTab !== "filter"} className="min-h-0 h-full overflow-y-auto p-5 sm:p-6">
                    {isLoading ? <p role="status" className="py-4 text-sm text-muted-foreground">Carregando etiquetas...</p> : isError && labels.length === 0 ? <div className="space-y-3 py-4"><p role="alert" className="text-sm text-danger">Não foi possível carregar as etiquetas.</p><button type="button" onClick={onRetryLabels} className="text-sm font-medium text-primary hover:underline">Tentar novamente</button></div> : labels.length ? <fieldset className="space-y-1"><legend className="sr-only">Filtrar por etiquetas</legend>{labels.map((label) => {
                        const checked = selectedLabelIds.includes(label.id)
                        return <label key={label.id} className={`flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2.5 text-sm transition ${checked ? "bg-primary/10 text-foreground" : "hover:bg-secondary/70"}`}>
                            <input type="checkbox" checked={checked} onChange={() => onSelectedLabelIdsChange(checked ? selectedLabelIds.filter((id) => id !== label.id) : [...selectedLabelIds, label.id])} className="size-4 shrink-0 accent-primary" />
                            <span aria-hidden="true" className="size-3 shrink-0 rounded-sm border border-black/10" style={{ backgroundColor: label.color }} />
                            <span className="min-w-0 flex-1 truncate">{label.name}</span>
                            {checked && <span className="text-xs font-medium text-primary">Ativa</span>}
                        </label>
                    })}</fieldset> : <p className="py-4 text-sm text-muted-foreground">Este projeto ainda não possui etiquetas.</p>}
                    {selectedLabelIds.length > 0 && <button type="button" onClick={() => onSelectedLabelIdsChange([])} className="mt-4 text-sm font-medium text-muted-foreground transition hover:text-foreground">Limpar filtros</button>}
                </div>
                {canManage && <div id="project-labels-manage-panel" role="tabpanel" aria-labelledby="project-labels-manage-tab" hidden={activeTab !== "manage"} className="min-h-0 h-full space-y-5 overflow-y-auto p-5 sm:p-6">
                    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
                        <label htmlFor="project-label-name" className="block text-sm font-medium">
                            {editingId ? "Editar etiqueta" : "Nova etiqueta"}
                        </label>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                            <input
                                id="project-label-name"
                                value={name}
                                onChange={(event) => setName(event.target.value)}
                                maxLength={40}
                                required
                                placeholder="Ex.: Prioridade do projeto"
                                className="min-w-0 flex-1 rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                            />
                            <label className="inline-flex shrink-0 items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 py-2 text-xs font-medium">
                                <span>Fundo</span>
                                <input
                                    type="color"
                                    aria-label="Cor da etiqueta"
                                    value={color}
                                    onChange={(event) => {
                                        const nextColor = event.target.value
                                        setColor(nextColor)
                                        if (!isTextColorCustom) {
                                            setTextColor(getReadableTextColor(nextColor))
                                        }
                                    }}
                                    className="size-7 cursor-pointer rounded border-0 bg-transparent p-0"
                                />
                            </label>
                            <label className="inline-flex shrink-0 items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 py-2 text-xs font-medium">
                                <span>Texto</span>
                                <input
                                    type="color"
                                    aria-label="Cor do texto da etiqueta"
                                    value={textColor}
                                    onChange={(event) => {
                                        setTextColor(event.target.value)
                                        setIsTextColorCustom(true)
                                    }}
                                    className="size-7 cursor-pointer rounded border-0 bg-transparent p-0"
                                />
                            </label>
                            <button
                                type="submit"
                                disabled={isSaving || !name.trim()}
                                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isSaving ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />}
                                {editingId ? "Salvar" : "Criar"}
                            </button>
                        </div>
                        {isTextColorCustom && (
                            <button
                                type="button"
                                onClick={() => {
                                    setTextColor(getReadableTextColor(color))
                                    setIsTextColorCustom(false)
                                }}
                                className="text-xs font-medium text-muted-foreground hover:text-foreground"
                            >
                                Usar contraste automático
                            </button>
                        )}
                        {editingId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                className="text-xs font-medium text-muted-foreground hover:text-foreground"
                            >
                                Cancelar edição
                            </button>
                        )}
                    </form>

                    <div className="space-y-2 border-t border-border pt-4">
                        <h3 className="text-sm font-medium text-foreground">
                            Etiquetas existentes ({labels.length})
                        </h3>
                        {labels.length === 0 ? (
                            <p className="rounded-lg border border-dashed border-border px-3 py-5 text-center text-sm text-muted-foreground">
                                Ainda não há etiquetas neste projeto.
                            </p>
                        ) : (
                            <ul className="space-y-1">
                                {labels.map((label) => (
                                    <li key={label.id} className="flex min-w-0 items-center gap-2 rounded-md px-2 py-1.5 transition hover:bg-secondary/60">
                                        <ProjectLabelBadge label={label} />
                                        {pendingDeleteId === label.id ? (
                                            <div className="ml-auto flex shrink-0 items-center gap-2 text-xs">
                                                <span className="hidden text-muted-foreground sm:inline">Remover das tarefas?</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setPendingDeleteId(null)}
                                                    className="font-medium text-muted-foreground hover:text-foreground"
                                                >
                                                    Não
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => void confirmDelete(label)}
                                                    disabled={deletingId === label.id}
                                                    className="font-semibold text-danger disabled:opacity-50"
                                                >
                                                    {deletingId === label.id ? "Removendo…" : "Excluir"}
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="ml-auto flex shrink-0 items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => startEditing(label)}
                                                    aria-label={`Editar etiqueta ${label.name}`}
                                                    className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
                                                >
                                                    <Pencil size={14} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setPendingDeleteId(label.id)}
                                                    aria-label={`Excluir etiqueta ${label.name}`}
                                                    className="rounded-md p-1.5 text-muted-foreground hover:bg-danger/10 hover:text-danger"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </div>}
                </div>
            </section>
        </div>
    )
}
