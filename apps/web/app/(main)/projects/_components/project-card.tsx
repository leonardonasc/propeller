"use client";

import Link from "next/link";
import { Archive, ArrowUpRight, Pin, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { setProjectArchived, setProjectPinned } from "../../../src/services/projects-client";

interface ProjectCardProps {
  id: string;
  name: string;
  description: string | null;
  accessRole: "owner" | "member";
  isPinned: boolean;
  archived?: boolean;
  layout?: "list" | "grid";
  selection?: {
    selected: boolean;
    onToggle: () => void;
  };
}

export function ProjectCard({ id, name, description, accessRole, isPinned, archived = false, selection, layout = "grid" }: ProjectCardProps) {
  const router = useRouter();
  const isOwner = accessRole === "owner";

  async function toggleArchive() {
    try {
      await setProjectArchived(id, !archived);
      window.dispatchEvent(new Event("propeller:projects-changed"));
      toast.success(archived ? "Projeto restaurado." : "Projeto arquivado.");
      window.location.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "NÃ£o foi possÃ­vel atualizar o projeto.");
    }
  }
  async function togglePin() {
    try {
      await setProjectPinned(id, !isPinned);
      window.dispatchEvent(new Event("propeller:projects-changed"));
      toast.success(isPinned ? "Projeto desafixado." : "Projeto fixado no topo.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "NÃ£o foi possÃ­vel fixar o projeto.");
    }
  }
  return (
    <article className={`group ${layout === "list" ? "flex items-center gap-4 px-2" : "rounded-lg border bg-card p-3.5"} transition ${layout === "grid" ? "hover:border-primary/40" : "hover:bg-secondary/40"} ${selection?.selected ? "border-primary ring-1 ring-primary/30" : layout === "grid" ? "border-border" : ""}`}>
      {selection && (
        <label className="mb-3 flex w-fit cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
          <input
            type="checkbox"
            checked={selection.selected}
            onChange={selection.onToggle}
            aria-label={`Selecionar projeto ${name}`}
            className="size-4 accent-primary"
          />
          Selecionar
        </label>
      )}
      <Link href={`/projects/${id}`} className={layout === "list" ? "flex min-w-0 flex-1 items-center gap-3 py-2" : "block"}>
        <div className={`flex items-center gap-3 ${layout === "grid" ? "mb-3 justify-between" : "shrink-0"}`}>
          <div className="flex size-7 items-center justify-center rounded-md bg-secondary text-xs font-semibold text-muted-foreground">{name.charAt(0).toUpperCase()}</div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 text-xs ${archived ? "text-danger" : "text-success"}`}>
              <span aria-hidden="true" className={`size-2 rounded-full ${archived ? "bg-danger" : "bg-success"}`} />
              {archived ? "Arquivado" : "Ativo"}
            </span>
            {!isOwner && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">Compartilhado</span>}
            <ArrowUpRight size={16} className="text-muted-foreground transition group-hover:text-primary"/>
          </div>
        </div>
        <span className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-medium transition-colors group-hover:text-primary">{name}</h2>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{description || "Sem descrição para este projeto."}</p>
        </span>
      </Link>
      {isOwner && <div className={`flex items-center justify-end gap-1 ${layout === "grid" ? "mt-3 border-t border-border pt-2" : "shrink-0"}`}>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={togglePin}
            aria-label={isPinned ? `Desafixar projeto ${name}` : `Fixar projeto ${name}`}
            title={isPinned ? "Desafixar projeto" : "Fixar no topo"}
            className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition hover:bg-secondary hover:text-foreground ${isPinned ? "text-primary" : "text-muted-foreground"}`}
          >
            <Pin size={14} />
            {isPinned ? "Fixado" : "Fixar"}
          </button>
        </div>
        <button type="button" onClick={toggleArchive} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground">{archived ? <RotateCcw size={14}/> : <Archive size={14}/>} {archived ? "Restaurar" : "Arquivar"}</button>
      </div>}
    </article>
  );
}
