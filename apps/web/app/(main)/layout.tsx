import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardSidebar } from "../../components/dashboard-sidebar"
import { ThemeInitializer } from "../../components/theme-picker"
import AppToaster from "../../components/app-toaster"
import { WorkspaceTopbar } from "../../components/workspace-topbar"

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function MainLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <div id="main-app" className="flex h-dvh gap-2.5 overflow-hidden bg-background p-2.5 text-foreground">
      <ThemeInitializer />
      <AppToaster />
      <DashboardSidebar />

      <main className="mt-14 min-w-0 flex-1 overflow-y-auto px-2 pb-8 pt-4 sm:px-4 md:mt-0 md:px-5 md:pb-8 md:pt-3 xl:px-7">
        <div className="mx-auto w-full max-w-[1600px]">
          <Suspense fallback={<div aria-hidden="true" className="mb-6 h-12 border-b border-border/80 md:mb-7" />}>
            <WorkspaceTopbar />
          </Suspense>
          {children}
        </div>
      </main>
    </div>
  )
}
