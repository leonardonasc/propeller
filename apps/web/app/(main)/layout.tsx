import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardSidebar } from "../../components/dashboard-sidebar"
import { ThemeInitializer } from "../../components/theme-picker"
import AppToaster from "../../components/app-toaster"
import { WorkspaceTopbar } from "../../components/workspace-topbar"
import { cookies } from "next/headers";
import { NotificationPolling } from "../../components/notification-query";
import { normalizeTheme } from "../../components/theme-options";
import { SIDEBAR_COLLAPSED_STORAGE_KEY, THEME_STORAGE_KEY } from "../../components/preference-keys";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function MainLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const initialSidebarCollapsed = cookieStore.get(SIDEBAR_COLLAPSED_STORAGE_KEY)?.value === "true";
  const savedTheme = cookieStore.get(THEME_STORAGE_KEY)?.value;
  const initialTheme = normalizeTheme(savedTheme ?? null);
  return (
    <div id="main-app" data-theme={initialTheme} className="flex h-dvh min-w-0 overflow-hidden bg-background text-foreground md:gap-1.5 md:p-1.5">
      <ThemeInitializer initialTheme={initialTheme} />
      <NotificationPolling />
      <AppToaster />
      <DashboardSidebar initialCollapsed={initialSidebarCollapsed} />

      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-4 pb-[calc(var(--mobile-nav-height)+var(--mobile-nav-offset)+env(safe-area-inset-bottom)+1rem)] pt-4 md:px-5 md:pb-8 md:pt-3 xl:px-7">
        <div className="mx-auto flex min-h-0 w-full max-w-[1600px] flex-1 flex-col">
          <Suspense fallback={<div aria-hidden="true" className="mb-6 h-12 shrink-0 border-b border-border/80 md:mb-7" />}>
            <WorkspaceTopbar />
          </Suspense>
          <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        </div>
      </main>
    </div>
  )
}
