"use client";

import { useEffect, useState, type FormEvent } from "react";
import { FileText, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { API_BASE_PATH } from "../../../src/services/api";
import {
  changelogEntriesSchema,
  changelogEntrySchema,
  type ChangelogDraft,
  type ChangelogEntry,
} from "../../../src/schemas/changelog";

const inputClass =
  "h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary";
const buttonClass =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium transition hover:border-primary/50 hover:bg-secondary disabled:opacity-50";

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_PATH}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const text = await response.text();
    let message = text || `Erro ${response.status}`;
    try {
      const body: unknown = JSON.parse(text);
      if (
        typeof body === "object" &&
        body !== null &&
        "message" in body &&
        typeof body.message === "string"
      ) {
        message = body.message;
      }
    } catch {
      // Keep the response text when it is not JSON.
    }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export function ChangelogManager() {
  const [entries, setEntries] = useState<ChangelogEntry[]>([]);
  const [draft, setDraft] = useState<ChangelogDraft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api<unknown>("/changelog")
      .then((result) => {
        const parsed = changelogEntriesSchema.parse(result);
        if (active) setEntries(parsed);
      })
      .catch(() => {
        if (active) toast.error("Não foi possível carregar o changelog.");
      });
    return () => {
      active = false;
    };
  }, []);

  function startEdit(entry?: ChangelogEntry) {
    setEditingId(entry?.id ?? null);
    setDraft(entry ? { title: entry.title, content: entry.content } : { title: "", content: "" });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const result = await api<unknown>(editingId ? `/changelog/${editingId}` : "/changelog", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(draft),
      });
      const saved = changelogEntrySchema.parse(result);
      setEntries((current) =>
        editingId
          ? current.map((entry) => (entry.id === saved.id ? saved : entry))
          : [saved, ...current],
      );
      setDraft(null);
      setEditingId(null);
      toast.success("Changelog atualizado.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(entry: ChangelogEntry) {
    if (!window.confirm(`Remover a publicação “${entry.title}”?`)) return;
    try {
      await api(`/changelog/${entry.id}`, { method: "DELETE" });
      setEntries((current) => current.filter((item) => item.id !== entry.id));
      toast.success("Publicação removida.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível remover.");
    }
  }

  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Publicações do changelog</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            As publicações ficam visíveis na página pública de novidades.
          </p>
        </div>
        <button type="button" className={buttonClass} onClick={() => startEdit()}>
          <Plus size={16} />
          Nova publicação
        </button>
      </div>

      <div className="space-y-3">
        {entries.map((entry) => (
          <article
            key={entry.id}
            className="flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-4"
          >
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {entry.createdAt.toLocaleDateString("pt-BR")}
              </p>
              <h3 className="mt-1 font-semibold">{entry.title}</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                {entry.content}
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => startEdit(entry)}
                aria-label={`Editar ${entry.title}`}
                className="rounded-lg border border-border p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <Pencil size={15} />
              </button>
              <button
                type="button"
                onClick={() => remove(entry)}
                aria-label={`Excluir ${entry.title}`}
                className="rounded-lg border border-border p-2 text-danger hover:bg-danger/10"
              >
                <Trash2 size={15} />
              </button>
            </div>
          </article>
        ))}
        {entries.length === 0 && (
          <p className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
            Nenhuma publicação ainda.
          </p>
        )}
      </div>

      {draft && (
        <div
          className="fixed inset-0 z-[60] grid place-items-center bg-black/60 p-3"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDraft(null);
          }}
        >
          <form
            onSubmit={save}
            className="w-full max-w-xl space-y-4 rounded-2xl border border-border bg-card p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <FileText size={18} />
                {editingId ? "Editar publicação" : "Nova publicação"}
              </h2>
              <button
                type="button"
                onClick={() => setDraft(null)}
                aria-label="Fechar"
                className="rounded-lg p-2 text-muted-foreground hover:bg-secondary"
              >
                <X size={17} />
              </button>
            </div>
            <label className="block space-y-1.5 text-sm font-medium">
              Título
              <input
                value={draft.title}
                onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                required
                maxLength={120}
                className={inputClass}
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Descrição
              <textarea
                value={draft.content}
                onChange={(event) => setDraft({ ...draft, content: event.target.value })}
                required
                maxLength={10000}
                rows={6}
                className="w-full rounded-lg border border-input bg-background p-3 text-sm outline-none focus:border-primary"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={buttonClass} onClick={() => setDraft(null)}>
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || !draft.title.trim() || !draft.content.trim()}
                className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
              >
                {saving ? "Salvando…" : "Salvar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
