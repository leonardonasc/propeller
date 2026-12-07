"use client";

import { Check } from "lucide-react";
import { useEffect, useLayoutEffect, useState } from "react";

const themes = [
  { id: "light", label: "White", swatch: "var(--theme-swatch-light)" },
  { id: "graphite", label: "Graphite", swatch: "var(--theme-swatch-graphite)" },
  { id: "night", label: "Midnight", swatch: "var(--theme-swatch-midnight)" },
  { id: "system", label: "Sistema", swatch: "linear-gradient(135deg, var(--theme-swatch-light) 50%, var(--theme-swatch-graphite) 50%)" },
] as const;

type ThemeId = (typeof themes)[number]["id"];
const STORAGE_KEY = "propeller-theme";

function normalizeTheme(value: string | null): ThemeId {
  if (value === "dark") return "graphite";
  return themes.some((option) => option.id === value) ? value as ThemeId : "light";
}

function applyTheme(theme: ThemeId) {
  document.getElementById("main-app")?.setAttribute("data-theme", theme);
  document.cookie = `${STORAGE_KEY}=${theme}; max-age=31536000; path=/; samesite=lax`;
}

export function ThemePicker() {
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>("light");

  useEffect(() => {
    const theme = normalizeTheme(window.localStorage.getItem(STORAGE_KEY));
    setSelectedTheme(theme);
    applyTheme(theme);
    if (window.localStorage.getItem(STORAGE_KEY) === "dark") window.localStorage.setItem(STORAGE_KEY, theme);
  }, []);

  function selectTheme(theme: ThemeId) {
    setSelectedTheme(theme);
    applyTheme(theme);
    window.localStorage.setItem(STORAGE_KEY, theme);
  }

  return (
    <section aria-label="Tema do aplicativo" className="px-3 py-4">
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
              className={`grid size-8 shrink-0 place-items-center rounded-lg border transition hover:-translate-y-0.5 ${isSelected ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/60"}`}
              style={{ background: theme.swatch }}
            >
              {isSelected && <Check size={15} className="text-white drop-shadow" />}
            </button>
          );
        })}
      </div>
      <p className="mt-2 truncate text-xs text-muted-foreground">{themes.find((theme) => theme.id === selectedTheme)?.label}</p>
    </section>
  );
}

export function ThemeInitializer() {
  useLayoutEffect(() => {
    applyTheme(normalizeTheme(window.localStorage.getItem(STORAGE_KEY)));
  }, []);

  return null;
}
