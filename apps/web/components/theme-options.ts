import { Coffee, Moon, Monitor, Sun } from "lucide-react";

export const themes = [
  {
    id: "light",
    label: "Claro",
    description: "Superfícies claras e neutras",
    icon: Sun,
    preview: { background: "#fafafb", sidebar: "#f7f8fa", surface: "#ffffff", border: "#e2e3e7", accent: "#3158bf" },
  },
  {
    id: "cream",
    label: "Café",
    description: "Papel, madeira e tons de café",
    icon: Coffee,
    preview: { background: "#F5F0E6", sidebar: "#EAE3D5", surface: "#FFFCF5", border: "#D9D0BE", accent: "#79563D" },
  },
  {
    id: "graphite",
    label: "Grafite",
    description: "Escuro e neutro",
    icon: Moon,
    preview: { background: "#0d0e10", sidebar: "#111214", surface: "#18191c", border: "#27282d", accent: "#f1f2f4" },
  },
  {
    id: "night",
    label: "Meia-noite",
    description: "Azul profundo para ambientes escuros",
    icon: Moon,
    preview: { background: "#080d1a", sidebar: "#0d1424", surface: "#111a2b", border: "#1e293b", accent: "#3c65d4" },
  },
  {
    id: "system",
    label: "Sistema",
    description: "Acompanha a aparência do dispositivo",
    icon: Monitor,
    preview: {
      background: "linear-gradient(135deg, #fafafb 49.8%, #0d0e10 50%)",
      sidebar: "linear-gradient(135deg, #f7f8fa 49.8%, #111214 50%)",
      surface: "linear-gradient(135deg, #ffffff 49.8%, #18191c 50%)",
      border: "#c8cbd1",
      accent: "linear-gradient(135deg, #3158bf 49.8%, #f1f2f4 50%)",
    },
  },
] as const;

export type ThemeId = (typeof themes)[number]["id"];

export function normalizeTheme(value: string | null): ThemeId {
  if (value === "dark") return "graphite";
  return themes.some((option) => option.id === value) ? value as ThemeId : "light";
}
