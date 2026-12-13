"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Archive, Check, MoreHorizontal, Pin, RotateCcw } from "lucide-react";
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
  showStatus?: boolean;
  layout?: "list" | "grid";
  selection?: {
    selected: boolean;
    onToggle: () => void;
  };
}

export function ProjectCard({
  id,
  name,
  description,
  accessRole,
  isPinned,
  archived = false,
  showStatus = false,
  selection,
  layout = "grid",
}: ProjectCardProps) {
  const router = useRouter();
  const menuRef = useRef<HTMLDetailsElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<"pin" | "archive" | null>(null);
  const isOwner = accessRole === "owner";

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        if (menuRef.current) menuRef.current.open = false;
        setMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (menuRef.current) menuRef.current.open = false;
      setMenuOpen(false);
      menuRef.current?.querySelector("summary")?.focus();
    };
    document.addEventListener("pointerdown", closeOnPointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnPointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  async function toggleArchive() {
    setPendingAction("archive");
    try {
      await setProjectArchived(id, !archived);
      window.dispatchEvent(new Event("propeller:projects-changed"));
      toast.success(archived ? "Projeto restaurado." : "Projeto arquivado.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar o projeto.");
    } finally {
      setPendingAction(null);
      if (menuRef.current) menuRef.current.open = false;
      setMenuOpen(false);
    }
  }

  async function togglePin() {
    setPendingAction("pin");
    try {
      await setProjectPinned(id, !isPinned);
      window.dispatchEvent(new Event("propeller:projects-changed"));
      toast.success(isPinned ? "Projeto desafixado." : "Projeto fixado no topo.");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível fixar o projeto.");
    } finally {
      setPendingAction(null);
      if (menuRef.current) menuRef.current.open = false;
      setMenuOpen(false);
    }
  }

  const projectContent = layout === "grid" ? (
    <>
      <div className="flex items-center gap-3 pr-8">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-sm font-semibold text-primary">{name.charAt(0).toLocaleUpperCase("pt-BR")}</span>
        {showStatus && <span className={`inline-flex items-center gap-1.5 text-[11px] ${archived ? "text-muted-foreground" : "text-success"}`}>
          <span aria-hidden="true" className={`size-1.5 rounded-full ${archived ? "bg-muted-foreground" : "bg-success"}`} />{archived ? "Arquivado" : "Ativo"}
        </span>}
      </div>
      <span className="mt-2 block min-w-0">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">{name}</span>
          {isPinned && <Pin size={12} aria-label="Fixado" className="shrink-0 fill-current text-primary" />}
        </span>
        <span className="mt-1 block text-xs leading-[1.15rem] text-muted-foreground line-clamp-2">{description || "Sem descrição para este projeto."}</span>
      </span>
    </>
  ) : (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary/10 text-sm font-semibold text-primary">{name.charAt(0).toLocaleUpperCase("pt-BR")}</span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-sm font-medium text-foreground transition-colors group-hover:text-primary">{name}</span>
          {isPinned && <Pin size={12} aria-label="Fixado" className="shrink-0 fill-current text-primary" />}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{description || "Sem descrição para este projeto."}</span>
      </span>
      {showStatus && <span className="hidden w-28 shrink-0 items-center gap-2 text-[11px] text-muted-foreground sm:inline-flex">
        <span aria-hidden="true" className={`size-1.5 rounded-full ${archived ? "bg-muted-foreground" : "bg-success"}`} />
        {archived ? "Arquivado" : "Ativo"}
      </span>}
    </>
  );

  return (
    <article className={`group relative ${layout === "grid" ? "flex flex-col rounded-md border p-3" : "flex min-h-[60px] items-center gap-3 px-2 py-2"} transition-colors ${layout === "grid" ? "bg-card" : "hover:bg-secondary/35"} ${selection?.selected ? "border-primary/50 bg-primary/5 ring-1 ring-primary/20" : layout === "grid" ? "border-border/80 hover:border-primary/40" : ""}`}>
      {selection ? (
        <button
          type="button"
          aria-label={`${selection.selected ? "Desmarcar" : "Selecionar"} projeto ${name}`}
          aria-pressed={selection.selected}
          onClick={selection.onToggle}
          className={`group/card flex min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card ${layout === "grid" ? "h-full flex-1 flex-col" : "flex-1 items-center gap-3 pr-8"}`}
        >
          <span aria-hidden="true" className={`absolute grid size-4 place-items-center rounded-sm transition-colors ${layout === "grid" ? "right-3 top-3" : "right-2 top-1/2 -translate-y-1/2"} ${selection.selected ? "bg-primary text-primary-foreground" : "border border-border bg-card text-transparent group-hover/card:border-primary"}`}>
            {selection.selected && <Check size={11} />}
          </span>
          <span className="contents">{projectContent}</span>
        </button>
      ) : layout === "grid" ? (
        <Link href={`/projects/${id}`} className="group/card flex h-full min-w-0 flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card">
          {projectContent}
        </Link>
      ) : (
        <Link href={`/projects/${id}`} className="group/card flex min-w-0 flex-1 items-center gap-3 pr-8 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
          {projectContent}
        </Link>
      )}

      {isOwner && (
        <details ref={menuRef} onToggle={(event) => setMenuOpen(event.currentTarget.open)} className={`absolute right-2 top-2 z-20 shrink-0 ${selection ? "hidden" : ""}`}>
          <summary aria-label={`Ações de ${name}`} title="Ações do projeto" className="grid size-8 cursor-pointer list-none place-items-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <MoreHorizontal size={16} />
          </summary>
          <div role="group" aria-label={`Ações de ${name}`} className="absolute right-0 top-full z-30 mt-1 w-44 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-xl">
            <button type="button" disabled={pendingAction !== null} onClick={() => void togglePin()} className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-50">
              <Pin size={14} />{pendingAction === "pin" ? "Salvando…" : isPinned ? "Desafixar" : "Fixar no topo"}
            </button>
            <button type="button" disabled={pendingAction !== null} onClick={() => void toggleArchive()} className="flex w-full items-center gap-2 rounded px-2.5 py-2 text-left text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-50">
              {archived ? <RotateCcw size={14} /> : <Archive size={14} />}
              {pendingAction === "archive" ? "Salvando…" : archived ? "Restaurar projeto" : "Arquivar projeto"}
            </button>
          </div>
        </details>
      )}
    </article>
  );
}
