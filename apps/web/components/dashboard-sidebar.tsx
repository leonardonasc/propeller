"use client";

import {
  ChevronDown,
  ChevronRight,
  Bell,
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
  Sun,
  User,
} from "lucide-react";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useState } from "react";
import type { Ref } from "react";
import { createPortal } from "react-dom";
import { useRef } from "react";
import { toast } from "sonner";

import { authClient } from "../lib/auth-client";
import Link from "next/link";
import { SIDEBAR_COLLAPSED_STORAGE_KEY } from "./preference-keys";
import { API_BASE_PATH } from "../app/src/services/api";
import { UserAvatar } from "./user-avatar";
import { useNotifications } from "./notification-query";

function MobileNavigationItem({ icon: Icon, label, active, href, onClick, badge, expanded, buttonRef }: {
  icon: typeof LayoutDashboard;
  label: string;
  active: boolean;
  href?: string;
  onClick?: () => void;
  badge?: number;
  expanded?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
}) {
  const className = `relative flex h-12 w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-md p-0 text-[10px] leading-3 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "text-primary" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`;
  const contents = <><Icon size={17} aria-hidden="true" className="block size-[17px] shrink-0" /><span className="w-full truncate text-center">{label}</span>{Boolean(badge) && <span aria-label={`${badge} notificações não lidas`} className="absolute right-1 top-0 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[9px] font-bold leading-4 text-primary-foreground">{badge! > 99 ? "99+" : badge}</span>}</>;
  return href
    ? <Link href={href} aria-current={active ? "page" : undefined} className={className}>{contents}</Link>
    : <button ref={buttonRef} type="button" onClick={onClick} aria-expanded={expanded} aria-haspopup="true" aria-controls="mobile-more-sheet" className={className}>{contents}</button>;
}

const navigationItems = [
  {
    label: "Início",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Projetos",
    href: "/projects",
    icon: FolderKanban,
  },
];

const otherMenuItems = [
  {
    label: "Minha conta",
    href: "/account?tab=profile",
    icon: User
  },
  {
    label: "Roadmap",
    href: "/roadmap",
    icon: Crosshair
  }
]

export function DashboardSidebar({ initialCollapsed = false }: { initialCollapsed?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(initialCollapsed);
  const [hasUserToggledSidebar, setHasUserToggledSidebar] = useState(false);
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const mobileMoreRef = useRef<HTMLDivElement>(null);
  const mobileMoreButtonRef = useRef<HTMLButtonElement>(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [userMenuPosition, setUserMenuPosition] = useState<{ left: number; top: number; width: number } | null>(null);
  const userMenuButtonRef = useRef<HTMLButtonElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [pinnedProjects, setPinnedProjects] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (!isMoreOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !mobileMoreRef.current?.contains(event.target) && !(event.target instanceof Element && event.target.closest("[data-mobile-more-sheet]"))) setIsMoreOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMoreOpen(false);
        mobileMoreButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isMoreOpen]);

  useEffect(() => {
    if (!isMoreOpen) return;
    document.querySelector<HTMLElement>("[data-mobile-more-sheet] a")?.focus();
  }, [isMoreOpen]);

  useEffect(() => setIsMoreOpen(false), [pathname]);

  useEffect(() => {
    const syncSidebarPreference = (event: Event) => {
      const collapsed = (event as CustomEvent<boolean>).detail;
      if (typeof collapsed !== "boolean") return;
      setIsSidebarCollapsed(collapsed);
      setHasUserToggledSidebar(true);
    };
    window.addEventListener("propeller:sidebar-preference", syncSidebarPreference);
    return () => window.removeEventListener("propeller:sidebar-preference", syncSidebarPreference);
  }, []);

  const { data: session } = authClient.useSession();
  const userName = session?.user.name ?? "Meu perfil";
  const userPlan = session?.user.plan ?? "free";
  const isAdmin = session?.user.role === "admin";
  const { query: notificationsQuery } = useNotifications();
  const unreadNotifications = notificationsQuery.data?.filter((item) => !item.readAt).length ?? 0;

  useLayoutEffect(() => {
    const stored = window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY);
    if (stored === "true" || stored === "false") {
      setIsSidebarCollapsed(stored === "true");
      document.cookie = `${SIDEBAR_COLLAPSED_STORAGE_KEY}=${stored}; max-age=31536000; path=/; samesite=lax`;
    }
    document.getElementById("propeller-sidebar-bootstrap")?.remove();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadPinnedProjects = async () => {
      try {
        const response = await fetch(`${API_BASE_PATH}/projects`, { credentials: "include", cache: "no-store" });
        if (!response.ok) return;
        const result: unknown = await response.json();
        if (!Array.isArray(result)) return;
        const pinned = result.filter((project): project is { id: string; name: string; isPinned: true; archivedAt?: unknown } =>
          typeof project === "object" && project !== null && "id" in project && typeof project.id === "string" && "name" in project && typeof project.name === "string" && "isPinned" in project && project.isPinned === true && (!("archivedAt" in project) || !project.archivedAt),
        ).map(({ id, name }) => ({ id, name }));
        if (!cancelled) setPinnedProjects(pinned);
      } catch (error) {
        console.error("Failed to load pinned projects:", error);
      }
    };
    void loadPinnedProjects();
    window.addEventListener("propeller:projects-changed", loadPinnedProjects);
    window.addEventListener("focus", loadPinnedProjects);
    return () => {
      cancelled = true;
      window.removeEventListener("propeller:projects-changed", loadPinnedProjects);
      window.removeEventListener("focus", loadPinnedProjects);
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
    router.push(href);
  };

  const toggleSidebar = () => {
    const next = !isSidebarCollapsed;
    window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
    document.cookie = `${SIDEBAR_COLLAPSED_STORAGE_KEY}=${next}; max-age=31536000; path=/; samesite=lax`;
    setHasUserToggledSidebar(true);
    setIsSidebarCollapsed(next);
    window.dispatchEvent(new CustomEvent("propeller:sidebar-preference", { detail: next }));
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

      const width = Math.min(224, Math.max(0, window.innerWidth - 16));
      const height = Math.min(userMenuRef.current?.getBoundingClientRect().height || 180, window.innerHeight - 16);
      const isCollapsedDesktop = isSidebarCollapsed && window.matchMedia("(min-width: 768px)").matches;
      const rightSideLeft = rect.right + 8;
      const preferredLeft = isCollapsedDesktop
        ? rightSideLeft + width <= window.innerWidth - 8
          ? rightSideLeft
          : rect.left - width - 8
        : rect.left;
      const left = Math.max(8, Math.min(preferredLeft, window.innerWidth - width - 8));
      const spaceAbove = rect.top - 8;
      const spaceBelow = window.innerHeight - rect.bottom - 8;
      const top = spaceAbove >= height + 8
        ? rect.top - height - 8
        : spaceBelow >= height + 8
          ? rect.bottom + 8
          : Math.max(8, Math.min(rect.top - height - 8, window.innerHeight - height - 8));

      setUserMenuPosition((current) =>
        current?.left === left && current.top === top && current.width === width
          ? current
          : { left, top, width },
      );
    };

    updateUserMenuPosition();
    window.addEventListener("resize", updateUserMenuPosition);
    const resizeObserver = new ResizeObserver(updateUserMenuPosition);
    if (userMenuButtonRef.current) resizeObserver.observe(userMenuButtonRef.current);
    if (userMenuRef.current) resizeObserver.observe(userMenuRef.current);

    return () => {
      window.removeEventListener("resize", updateUserMenuPosition);
      resizeObserver.disconnect();
    };
  }, [isSidebarCollapsed, isUserMenuOpen, userMenuPosition]);

  useEffect(() => {
    if (!isUserMenuOpen) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (userMenuButtonRef.current?.contains(target) || userMenuRef.current?.contains(target)) return;
      setIsUserMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setIsUserMenuOpen(false);
      userMenuButtonRef.current?.focus();
    };

    window.addEventListener("pointerdown", closeOnOutsidePointer);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("pointerdown", closeOnOutsidePointer);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [isUserMenuOpen]);

  const userMenuContent = (
    <div className="w-full rounded-lg border border-border bg-popover p-1.5 text-popover-foreground shadow-xl shadow-black/30">
      <div className="mb-1.5 flex flex-col gap-1.5 border-b border-border pb-1.5">
        <Link href="/account?tab=profile" onClick={() => setIsUserMenuOpen(false)} className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2.5 text-left text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground">
          <User size={15} /><span>Minha conta</span>
        </Link>
        <Link href="/account?tab=general" onClick={() => setIsUserMenuOpen(false)} className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2.5 text-left text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground">
          <Settings size={15} /><span>Configurações</span>
        </Link>
        <Link href="/account?tab=appearance" onClick={() => setIsUserMenuOpen(false)} className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2.5 text-left text-xs font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground">
          <Sun size={15} /><span>Aparência</span>
        </Link>
      </div>
      <button type="button" onClick={handleLogout} disabled={isLoggingOut} className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2.5 text-left text-xs font-medium text-muted-foreground transition hover:bg-danger/10 hover:text-danger disabled:cursor-wait disabled:opacity-50">
        <LogOut size={15} /><span>{isLoggingOut ? "Saindo..." : "Sair da conta"}</span>
      </button>
    </div>
  );

  return (
    <>
      {/* Sidebar */}
      <aside
        className={[
          "fixed inset-y-0 left-0 z-50 hidden w-56 shrink-0 flex-col overflow-y-auto md:flex",
          "m-2 border border-border bg-[var(--sidebar-surface)] px-3 py-4 text-card-foreground md:inset-y-1.5 md:left-1.5 md:m-0 md:overflow-x-hidden md:rounded-lg",
          hasUserToggledSidebar ? "transition-transform duration-300 ease-out md:transition-[width] md:duration-300 md:ease-in-out" : "transition-none",
          "md:static md:translate-x-0",
          isSidebarCollapsed ? "md:w-14 md:px-0" : "md:w-56",
          "translate-x-0",
        ].join(" ")}
      >
        {/* Top */}

        <div
          className={`flex items-center px-2 md:px-0 ${isSidebarCollapsed
              ? "justify-center"
              : "justify-between"
            }`}
        >
          {/* Brand */}
          <div className={`flex items-center ${isSidebarCollapsed ? "hidden md:hidden" : ""}`}>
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

          {/* New project */}
        </div>

        {/* Navigation */}
        <nav className="mt-5" aria-label="Navegação principal">
          <p className={`mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground ${isSidebarCollapsed ? "md:hidden" : ""}`}>
            Workspace
          </p>

          <div className="space-y-0.5">
            {navigationItems.map(({ label, href, icon: Icon }) => {
              const isActive = pathname === href || (href === "/projects" && pathname.startsWith("/projects/"));

              return (
                <button
                  type="button"
                  key={href}
                  onClick={() => handleNavigation(href)}
                  aria-label={label}
                  aria-current={isActive ? "page" : undefined}
                  title={isSidebarCollapsed ? label : undefined}
                  className={[
                    "group flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] transition",
                    isSidebarCollapsed ? "md:mx-auto md:h-10 md:w-10 md:justify-center md:rounded-md md:px-0 md:py-0" : "",
                    isActive
                      ? "bg-primary/10 font-medium text-foreground hover:bg-primary/15"
                      : "text-muted-foreground hover:bg-secondary hover:text-foreground",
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
            <Link href="/notifications" aria-current={pathname === "/notifications" ? "page" : undefined} title={isSidebarCollapsed ? "Notificações" : undefined} className={`group relative flex min-h-10 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[13px] transition ${isSidebarCollapsed ? "md:mx-auto md:w-10 md:justify-center md:px-0" : ""} ${pathname === "/notifications" ? "bg-primary/10 font-medium text-foreground" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>
              <Bell size={16} className={`block shrink-0 ${pathname === "/notifications" ? "text-primary" : "text-muted-foreground group-hover:text-foreground"}`} />
              {isSidebarCollapsed && unreadNotifications > 0 && <span aria-label={`${unreadNotifications} notificações não lidas`} className="absolute right-1 top-1 size-2 rounded-full bg-primary ring-2 ring-[var(--sidebar-surface)]" />}
              <span className={isSidebarCollapsed ? "md:hidden" : ""}>Notificações</span>
              {!isSidebarCollapsed && unreadNotifications > 0 && <span className="ml-auto min-w-5 rounded-full bg-primary/10 px-1.5 text-center text-[10px] font-semibold leading-5 text-primary">{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}
              {pathname === "/notifications" && !isSidebarCollapsed && <ChevronRight size={14} className={unreadNotifications ? "text-primary" : "ml-auto text-primary"} />}
            </Link>
          </div>
        </nav>

        <nav className="mt-4" aria-label="Projetos fixados">
          <p className={`mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground ${isSidebarCollapsed ? "md:hidden" : ""}`}>Fixados</p>
          <div className="space-y-0.5">
            {pinnedProjects.map((project) => (
              <button key={project.id} type="button" onClick={() => handleNavigation(`/projects/${project.id}`)} title={isSidebarCollapsed ? project.name : undefined} aria-label={project.name} className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs text-muted-foreground transition hover:bg-secondary hover:text-foreground ${isSidebarCollapsed ? "md:mx-auto md:size-10 md:justify-center md:px-0" : ""}`}>
                <span className="grid size-4 shrink-0 place-items-center rounded-sm bg-primary/15 text-[9px] font-semibold text-primary">{project.name.slice(0, 1).toUpperCase()}</span><span className={isSidebarCollapsed ? "md:hidden" : "truncate"}>{project.name}</span>
              </button>
            ))}
            {!pinnedProjects.length && !isSidebarCollapsed && <p className="px-2.5 py-1 text-[11px] text-muted-foreground/70">Nenhum projeto fixado</p>}
          </div>
        </nav>

        <nav>
          <p className={`mb-1.5 mt-5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground ${isSidebarCollapsed ? "md:hidden" : ""}`}>
            Outros
          </p>
          <div className="space-y-1">
            {otherMenuItems.map(({ label, href, icon: Icon }) => {
              const isActive = pathname === href.split("?")[0];
              return (
                <button
                  type="button"
                  key={href}
                  onClick={() => handleNavigation(href)}
                  aria-label={label}
                  aria-current={isActive ? "page" : undefined}
                  title={isSidebarCollapsed ? label : undefined}
                  className={`group flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] transition ${isSidebarCollapsed ? "md:mx-auto md:h-10 md:w-10 md:justify-center md:px-0 md:py-0" : ""} ${isActive ? "bg-primary/10 font-medium text-foreground hover:bg-primary/15" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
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
                className={`group flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13px] transition ${isSidebarCollapsed ? "md:mx-auto md:h-10 md:w-10 md:justify-center md:px-0 md:py-0" : ""} ${pathname.startsWith("/admin") ? "bg-primary/10 font-medium text-foreground hover:bg-primary/15" : "text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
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
          {/* User menu */}
          <div className="relative">
            <button
              ref={userMenuButtonRef}
              type="button"
              onClick={toggleUserMenu}
              aria-expanded={isUserMenuOpen}
              aria-controls="user-profile-menu"
              aria-label={userName}
              title={isSidebarCollapsed ? userName : undefined}
              className={`group flex w-full items-center gap-2.5 rounded-md px-1.5 py-2 text-left transition hover:bg-secondary ${isSidebarCollapsed ? "md:justify-center md:px-0" : ""}`}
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
              <div id="user-profile-menu" ref={userMenuRef} className="fixed z-[100] max-h-[calc(100dvh-1rem)] overflow-y-auto" style={{ left: userMenuPosition.left, top: userMenuPosition.top, width: userMenuPosition.width }}>{userMenuContent}</div>,
              document.getElementById("main-app") ?? document.body,
            )}
          </div>
        </div>
      </aside>

      <nav aria-label="Navegação móvel" className="fixed inset-x-3 bottom-[calc(var(--mobile-nav-offset)+env(safe-area-inset-bottom))] z-40 rounded-xl border border-border bg-card/95 px-1.5 py-1.5 shadow-[0_-8px_24px_rgb(0_0_0/0.08)] backdrop-blur md:hidden">
        <div className="grid w-full grid-cols-4 items-center">
          {navigationItems.map(({ label, href, icon: Icon }) => {
            const active = pathname === href || (href === "/projects" && pathname.startsWith("/projects/"));
            return <MobileNavigationItem key={href} href={href} icon={Icon} label={label} active={active} />;
          })}
          <MobileNavigationItem href="/notifications" icon={Bell} label="Notificações" active={pathname === "/notifications"} badge={unreadNotifications} />
          <div ref={mobileMoreRef} className="relative flex h-12 w-full min-w-0">
            <MobileNavigationItem icon={Menu} label="Menu" active={isMoreOpen} onClick={() => setIsMoreOpen((open) => !open)} expanded={isMoreOpen} buttonRef={mobileMoreButtonRef} />
          </div>
        </div>
      </nav>
      {isMoreOpen && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-30 bg-background/55 backdrop-blur-[2px] md:hidden" onPointerDown={(event) => { if (event.target === event.currentTarget) setIsMoreOpen(false); }} />,
        document.getElementById("main-app") ?? document.body,
      )}
      {isMoreOpen && typeof document !== "undefined" && createPortal(
          <section id="mobile-more-sheet" data-mobile-more-sheet aria-label="Menu da conta" className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 max-h-[min(70dvh,34rem)] overflow-y-auto rounded-2xl border border-border bg-popover p-3 text-popover-foreground shadow-2xl md:hidden">
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border" />
            <div className="mb-3 flex min-w-0 items-center gap-2.5 border-b border-border pb-3"><UserAvatar name={userName} image={session?.user.image} className="size-9 shrink-0 rounded-full text-xs" /><div className="min-w-0"><strong className="block break-words text-sm font-semibold [overflow-wrap:anywhere]">{userName}</strong><span className="block text-xs text-muted-foreground">{isAdmin ? "Administrador" : "Membro"} · {userPlan === "premium" ? "Premium" : "Free"}</span></div></div>
            <div className="space-y-0.5">
              <Link href="/account?tab=profile" onClick={() => setIsMoreOpen(false)} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-secondary"><User size={17} className="text-muted-foreground" />Minha conta</Link>
              <Link href="/account?tab=general" onClick={() => setIsMoreOpen(false)} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-secondary"><Settings size={17} className="text-muted-foreground" />Configurações</Link>
              <Link href="/account?tab=appearance" onClick={() => setIsMoreOpen(false)} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-secondary"><Sun size={17} className="text-muted-foreground" />Aparência</Link>
              <div className="my-1 border-t border-border" />
              <Link href="/roadmap" onClick={() => setIsMoreOpen(false)} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-secondary"><Crosshair size={17} className="text-muted-foreground" />Roadmap</Link>
              {isAdmin && <Link href="/admin" onClick={() => setIsMoreOpen(false)} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-secondary"><ShieldCheck size={17} className="text-muted-foreground" />Administração</Link>}
            </div>
            <button type="button" onClick={() => { setIsMoreOpen(false); void handleLogout(); }} disabled={isLoggingOut} className="mt-1 flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium text-danger hover:bg-danger/10 disabled:opacity-50"><LogOut size={17} />{isLoggingOut ? "Saindo..." : "Sair da conta"}</button>
          </section>,
        document.getElementById("main-app") ?? document.body,
      )}
    </>
  );
}
