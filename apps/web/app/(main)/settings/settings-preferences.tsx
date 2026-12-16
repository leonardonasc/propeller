"use client";

import { useLayoutEffect, useState } from "react";
import { LayoutGrid, List, PanelLeft, Sun } from "lucide-react";
import { ThemePicker } from "../../../components/theme-picker";
import type { ThemeId } from "../../../components/theme-options";
import { PROJECT_LAYOUT_STORAGE_KEY, SIDEBAR_COLLAPSED_STORAGE_KEY } from "../../../components/preference-keys";
import { Switch } from "../_components/switch";

export default function SettingsPreferences({
  initialTheme,
  initialSidebarCollapsed,
  section = "all",
}: {
  initialTheme: ThemeId;
  initialSidebarCollapsed: boolean;
  section?: "general" | "appearance" | "all";
}) {
  const [projectLayout, setProjectLayout] = useState<"list" | "grid">("list");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(initialSidebarCollapsed);

  useLayoutEffect(() => {
    const savedLayout = window.localStorage.getItem(PROJECT_LAYOUT_STORAGE_KEY);
    if (savedLayout === "list" || savedLayout === "grid") setProjectLayout(savedLayout);

    const savedSidebar = window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY);
    if (savedSidebar === "true" || savedSidebar === "false") setSidebarCollapsed(savedSidebar === "true");

    const syncSidebar = (event: Event) => {
      const collapsed = (event as CustomEvent<boolean>).detail;
      if (typeof collapsed === "boolean") setSidebarCollapsed(collapsed);
    };
    window.addEventListener("propeller:sidebar-preference", syncSidebar);
    return () => window.removeEventListener("propeller:sidebar-preference", syncSidebar);
  }, []);

  function selectProjectLayout(layout: "list" | "grid") {
    setProjectLayout(layout);
    window.localStorage.setItem(PROJECT_LAYOUT_STORAGE_KEY, layout);
  }

  function setSidebarPreference(next: boolean) {
    setSidebarCollapsed(next);
    window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
    document.cookie = `${SIDEBAR_COLLAPSED_STORAGE_KEY}=${next}; max-age=31536000; path=/; samesite=lax`;
    window.dispatchEvent(new CustomEvent("propeller:sidebar-preference", { detail: next }));
  }

  return (
    <div className="w-full space-y-8 pb-10">
      {section === "all" && <header className="border-b border-border pb-6">
        <p className="mb-2 text-xs font-medium text-primary">Conta pessoal</p>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Configurações</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">Ajuste o espaço de trabalho para acompanhar seu jeito de organizar.</p>
      </header>}

      <div className="w-full space-y-10">
          {(section === "general" || section === "all") && <section id="geral" aria-labelledby="settings-general-title" className="scroll-mt-6">
            <div className="border-b border-border pb-4">
              <h2 id="settings-general-title" className="text-lg font-semibold tracking-tight">Geral</h2>
              <p className="mt-1 text-sm text-muted-foreground">Preferências de navegação e organização.</p>
            </div>

            <div className="divide-y divide-border">
              <div className="flex flex-col gap-4 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-secondary text-muted-foreground"><LayoutGrid size={16} /></span>
                  <div>
                    <h3 className="text-sm font-medium">Visualização dos projetos</h3>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">Escolha como abrir sua lista de projetos. A preferência é salva neste dispositivo.</p>
                  </div>
                </div>
                <div role="group" aria-label="Visualização padrão dos projetos" className="flex shrink-0 items-center rounded-md border border-border bg-background p-1">
                  <button type="button" onClick={() => selectProjectLayout("list")} aria-pressed={projectLayout === "list"} className={`inline-flex h-8 items-center gap-2 rounded px-2.5 text-xs transition ${projectLayout === "list" ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}`}><List size={14} />Lista</button>
                  <button type="button" onClick={() => selectProjectLayout("grid")} aria-pressed={projectLayout === "grid"} className={`inline-flex h-8 items-center gap-2 rounded px-2.5 text-xs transition ${projectLayout === "grid" ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}`}><LayoutGrid size={14} />Grade</button>
                </div>
              </div>

              <div className="hidden items-center justify-between gap-4 py-5 md:flex">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-md bg-secondary text-muted-foreground"><PanelLeft size={16} /></span>
                  <div>
                    <h3 className="text-sm font-medium">Iniciar com a barra lateral recolhida</h3>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">Define como a barra lateral será exibida ao acessar o Propeller pelo computador.</p>
                  </div>
                </div>
                <Switch checked={sidebarCollapsed} onCheckedChange={setSidebarPreference} label="Iniciar com a barra lateral recolhida" />
              </div>
            </div>
          </section>}

          {(section === "appearance" || section === "all") && <section id="aparencia" aria-labelledby="settings-appearance-title" className="scroll-mt-6">
            <div className="border-b border-border pb-4">
              <div className="flex items-center gap-2">
                <Sun size={17} className="text-primary" />
                <h2 id="settings-appearance-title" className="text-lg font-semibold tracking-tight">Aparência</h2>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">Escolha uma paleta para as superfícies do aplicativo.</p>
            </div>
            <div className="pt-5">
              <ThemePicker mode="cards" initialTheme={initialTheme} />
            </div>
          </section>}
      </div>
    </div>
  );
}
