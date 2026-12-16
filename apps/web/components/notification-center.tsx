"use client";

import { Bell, CheckCheck, LoaderCircle, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

import {
  getProjectInvitation,
  respondToProjectInvitation,
} from "../app/src/services/project-members";
import type { ProjectInvitation } from "../app/src/schemas/project-members";
import { API_BASE_PATH } from "../app/src/services/api";
import { useNotifications, type Notification } from "./notification-query";

export function NotificationCenter({ compact = false, navigateOnCompact = false }: { compact?: boolean; navigateOnCompact?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { query: notificationsQuery, queryKey } = useNotifications();
  const items = notificationsQuery.data ?? [];
  const [open, setOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [invitation, setInvitation] = useState<ProjectInvitation | null>(null);
  const [responding, setResponding] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  async function markRead(item: Notification) {
    if (item.readAt) return;
    try {
      const response = await fetch(`${API_BASE_PATH}/notifications/${item.id}/read`, {
        method: "PATCH",
        credentials: "include",
      });
      if (!response.ok) throw new Error();
      const readAt = new Date().toISOString();
      queryClient.setQueryData<Notification[]>(queryKey, (current = []) => current.map((entry) => entry.id === item.id ? { ...entry, readAt } : entry));
    } catch {
      toast.error("Não foi possível atualizar a notificação.");
    }
  }

  async function openNotification(item: Notification) {
    if (item.calendarEventId) {
      setOpen(false);
      await markRead(item);
      return;
    }
    if (item.invitationId) {
      try {
        const details = await getProjectInvitation(item.invitationId);
        setInvitation(details);
        setOpen(false);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Não foi possível abrir o convite.");
        return;
      }
    }
    await markRead(item);
  }

  async function respond(response: "accepted" | "declined") {
    if (!invitation || responding || invitation.status !== "pending") return;
    setResponding(true);
    try {
      const updated = await respondToProjectInvitation(invitation.id, response);
      setInvitation((current) => current
        ? { ...current, status: updated.status, respondedAt: updated.respondedAt }
        : current);
      queryClient.setQueryData<Notification[]>(queryKey, (current = []) => current.map((item) => item.invitationId === invitation.id
        ? { ...item, readAt: updated.respondedAt?.toISOString() ?? new Date().toISOString() }
        : item));
      toast.success(response === "accepted" ? "Convite aceito." : "Convite recusado.");
      if (response === "accepted") router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível responder ao convite.");
    } finally {
      setResponding(false);
    }
  }

  async function clearNotifications() {
    setClearing(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/notifications`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) throw new Error();
      const listResponse = await fetch(`${API_BASE_PATH}/notifications`, {
        credentials: "include",
        cache: "no-store",
      });
      if (!listResponse.ok) throw new Error();
      queryClient.setQueryData<Notification[]>(queryKey, await listResponse.json());
      toast.success("Notificações limpas. Convites pendentes foram mantidos.");
    } catch {
      toast.error("Não foi possível limpar as notificações.");
    } finally {
      setClearing(false);
    }
  }

  const unreadCount = items.filter((item) => !item.readAt).length;
  const invitationStatusMessage = invitation?.status === "accepted"
    ? "Você aceitou este convite."
    : invitation?.status === "declined"
      ? "Você recusou este convite."
      : invitation?.status === "revoked"
        ? "Este convite foi cancelado pelo proprietário."
        : null;

  return (
    <>
      <div ref={rootRef} className={compact ? "relative h-12 w-full min-w-0" : "relative"}>
        <button
          type="button"
          aria-label={`Notificações${unreadCount ? `, ${unreadCount} não lidas` : ""}`}
          title="Notificações"
          aria-current={navigateOnCompact && pathname === "/notifications" ? "page" : undefined}
          aria-expanded={navigateOnCompact ? undefined : open}
          onClick={() => navigateOnCompact ? router.push("/notifications") : setOpen((value) => !value)}
          className={compact ? `relative flex h-12 w-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-0 text-[10px] leading-3 transition hover:bg-secondary hover:text-foreground ${navigateOnCompact && pathname === "/notifications" ? "text-primary" : "text-muted-foreground"}` : "relative grid size-10 place-items-center rounded-xl border border-border bg-card text-muted-foreground shadow-sm transition hover:border-primary/40 hover:text-foreground"}
        >
          <Bell size={17} />
          {compact && <span className="w-full truncate text-center text-[10px] leading-3">Notificações</span>}
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-5 text-primary-foreground">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
        {open && (
          <section
            aria-label="Notificações"
            className={compact
              ? "fixed right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[60] w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl"
              : "absolute right-0 top-12 z-[60] w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl"}
          >
            <header className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold">Notificações</h2>
                <p className="text-xs text-muted-foreground">
                  {unreadCount ? `${unreadCount} não lidas` : "Tudo em dia"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void clearNotifications()}
                    disabled={clearing}
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground transition hover:bg-danger/10 hover:text-danger disabled:opacity-50"
                    aria-label="Limpar notificações"
                  >
                    <Trash2 size={13} />
                    {clearing ? "Limpando…" : "Limpar"}
                  </button>
                )}
                <CheckCheck size={17} className="text-primary" aria-hidden="true" />
              </div>
            </header>
            {items.length ? (
              <ul className="max-h-[min(65vh,28rem)] divide-y divide-border overflow-y-auto">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => void openNotification(item)}
                      className={`w-full px-4 py-3 text-left transition hover:bg-secondary/70 ${item.readAt ? "opacity-70" : ""}`}
                    >
                      <span className="flex items-start gap-2">
                        <span className={`mt-1.5 size-2 shrink-0 rounded-full ${item.readAt ? "bg-transparent" : "bg-primary"}`} />
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold">{item.title}</span>
                          <span className="mt-1 block text-xs leading-5 text-muted-foreground">{item.message}</span>
                          <time className="mt-2 block text-[10px] text-muted-foreground">
                            {new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(item.createdAt))}
                          </time>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-9 text-center text-sm text-muted-foreground">
                Você ainda não recebeu notificações.
              </p>
            )}
            <footer className="border-t border-border px-4 py-2.5 text-right"><button type="button" onClick={() => { setOpen(false); router.push("/notifications"); }} className="min-h-10 text-sm font-medium text-primary hover:underline">Ver todas as notificações</button></footer>
          </section>
        )}
      </div>

      {invitation && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/65 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-invitation-title"
            aria-describedby="project-invitation-description"
            className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="project-invitation-title" className="text-lg font-semibold">
                  Convite para projeto
                </h2>
                <p id="project-invitation-description" className="mt-3 text-sm leading-6 text-muted-foreground">
                  <span className="font-semibold text-foreground">{invitation.ownerName}</span>
                  {" convidou você para participar do projeto "}
                  <span className="font-semibold text-foreground">“{invitation.projectName}”</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInvitation(null)}
                aria-label="Fechar convite"
                className="rounded-lg p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              >
                <X size={17} />
              </button>
            </div>

            {invitationStatusMessage ? (
              <p role="status" className="mt-5 rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-muted-foreground">
                {invitationStatusMessage}
              </p>
            ) : (
              <div className="mt-6 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void respond("declined")}
                  disabled={responding || invitation.status !== "pending"}
                  className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary disabled:opacity-50"
                >
                  Recusar
                </button>
                <button
                  type="button"
                  onClick={() => void respond("accepted")}
                  disabled={responding || invitation.status !== "pending"}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                >
                  {responding && <LoaderCircle size={15} className="animate-spin" />}
                  Aceitar convite
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
