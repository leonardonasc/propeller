"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { NotificationCenter } from "./notification-center";

const sections: Record<string, string> = {
  "/dashboard": "Visão geral",
  "/projects": "Projetos",
  "/calendar": "Agenda",
  "/profile": "Meu perfil",
  "/admin": "Administração",
};

export function WorkspaceTopbar() {
  const pathname = usePathname();
  const [today, setToday] = useState("");
  const searchParams = useSearchParams();
  const archivedProjects = searchParams.get("archived") === "true";
  const section = Object.entries(sections).find(([href]) => pathname.startsWith(href))?.[1] ?? "Workspace";
  const showBack = pathname !== "/dashboard";
  const backHref = pathname.startsWith("/projects/") || (pathname === "/projects" && archivedProjects) ? "/projects" : "/dashboard";

  useEffect(() => {
    setToday(new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" }).format(new Date()));
  }, []);

  if (pathname.startsWith("/projects/")) return null;

  return <div className="mb-5 flex min-h-10 items-center justify-between gap-3 border-b border-border/70 pb-3 pt-1 md:mb-6">
    <div className="flex min-w-0 items-center gap-2.5">
      {showBack && <Link href={backHref} aria-label="Voltar" title="Voltar" className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"><ArrowLeft size={15}/><span>Voltar</span></Link>}
      <p className="truncate rounded-md bg-secondary/60 px-2.5 py-1.5 text-xs font-medium text-muted-foreground"><span className="text-foreground">Propeller</span><span className="mx-2 text-border">/</span>{section}</p>
    </div>
    <div className="flex shrink-0 items-center gap-2.5"><p className="hidden text-xs text-muted-foreground md:block">{today}</p><div className="rounded-md transition hover:bg-secondary"><NotificationCenter /></div></div>
  </div>;
}
