"use client";

import { Check } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { normalizeTheme, themes, type ThemeId } from "./theme-options";
import { THEME_STORAGE_KEY } from "./preference-keys";

export function applyTheme(theme: ThemeId) {
  document.getElementById("main-app")?.setAttribute("data-theme", theme);
  document.cookie = `${THEME_STORAGE_KEY}=${theme}; max-age=31536000; path=/; samesite=lax`;
}

function ThemePreview({ themeId }: { themeId: ThemeId }) {
  const theme = themes.find((option) => option.id === themeId)!;
  const previewInk = themeId === "system"
    ? "linear-gradient(135deg, #302d27 49.8%, #ffffff 50%)"
    : themeId === "graphite" || themeId === "night"
      ? "#fff"
      : "#302d27";
  return (
    <div
      aria-hidden="true"
      className="grid h-[104px] grid-cols-[30%_1fr] gap-1.5 overflow-hidden rounded-md border p-2"
      style={{ background: theme.preview.background, borderColor: theme.preview.border }}
    >
      <div className="rounded-sm p-1.5" style={{ background: theme.preview.sidebar }}>
        <span className="mb-2 block h-1 w-7 rounded-full" style={{ background: theme.preview.accent }} />
        <span className="mb-1 block h-1 w-full rounded-full opacity-35" style={{ background: previewInk }} />
        <span className="block h-1 w-3/4 rounded-full opacity-25" style={{ background: previewInk }} />
      </div>
      <div className="flex flex-col gap-1.5 rounded-sm p-1.5">
        <span className="h-1 w-1/2 rounded-full opacity-35" style={{ background: previewInk }} />
        <span className="flex-1 rounded-sm border p-1.5" style={{ background: theme.preview.surface, borderColor: theme.preview.border }}>
          <span className="block h-1 w-3/4 rounded-full opacity-35" style={{ background: previewInk }} />
          <span className="mt-2 block h-1.5 w-1/2 rounded-full" style={{ background: theme.preview.accent }} />
        </span>
      </div>
    </div>
  );
}

export function ThemePicker({
  mode = "compact",
  initialTheme = "light",
}: {
  mode?: "compact" | "cards";
  initialTheme?: ThemeId;
}) {
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>(initialTheme);

  useLayoutEffect(() => {
    const storedValue = window.localStorage.getItem(THEME_STORAGE_KEY);
    const theme = normalizeTheme(storedValue ?? initialTheme);
    setSelectedTheme(theme);
    applyTheme(theme);
    if (storedValue === "dark") window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [initialTheme]);

  function selectTheme(theme: ThemeId) {
    setSelectedTheme(theme);
    applyTheme(theme);
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }

  if (mode === "cards") {
    return (
      <div role="group" aria-label="Escolha um tema" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {themes.map((theme) => {
          const Icon = theme.icon;
          const isSelected = selectedTheme === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => selectTheme(theme.id)}
              aria-pressed={isSelected}
              className={`group rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${isSelected ? "border-primary bg-primary/5" : "border-border bg-card hover:border-primary/45"}`}
            >
              <ThemePreview themeId={theme.id} />
              <span className="mt-3 flex items-center gap-2">
                <Icon size={15} aria-hidden="true" className={isSelected ? "text-primary" : "text-muted-foreground"} />
                <span className="flex-1 text-sm font-medium text-foreground">{theme.label}</span>
                {isSelected && <Check size={16} aria-label="Tema selecionado" className="text-primary" />}
              </span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">{theme.description}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <section aria-label="Tema do aplicativo" className="px-3 py-3">
      <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Aparência</p>
      <div className="flex items-center gap-2">
        {themes.map((theme) => {
          const isSelected = selectedTheme === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              title={theme.label}
              aria-label={`Usar tema ${theme.label}`}
              aria-pressed={isSelected}
              onClick={() => selectTheme(theme.id)}
              className={`grid size-8 shrink-0 place-items-center rounded-md border transition-colors ${isSelected ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/60"}`}
              style={{ background: theme.preview.background }}
            >
              {isSelected && <Check size={15} className={theme.id === "graphite" || theme.id === "night" ? "text-white" : "text-foreground"} />}
            </button>
          );
        })}
      </div>
      <p className="mt-2 truncate text-xs text-muted-foreground">{themes.find((theme) => theme.id === selectedTheme)?.label}</p>
    </section>
  );
}

export function ThemeInitializer({ initialTheme = "light" }: { initialTheme?: ThemeId }) {
  useLayoutEffect(() => {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    const theme = normalizeTheme(storedTheme ?? initialTheme);
    applyTheme(theme);
    if (storedTheme === "dark") window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [initialTheme]);

  return null;
}
