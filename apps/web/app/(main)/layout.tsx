import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardSidebar } from "../../components/dashboard-sidebar"
import { ThemeInitializer } from "../../components/theme-picker"
import AppToaster from "../../components/app-toaster"
import { WorkspaceTopbar } from "../../components/workspace-topbar"
import { cookies } from "next/headers";
import { NotificationPolling } from "../../components/notification-query";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function MainLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const initialSidebarCollapsed = cookieStore.get("propeller.sidebar.collapsed")?.value === "true";
  const savedTheme = cookieStore.get("propeller-theme")?.value;
  const initialTheme = savedTheme === "dark"
    ? "graphite"
    : savedTheme && ["light", "graphite", "night", "system"].includes(savedTheme)
      ? savedTheme
      : "light";
  return (
    <div id="main-app" data-theme={initialTheme} className="flex h-dvh gap-2.5 overflow-hidden bg-background p-2.5 text-foreground">
      <ThemeInitializer />
      <NotificationPolling />
      <AppToaster />
      <DashboardSidebar initialCollapsed={initialSidebarCollapsed} />

      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-2 pb-[calc(5.75rem+env(safe-area-inset-bottom))] pt-4 sm:px-4 md:px-5 md:pb-8 md:pt-3 xl:px-7">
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
