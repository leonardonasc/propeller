"use client"

import { useEffect, useState } from "react"
import { LoaderCircle, Pencil, Plus, Tag, Trash2, X } from "lucide-react"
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
    onClose: () => void
    onLabelsChanged: (labels: ProjectLabel[]) => void
}

const defaultColor = "#3B82F6"

export default function ProjectLabelsModal({
    open,
    projectId,
    labels,
    onClose,
    onLabelsChanged,
}: ProjectLabelsModalProps) {
    const [name, setName] = useState("")
    const [color, setColor] = useState(defaultColor)
    const [textColor, setTextColor] = useState(() => getReadableTextColor(defaultColor))
    const [isTextColorCustom, setIsTextColorCustom] = useState(false)
    const [editingId, setEditingId] = useState<string | null>(null)
    const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    const [deletingId, setDeletingId] = useState<string | null>(null)

    useEffect(() => {
        if (!open) {
            setName("")
            setColor(defaultColor)
            setTextColor(getReadableTextColor(defaultColor))
            setIsTextColorCustom(false)
            setEditingId(null)
            setPendingDeleteId(null)
        }
    }, [open])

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
                    <div className="flex items-center gap-3">
                        <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
                            <Tag size={18} />
                        </span>
                        <div>
                            <h2 id="project-labels-title" className="text-base font-semibold">Etiquetas do projeto</h2>
                            <p className="text-xs text-muted-foreground">Crie cores e nomes para organizar as tarefas.</p>
                        </div>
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

                <div className="min-h-0 space-y-5 overflow-y-auto p-5 sm:p-6">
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
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Etiquetas existentes ({labels.length})
                        </h3>
                        {labels.length === 0 ? (
                            <p className="rounded-lg border border-dashed border-border px-3 py-5 text-center text-sm text-muted-foreground">
                                Ainda não há etiquetas neste projeto.
                            </p>
                        ) : (
                            <ul className="space-y-2">
                                {labels.map((label) => (
                                    <li key={label.id} className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2">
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
                </div>
            </section>
        </div>
    )
}
