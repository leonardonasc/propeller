"use client";

import {
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Crosshair,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldCheck,
  User,
  X,
} from "lucide-react";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRef } from "react";
import { toast } from "sonner";

import { authClient } from "../lib/auth-client";
import Link from "next/link";
import { ThemePicker } from "./theme-picker";
import { API_BASE_PATH } from "../app/src/services/api";
import { UserAvatar } from "./user-avatar";

const navigationItems = [
  {
    label: "Visão geral",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Projetos",
    href: "/projects",
    icon: FolderKanban,
  },
  {
    label: "Calendário",
    href: "/calendar",
    icon: CalendarDays,
  },
  {
    label: "Configurações",
    href: "/settings",
    icon: Settings,
    disabled: true,
  },
];

const otherMenuItems = [
  {
    label: "Meu perfil",
    href: "/profile",
    icon: User
  },
  {
    label: "Roadmap",
    href: "/roadmap",
    icon: Crosshair
  }
]

const SIDEBAR_COLLAPSED_STORAGE_KEY = "propeller.sidebar.collapsed";

export function DashboardSidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const [isOpen, setIsOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [userMenuPosition, setUserMenuPosition] = useState<{ left: number; top: number } | null>(null);
  const userMenuButtonRef = useRef<HTMLButtonElement>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [activeProjectCount, setActiveProjectCount] = useState<number | null>(null);

  const { data: session } = authClient.useSession();
  const userName = session?.user.name ?? "Meu perfil";
  const userPlan = session?.user.plan ?? "free";
  const isAdmin = session?.user.role === "admin";

  useEffect(() => {
    setIsSidebarCollapsed(
      window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "true",
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadCount = async () => {
      try {
        const response = await fetch(`${API_BASE_PATH}/projects/count`, {
          credentials: "include",
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error("Não foi possível carregar a quantidade de projetos.");
        }

        const result: unknown = await response.json();
        if (
          typeof result !== "object" ||
          result === null ||
          !("activeProjectCount" in result) ||
          typeof result.activeProjectCount !== "number" ||
          !Number.isInteger(result.activeProjectCount) ||
          result.activeProjectCount < 0
        ) {
          throw new Error("A resposta da quantidade de projetos é inválida.");
        }

        if (!cancelled) setActiveProjectCount(result.activeProjectCount);
      } catch (error) {
        console.error("Failed to load active project count:", error);
        if (!cancelled) setActiveProjectCount(null);
      }
    };
    void loadCount();
    window.addEventListener("propeller:projects-changed", loadCount);
    window.addEventListener("focus", loadCount);
    return () => {
      cancelled = true;
      window.removeEventListener("propeller:projects-changed", loadCount);
      window.removeEventListener("focus", loadCount);
    };
  }, []);

  const handleLogout = async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);

    try {
      await authClient.signOut();
      router.replace("/login?logout=success");
    } catch (error) {
      console.error("Logout failed:", error);
      setIsLoggingOut(false);
      toast.error("Não foi possível sair. Tente novamente.");
    }
  };

  const handleNavigation = (href: string) => {
    setIsOpen(false);
    router.push(href);
  };

  const toggleSidebar = () => {
    const next = !isSidebarCollapsed;
    window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
    setIsSidebarCollapsed(next);
  };

  const toggleUserMenu = () => {
    if (isUserMenuOpen) {
      setIsUserMenuOpen(false);
      return;
    }
    setIsUserMenuOpen(true);
  };

  useLayoutEffect(() => {
    if (!isUserMenuOpen) {
      setUserMenuPosition(null);
      return;
    }

    const updateUserMenuPosition = () => {
      const rect = userMenuButtonRef.current?.getBoundingClientRect();
      if (!rect) return;

      const width = 224;
      const height = Math.min(320, window.innerHeight - 16);
      const isCollapsedDesktop = isSidebarCollapsed && window.matchMedia("(min-width: 768px)").matches;
      const preferredLeft = isCollapsedDesktop ? rect.right + 8 : rect.left;
      const left = Math.max(8, Math.min(preferredLeft, window.innerWidth - width - 8));
      const top = Math.max(8, Math.min(rect.bottom - height, window.innerHeight - height - 8));

      setUserMenuPosition({ left, top });
    };

    updateUserMenuPosition();
    window.addEventListener("resize", updateUserMenuPosition);
    const resizeObserver = new ResizeObserver(updateUserMenuPosition);
    if (userMenuButtonRef.current) resizeObserver.observe(userMenuButtonRef.current);

    return () => {
      window.removeEventListener("resize", updateUserMenuPosition);
      resizeObserver.disconnect();
    };
  }, [isSidebarCollapsed, isOpen, isUserMenuOpen]);

  const userMenuContent = (
    <div className="w-full rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-xl shadow-black/30">
      <div className="mb-1.5 flex flex-col gap-1.5 border-b border-border pb-1.5">
        <Link href="/profile" onClick={() => setIsUserMenuOpen(false)} className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2.5 text-left text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground">
          <User size={15} /><span>Meu perfil</span>
        </Link>
      </div>
      <div className="mb-1.5 flex flex-col gap-1.5 border-b border-border pb-1.5"><ThemePicker /></div>
      <button type="button" onClick={handleLogout} disabled={isLoggingOut} className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2.5 text-left text-xs font-medium text-muted-foreground transition hover:bg-danger/10 hover:text-danger disabled:cursor-wait disabled:opacity-50">
        <LogOut size={15} /><span>{isLoggingOut ? "Saindo..." : "Sair da conta"}</span>
      </button>
    </div>
  );

  return (
    <>
      {/* Mobile menu */}
      <button
        type="button"
        aria-label="Abrir menu"
        onClick={() => setIsOpen(true)}
        className="fixed left-4 top-4 z-10 grid size-9 place-items-center rounded-lg border border-border bg-card text-card-foreground shadow-lg shadow-black/10 transition hover:border-primary/40 hover:bg-primary/10 hover:text-primary md:hidden"
      >
        <Menu size={18} />
      </button>

      {/* Mobile backdrop */}
      {isOpen && (
        <button
          type="button"
          aria-label="Fechar menu"
          onClick={() => setIsOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={[
          "fixed inset-y-0 left-0 z-50 flex w-66 shrink-0 flex-col overflow-y-auto",
          "border-r border-border bg-card px-4 py-7 text-card-foreground md:overflow-x-hidden",
          "transition-transform duration-300 ease-out md:transition-[width] md:duration-300 md:ease-in-out",
          "md:static md:translate-x-0",
          isSidebarCollapsed ? "md:w-16 md:px-0" : "md:w-66",
          isOpen ? "translate-x-0" : "-translate-x-full",
        ].join(" ")}
      >
        {/* Top */}

        <div
          className={`flex items-center px-2 md:px-0 ${isSidebarCollapsed
              ? "justify-between md:justify-center"
              : "justify-between"
            }`}
        >
          {/* Brand */}
          <div
            className={`flex items-center gap-2.5 ${isSidebarCollapsed ? "md:justify-center" : ""
              }`}
          >
            <span
              className={`text-[17px] font-bold tracking-tight text-card-foreground ${isSidebarCollapsed ? "md:hidden" : ""
                }`}
            >
              Propeller
            </span>
          </div>

          <button
            type="button"
            aria-label={
              isSidebarCollapsed
                ? "Expandir menu lateral"
                : "Recolher menu lateral"
            }
            aria-expanded={!isSidebarCollapsed}
            title={
              isSidebarCollapsed
                ? "Expandir menu lateral"
                : "Recolher menu lateral"
            }
            onClick={toggleSidebar}
            className="hidden size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground md:grid"
          >
            {isSidebarCollapsed ? (
              <PanelLeftOpen size={17} />
            ) : (
              <PanelLeftClose size={17} />
            )}
          </button>

          {/* Close */}
          <button
            type="button"
            aria-label="Fechar menu"
            onClick={() => setIsOpen(false)}
            className="absolute right-4 top-6 grid size-8 place-items-center rounded-md text-muted-foreground transition hover:bg-secondary hover:text-foreground md:hidden"
          >
            <X size={18} />
          </button>

          {/* New project */}
        </div>

        {/* Navigation */}
        <nav className="mt-9 md:mt-7" aria-label="Navegação principal">
          <p className={`mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground ${isSidebarCollapsed ? "md:hidden" : ""}`}>
            Workspace
          </p>

          <div className="space-y-1">
            {navigationItems.map(({ label, href, icon: Icon, disabled }) => {
              const isActive = pathname === href;

              return (
                <button
                  type="button"
                  key={href}
                  onClick={() => handleNavigation(href)}
                  disabled={disabled}
                  aria-label={label}
                  title={isSidebarCollapsed ? label : undefined}
                  className={[
                    "group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] transition",
                    isSidebarCollapsed ? "md:mx-auto md:h-10 md:w-10 md:justify-center md:px-0 md:py-0" : "",
                    isActive
                      ? "bg-primary/10 font-semibold text-primary hover:bg-primary/15"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                    disabled
                      ? "cursor-not-allowed opacity-50"
                      : "",
                  ].join(" ")}
                >
                  <Icon
                    size={16}
                    className={
                      isActive
                        ? "text-primary"
                        : "text-muted-foreground transition group-hover:text-foreground"
                    }
                  />

                  <span className={isSidebarCollapsed ? "md:hidden" : ""}>{label}</span>

                  {isActive && !isSidebarCollapsed && (
                    <ChevronRight
                      size={14}
                      className="ml-auto text-primary"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <nav>
          <p className={`mb-2 mt-6 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground ${isSidebarCollapsed ? "md:hidden" : ""}`}>
            Outros
          </p>
          <div className="space-y-1">
            {otherMenuItems.map(({ label, href, icon: Icon }) => {
              const isActive = pathname === href;
              return (
                <button
                  type="button"
                  key={href}
                  onClick={() => handleNavigation(href)}
                  aria-label={label}
                  aria-current={isActive ? "page" : undefined}
                  title={isSidebarCollapsed ? label : undefined}
                  className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] transition ${isSidebarCollapsed ? "md:mx-auto md:h-10 md:w-10 md:justify-center md:px-0 md:py-0" : ""} ${isActive ? "bg-primary/10 font-semibold text-primary hover:bg-primary/15" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
                >
                  <Icon size={16} className={isActive ? "text-primary" : "text-muted-foreground transition group-hover:text-foreground"} />
                  <span className={isSidebarCollapsed ? "md:hidden" : ""}>{label}</span>
                </button>
              );
            })}
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleNavigation("/admin")}
                aria-label="Administração"
                title={isSidebarCollapsed ? "Administração" : undefined}
                className={`group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-[13px] transition ${isSidebarCollapsed ? "md:mx-auto md:h-10 md:w-10 md:justify-center md:px-0 md:py-0" : ""} ${pathname.startsWith("/admin") ? "bg-primary/10 font-semibold text-primary hover:bg-primary/15" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
              >
                <ShieldCheck size={16} className={pathname.startsWith("/admin") ? "text-primary" : "text-muted-foreground transition group-hover:text-foreground"} />
                <span className={isSidebarCollapsed ? "md:hidden" : ""}>Administração</span>
                {pathname.startsWith("/admin") && !isSidebarCollapsed && <ChevronRight size={14} className="ml-auto text-primary" />}
              </button>
            )}
          </div>
        </nav>

        {/* Bottom */}
        <div className="mt-auto">
          {/* Plan */}
          <div className={`mb-4 flex items-center gap-2.5 rounded-lg border border-border bg-secondary/50 px-2.5 py-3 ${isSidebarCollapsed ? "md:hidden" : ""}`}>
            <div className="grid size-7 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              ✦
            </div>

            <div>
              <strong className="block text-[11px] font-semibold text-card-foreground">
                Plano {userPlan === "premium" ? "Premium" : "Free"}
              </strong>

              <span className="mt-0.5 block text-[10px] text-muted-foreground">
                {activeProjectCount === null ? "Projetos ativos" : `${activeProjectCount} ${activeProjectCount === 1 ? "projeto ativo" : "projetos ativos"}`}
              </span>
            </div>
          </div>

          {/* User menu */}
          <div className="relative">
            <button
              ref={userMenuButtonRef}
              type="button"
              onClick={toggleUserMenu}
              aria-expanded={isUserMenuOpen}
              aria-label={userName}
              title={isSidebarCollapsed ? userName : undefined}
              className={`group flex w-full items-center gap-2.5 rounded-lg px-1.5 py-2 text-left transition hover:border-primary/40 hover:bg-secondary ${isSidebarCollapsed ? "md:justify-center md:px-0" : "border border-border"}`}
            >
              <UserAvatar
                name={userName}
                image={session?.user.image}
                className="size-8 rounded-full text-[10px]"
              />

              <span className={`min-w-0 flex-1 ${isSidebarCollapsed ? "md:hidden" : ""}`}>
                <strong className="block truncate text-xs font-semibold text-card-foreground">
                  {userName}
                </strong>

                <small className="mt-0.5 block truncate text-[12px] text-muted-foreground">
                  {isAdmin ? "Administrador" : "Membro"} · {userPlan === "premium" ? "Premium" : "Free"}
                </small>
              </span>

              <ChevronDown
                size={15}
                className={`shrink-0 text-muted-foreground transition-transform ${isSidebarCollapsed ? "md:hidden" : ""} ${isUserMenuOpen ? "rotate-180 text-primary" : ""
                  }`}
              />
            </button>

            {/* Dropdown */}
            {isUserMenuOpen && userMenuPosition && typeof document !== "undefined" && createPortal(
              <div className="fixed z-[100] w-56" style={{ left: userMenuPosition.left, top: userMenuPosition.top }}>{userMenuContent}</div>,
              document.body,
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
