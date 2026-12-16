"use client";

import { Bell, CalendarDays, CheckCheck, Clock3, LoaderCircle, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { getProjectInvitation, respondToProjectInvitation } from "../../src/services/project-members";
import type { ProjectInvitation } from "../../src/schemas/project-members";
import { API_BASE_PATH } from "../../src/services/api";
import { useNotifications, type Notification } from "../../../components/notification-query";

type Filter = "all" | "unread";
const dateFormatter = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Sao_Paulo" });

function groupLabel(dateValue: string, today: Date) {
  const date = new Date(dateValue);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const daysAgo = Math.floor((start.getTime() - day.getTime()) / 86_400_000);
  if (daysAgo === 0) return "Hoje";
  if (daysAgo === 1) return "Ontem";
  if (daysAgo < 7 && daysAgo >= 0) return "Esta semana";
  return "Anteriores";
}

export function NotificationsPage() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { query, queryKey: key } = useNotifications();
  const items = query.data ?? [];
  const [filter, setFilter] = useState<Filter>("all");
  const [markingAll, setMarkingAll] = useState(false);
  const [invitation, setInvitation] = useState<ProjectInvitation | null>(null);
  const [responding, setResponding] = useState(false);
  const unreadCount = items.filter((item) => !item.readAt).length;
  const groups = useMemo(() => {
    const today = new Date();
    return items.filter((item) => filter === "all" || !item.readAt).reduce<Record<string, Notification[]>>((result, item) => {
      const label = groupLabel(item.createdAt, today);
      (result[label] ??= []).push(item);
      return result;
    }, {});
  }, [filter, items]);

  async function markRead(item: Notification) {
    if (item.readAt) return;
    const readAt = new Date().toISOString();
    queryClient.setQueryData<Notification[]>(key, (current = []) => current.map((entry) => entry.id === item.id ? { ...entry, readAt } : entry));
    try {
      const response = await fetch(`${API_BASE_PATH}/notifications/${item.id}/read`, { method: "PATCH", credentials: "include" });
      if (!response.ok) throw new Error();
    } catch {
      queryClient.setQueryData<Notification[]>(key, (current = []) => current.map((entry) => entry.id === item.id ? { ...entry, readAt: null } : entry));
      toast.error("Não foi possível atualizar a notificação.");
    }
  }

  async function openNotification(item: Notification) {
    if (item.invitationId) {
      try {
        setInvitation(await getProjectInvitation(item.invitationId));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Não foi possível abrir o convite.");
        return;
      }
    }
    await markRead(item);
  }

  async function markAllRead() {
    const unread = items.filter((item) => !item.readAt);
    if (!unread.length || markingAll) return;
    setMarkingAll(true);
    const timestamp = new Date().toISOString();
    queryClient.setQueryData<Notification[]>(key, (current = []) => current.map((item) => item.readAt ? item : { ...item, readAt: timestamp }));
    const outcomes = await Promise.all(unread.map(async (item) => {
      try {
        const response = await fetch(`${API_BASE_PATH}/notifications/${item.id}/read`, { method: "PATCH", credentials: "include" });
        return response.ok;
      } catch { return false; }
    }));
    if (outcomes.some((ok) => !ok)) {
      queryClient.setQueryData<Notification[]>(key, (current = []) => current.map((item) => unread.some((entry) => entry.id === item.id) && !outcomes[unread.findIndex((entry) => entry.id === item.id)] ? { ...item, readAt: null } : item));
      toast.error("Algumas notificações não puderam ser atualizadas.");
    } else toast.success("Todas as notificações foram marcadas como lidas.");
    setMarkingAll(false);
  }

  async function respond(response: "accepted" | "declined") {
    if (!invitation || responding || invitation.status !== "pending") return;
    setResponding(true);
    try {
      const updated = await respondToProjectInvitation(invitation.id, response);
      setInvitation((current) => current ? { ...current, status: updated.status, respondedAt: updated.respondedAt } : current);
      queryClient.setQueryData<Notification[]>(key, (current = []) => current.map((item) => item.invitationId === invitation.id ? { ...item, readAt: updated.respondedAt?.toISOString() ?? new Date().toISOString() } : item));
      toast.success(response === "accepted" ? "Convite aceito." : "Convite recusado.");
      if (response === "accepted") router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Não foi possível responder ao convite."); }
    finally { setResponding(false); }
  }

  const invitationStatus = invitation?.status === "accepted" ? "Você aceitou este convite." : invitation?.status === "declined" ? "Você recusou este convite." : invitation?.status === "revoked" ? "Este convite foi cancelado pelo proprietário." : null;

  return <>
    <section aria-label="Lista de notificações" className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:p-5">
        <div><h2 className="text-base font-semibold">Sua atividade</h2><p className="mt-1 text-sm text-muted-foreground">{unreadCount ? `${unreadCount} não lidas` : "Tudo em dia"}</p></div>
        <button type="button" onClick={() => void markAllRead()} disabled={!unreadCount || markingAll} className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium transition hover:bg-secondary disabled:opacity-50"><CheckCheck size={16} />{markingAll ? "Atualizando…" : "Marcar todas como lidas"}</button>
      </div>
      <div className="flex gap-2 border-b border-border px-4 py-3 sm:px-5">
        {([{ id: "all", label: `Todas (${items.length})` }, { id: "unread", label: `Não lidas (${unreadCount})` }] as const).map(({ id, label }) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`min-h-10 rounded-full border px-4 text-sm font-medium ${filter === id ? "border-primary/40 bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-secondary"}`}>{label}</button>)}
      </div>
      {query.isPending ? <div role="status" className="flex min-h-44 items-center justify-center gap-2 text-sm text-muted-foreground"><LoaderCircle size={17} className="animate-spin" />Carregando notificações…</div>
        : query.isError && !query.data ? <div role="alert" className="flex min-h-44 flex-col items-center justify-center gap-3 text-sm text-danger"><p>Não foi possível carregar as notificações.</p><button type="button" onClick={() => void query.refetch()} className="min-h-10 rounded-lg border border-border px-4 text-foreground hover:bg-secondary">Tentar novamente</button></div>
          : !Object.keys(groups).length ? <div className="flex min-h-44 flex-col items-center justify-center gap-3 px-5 text-center"><span className="grid size-11 place-items-center rounded-full bg-secondary text-muted-foreground"><Bell size={20} /></span><p className="text-sm text-muted-foreground">{filter === "unread" ? "Você não tem notificações não lidas." : "Você ainda não recebeu notificações."}</p></div>
            : <div>{query.isFetching && <p role="status" className="px-5 pt-3 text-xs text-muted-foreground">Atualizando em segundo plano…</p>}{Object.entries(groups).map(([label, group]) => <section key={label} aria-label={label}><h3 className="px-4 pb-2 pt-5 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:px-5">{label}</h3><ul className="divide-y divide-border">{group.map((item) => { const Icon = item.invitationId ? UserPlus : item.calendarEventId ? CalendarDays : Bell; return <li key={item.id}><button type="button" onClick={() => void openNotification(item)} className={`flex min-h-20 w-full items-start gap-3 px-4 py-4 text-left transition hover:bg-secondary/60 sm:px-5 ${item.readAt ? "opacity-70" : ""}`}><span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full ${item.readAt ? "bg-secondary text-muted-foreground" : "bg-primary/10 text-primary"}`}><Icon size={17} /></span><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="break-words text-sm font-semibold [overflow-wrap:anywhere]">{item.title}</span>{!item.readAt && <span className="size-2 shrink-0 rounded-full bg-primary" />}</span><span className="mt-1 block whitespace-pre-line break-words text-sm leading-5 text-muted-foreground [overflow-wrap:anywhere]">{item.message}</span><time className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 size={12} />{dateFormatter.format(new Date(item.createdAt))}</time></span></button></li>; })}</ul></section>)}</div>}
    </section>
    {invitation && <div className="fixed inset-0 z-[80] grid place-items-center bg-background/70 p-4 backdrop-blur-sm"><section role="dialog" aria-modal="true" aria-labelledby="notification-invitation-title" className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl"><h2 id="notification-invitation-title" className="text-lg font-semibold">Convite para projeto</h2><p className="mt-3 text-sm leading-6 text-muted-foreground"><strong className="text-foreground">{invitation.ownerName}</strong>{" convidou você para participar do projeto "}<strong className="text-foreground">“{invitation.projectName}”</strong>.</p>{invitationStatus ? <p role="status" className="mt-5 rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-muted-foreground">{invitationStatus}</p> : <div className="mt-6 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => void respond("declined")} disabled={responding || invitation.status !== "pending"} className="min-h-11 rounded-lg border border-border px-4 text-sm font-medium hover:bg-secondary disabled:opacity-50">Recusar</button><button type="button" onClick={() => void respond("accepted")} disabled={responding || invitation.status !== "pending"} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">{responding && <LoaderCircle size={15} className="mr-2 inline animate-spin" />}Aceitar convite</button></div>}<button type="button" onClick={() => setInvitation(null)} className="mt-5 min-h-10 text-sm text-muted-foreground hover:text-foreground">Fechar</button></section></div>}
  </>;
}
