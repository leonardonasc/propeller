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
  selection?: {
    selected: boolean;
    onToggle: () => void;
  };
}

export function ProjectCard({ id, name, description, accessRole, isPinned, archived = false, selection }: ProjectCardProps) {
  const router = useRouter();
  const isOwner = accessRole === "owner";

  async function toggleArchive() {
    try {
      await setProjectArchived(id, !archived);
      window.dispatchEvent(new Event("propeller:projects-changed"));
      toast.success(archived ? "Projeto restaurado." : "Projeto arquivado.");
      window.location.reload();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar o projeto.");
    }
  }
  async function togglePin() {
    try {
      await setProjectPinned(id, !isPinned);
      toast.success(isPinned ? "Projeto desafixado." : "Projeto fixado no topo.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível fixar o projeto.");
    }
  }
  return (
    <article className={`group rounded-xl border bg-card p-4 transition duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-xl hover:shadow-black/10 ${selection?.selected ? "border-primary ring-1 ring-primary/30" : "border-border"}`}>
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
      <Link href={`/projects/${id}`} className="block">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">{name.charAt(0).toUpperCase()}</div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 text-xs ${archived ? "text-danger" : "text-success"}`}>
              <span aria-hidden="true" className={`size-2 rounded-full ${archived ? "bg-danger" : "bg-success"}`} />
              {archived ? "Arquivado" : "Ativo"}
            </span>
            {!isOwner && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">Compartilhado</span>}
            <ArrowUpRight size={16} className="text-muted-foreground transition group-hover:text-primary"/>
          </div>
        </div>
        <h2 className="text-sm font-semibold transition-colors group-hover:text-primary">{name}</h2>
        <p className="mt-1.5 line-clamp-2 min-h-10 text-[13px] leading-5 text-muted-foreground">{description || "Sem descrição para este projeto."}</p>
      </Link>
      {isOwner && <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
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
