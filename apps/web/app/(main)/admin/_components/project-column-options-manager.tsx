"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { API_BASE_PATH } from "../../../src/services/api";
import {
  projectColumnOptionSchema,
  projectColumnOptionsSchema,
  type ProjectColumnOption,
} from "../../../src/schemas/project-column-options";
import { getProjectColumnIcon } from "../../../src/utils/project-column-options";

export function ProjectColumnOptionsManager() {
  const [options, setOptions] = useState<ProjectColumnOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_PATH}/admin/project-column-options`, {
      credentials: "include",
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Não foi possível carregar as opções.");
        return projectColumnOptionsSchema.parse(await response.json());
      })
      .then((result) => {
        if (active) setOptions(result);
      })
      .catch((error: unknown) => {
        if (active) {
          toast.error(error instanceof Error ? error.message : "Não foi possível carregar as opções.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function toggleOption(option: ProjectColumnOption) {
    setSavingId(option.id);
    try {
      const response = await fetch(
        `${API_BASE_PATH}/admin/project-column-options/${encodeURIComponent(option.id)}`,
        {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ enabled: !option.enabled }),
        },
      );
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        const message =
          typeof result === "object" &&
          result !== null &&
          "message" in result &&
          typeof result.message === "string"
            ? result.message
            : "Não foi possível atualizar a opção.";
        throw new Error(message);
      }

      const updated = projectColumnOptionSchema.parse(await response.json());
      setOptions((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
      toast.success(updated.enabled ? "Opção disponibilizada." : "Opção desativada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar a opção.");
    } finally {
      setSavingId(null);
    }
  }

  const icons = options.filter((option) => option.kind === "icon");
  const colors = options.filter((option) => option.kind === "color");

  function renderOption(option: ProjectColumnOption) {
    const OptionIcon = option.kind === "icon" ? getProjectColumnIcon(option.value) : null;
    return (
      <li
        key={option.id}
        className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/50 p-3"
      >
        <div className="flex min-w-0 items-center gap-3">
          {OptionIcon ? (
            <OptionIcon size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          ) : (
            <span
              className="size-5 shrink-0 rounded-full border border-border"
              style={{ backgroundColor: option.value }}
              aria-hidden="true"
            />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{option.label}</p>
            <p className="truncate text-xs text-muted-foreground">{option.value}</p>
          </div>
        </div>
        <button
          type="button"
          aria-pressed={option.enabled}
          disabled={savingId !== null}
          onClick={() => void toggleOption(option)}
          className={`shrink-0 rounded-lg border px-3 py-2 text-xs font-medium transition disabled:opacity-50 ${option.enabled ? "border-success/30 text-success hover:bg-success/10" : "border-border text-muted-foreground hover:bg-secondary"}`}
        >
          {savingId === option.id ? "Salvando…" : option.enabled ? "Disponível" : "Desativada"}
        </button>
      </li>
    );
  }

  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">Opções das colunas</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Defina quais opções predefinidas de ícones e cores podem ser escolhidas nas colunas dos projetos.
          Opções desativadas continuam preservadas nas colunas que já as utilizam.
        </p>
      </div>
      {loading ? (
        <p className="text-sm text-muted-foreground">Carregando opções…</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Ícones</h3>
            <ul className="space-y-2">{icons.map(renderOption)}</ul>
          </section>
          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Cores</h3>
            <ul className="space-y-2">{colors.map(renderOption)}</ul>
          </section>
        </div>
      )}
    </section>
  );
}
