import { cookies } from "next/headers";
import { normalizeTheme } from "../../../components/theme-options";
import { SIDEBAR_COLLAPSED_STORAGE_KEY, THEME_STORAGE_KEY } from "../../../components/preference-keys";
import SettingsPreferences from "./settings-preferences";

export default async function SettingsPage() {
  const cookieStore = await cookies();
  const initialTheme = normalizeTheme(cookieStore.get(THEME_STORAGE_KEY)?.value ?? null);
  const initialSidebarCollapsed = cookieStore.get(SIDEBAR_COLLAPSED_STORAGE_KEY)?.value === "true";

  return <SettingsPreferences initialTheme={initialTheme} initialSidebarCollapsed={initialSidebarCollapsed} />;
}
