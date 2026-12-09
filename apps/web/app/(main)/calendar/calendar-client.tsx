"use client";

import "../../datepicker.css";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2, X } from "lucide-react";
import { PageHeader } from "../_components/page-header";
import { toast } from "sonner";
import { API_BASE_PATH } from "../../src/services/api";
import type { EventItem } from "../../src/types";

const pad = (value: number) => String(value).padStart(2, "0");
const localInput = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
const timeZone = "America/Sao_Paulo";
const dateFormatter = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const calendarFormatter = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone });
const formatDate = (date: Date) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "full", timeStyle: "short", timeZone }).format(date);

function brazilDateKey(date: Date) {
  const parts = dateFormatter.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function utcCalendarDateKey(date: Date) {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function currentBrazilMonth() {
  const parts = dateFormatter.formatToParts(new Date());
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  return new Date(Date.UTC(year, month - 1, 1, 12));
}

export default function CalendarPage({ initialToday }: { initialToday: string }) {
  const [month, setMonth] = useState(() => {
    const [year = 1970, monthNumber = 1] = initialToday.split("-").map(Number);
    return new Date(Date.UTC(year, monthNumber - 1, 1, 12));
  });
  const [todayKey, setTodayKey] = useState(initialToday);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [eventToDelete, setEventToDelete] = useState<EventItem | null>(null);
  const [deletingEventId, setDeletingEventId] = useState<string | null>(null);
  const start = useMemo(() => new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1, 12)), [month]);
  const from = useMemo(() => new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1 - start.getUTCDay(), 12)), [start]);
  const to = useMemo(() => {
    const last = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0, 12));
    return new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), last.getUTCDate() + (6 - last.getUTCDay()), 12));
  }, [month]);
  const days = useMemo(() => Array.from({ length: Math.round((to.getTime() - from.getTime()) / 86400000) + 1 }, (_, index) => new Date(from.getTime() + index * 86400000)), [from, to]);

  useEffect(() => {
    const refreshToday = () => setTodayKey(brazilDateKey(new Date()));
    const timer = window.setInterval(refreshToday, 60_000);
    window.addEventListener("focus", refreshToday);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshToday);
    };
  }, []);

  async function load() {
    try {
      const response = await fetch(`${API_BASE_PATH}/calendar/events?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`, { credentials: "include", cache: "no-store" });
      if (!response.ok) throw new Error();
      setEvents(await response.json());
    } catch { toast.error("Não foi possível carregar a agenda."); }
  }

  useEffect(() => { void load(); }, [from, to]);

  async function createEvent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/calendar/events`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: data.get("title"), description: data.get("description"), startsAt: new Date(String(data.get("startsAt"))).toISOString() }),
      });
      if (!response.ok) throw new Error();
      toast.success("Compromisso adicionado.");
      setShowForm(false);
      await load();
    } catch { toast.error("Confira o título e a data de início do compromisso."); }
    finally { setSaving(false); }
  }

  async function removeEvent(id: string) {
    setDeletingEventId(id);
    try {
      const response = await fetch(`${API_BASE_PATH}/calendar/events/${id}`, { method: "DELETE", credentials: "include" });
      if (!response.ok) throw new Error();
      setEvents((items) => items.filter((item) => item.id !== id));
      setEventToDelete(null);
      toast.success("Compromisso removido.");
    } catch { toast.error("Não foi possível remover o compromisso."); }
    finally { setDeletingEventId(null); }
  }

  const selectedMonthEvents = events.filter((event) => {
    const parts = dateFormatter.formatToParts(new Date(event.startsAt));
    const year = Number(parts.find((part) => part.type === "year")?.value);
    const monthNumber = Number(parts.find((part) => part.type === "month")?.value);
    return monthNumber - 1 === month.getUTCMonth() && year === month.getUTCFullYear();
  }).sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  return <div className="space-y-5">
    <PageHeader eyebrow="Planejamento" icon={CalendarDays} title="Agenda" description="Veja seus compromissos e datas importantes." actions={<button onClick={() => setShowForm(true)} className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground transition hover:brightness-110"><Plus size={15} />Adicionar</button>} />
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex items-center justify-between border-b border-border px-3 py-2.5 sm:px-4"><div><h2 className="text-sm font-semibold capitalize">{calendarFormatter.format(month)}</h2><p className="mt-0.5 text-[11px] text-muted-foreground">{selectedMonthEvents.length} compromissos</p></div><div className="flex gap-1.5"><button aria-label="Mês anterior" onClick={() => setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() - 1, 1, 12)))} className="grid size-8 place-items-center rounded-md border border-border hover:bg-secondary"><ChevronLeft size={16} /></button><button onClick={() => setMonth(currentBrazilMonth())} className="rounded-md border border-border px-2.5 text-xs hover:bg-secondary">Hoje</button><button aria-label="Próximo mês" onClick={() => setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1, 12)))} className="grid size-8 place-items-center rounded-md border border-border hover:bg-secondary"><ChevronRight size={16} /></button></div></header>
      <div className="grid grid-cols-7">{["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((day) => <div key={day} className="border-b border-border py-1.5 text-center text-[10px] font-semibold text-muted-foreground sm:py-2 sm:text-xs">{day}</div>)}{days.map((day) => {
        const dayKey = utcCalendarDateKey(day);
        const dayEvents = events.filter((event) => brazilDateKey(new Date(event.startsAt)) === dayKey);
        const today = dayKey === todayKey;
        const isCurrentMonth = day.getUTCMonth() === month.getUTCMonth();
        return <div key={dayKey} className={`min-h-16 overflow-hidden border-b border-r border-border p-1 sm:min-h-20 sm:p-1.5 ${!isCurrentMonth ? "bg-background/40" : ""}`}>
          <span className={`grid size-6 place-items-center rounded-full text-[10px] sm:size-7 sm:text-xs ${today ? "bg-primary font-semibold text-primary-foreground" : isCurrentMonth ? "text-foreground" : "text-muted-foreground"}`}>{day.getUTCDate()}</span>
          <div className="mt-0.5 space-y-0.5">{dayEvents.slice(0, 1).map((item) => <div key={item.id} title={item.title} className="truncate rounded bg-primary/15 px-1 py-0.5 text-[9px] font-medium text-primary sm:text-[10px]">{item.title}</div>)}{dayEvents.length > 1 && <p className="px-1 text-[9px] text-muted-foreground">+{dayEvents.length - 1}</p>}</div>
        </div>;
      })}</div>
    </section>
    <section className="space-y-2"><h2 className="text-sm font-semibold">Compromissos do mês</h2>{selectedMonthEvents.length ? selectedMonthEvents.map((event) => <article key={event.id} className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5"><div className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-center text-[10px] font-bold leading-tight text-primary">{new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" }).format(new Date(event.startsAt))}</div><div className="min-w-0 flex-1"><h3 className="truncate text-sm font-medium">{event.title}</h3><p className="text-[11px] text-muted-foreground">{formatDate(new Date(event.startsAt))}</p>{event.description && <p className="truncate text-xs text-muted-foreground">{event.description}</p>}</div><button type="button" onClick={() => setEventToDelete(event)} aria-label={`Excluir compromisso ${event.title}`} className="rounded-md p-1.5 text-muted-foreground hover:bg-danger/10 hover:text-danger"><Trash2 size={15} /></button></article>) : <p className="rounded-lg border border-dashed border-border p-5 text-center text-xs text-muted-foreground">Nenhum compromisso neste mês.</p>}</section>
    {showForm && <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowForm(false); }}><form onSubmit={createEvent} className="w-full max-w-md space-y-3 rounded-xl border border-border bg-card p-5 shadow-xl"><div className="flex items-center justify-between"><h2 className="text-base font-semibold">Novo compromisso</h2><button type="button" onClick={() => setShowForm(false)} aria-label="Fechar" className="rounded-md p-1.5 text-muted-foreground hover:bg-secondary"><X size={17} /></button></div><label className="block space-y-1 text-xs font-medium">Título<input required name="title" maxLength={160} autoFocus placeholder="Ex.: Reunião de planejamento" className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal" /></label><label className="block space-y-1 text-xs font-medium">Descrição <span className="font-normal text-muted-foreground">(opcional)</span><textarea name="description" maxLength={2000} rows={2} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal" /></label><label className="block space-y-1 text-xs font-medium">Data e hora de início<input required name="startsAt" type="datetime-local" defaultValue={localInput(new Date(Date.now() + 3600000))} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal" /></label><div className="flex justify-end gap-2 pt-1"><button type="button" onClick={() => setShowForm(false)} className="rounded-md border border-border px-3 py-2 text-xs">Cancelar</button><button disabled={saving} className="rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50">{saving ? "Salvando..." : "Salvar"}</button></div></form></div>}
    {eventToDelete && (
      <div
        className="fixed inset-0 z-[70] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !deletingEventId) {
            setEventToDelete(null);
          }
        }}
      >
        <section
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-event-title"
          aria-describedby="delete-event-description"
          className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-2xl"
        >
          <h2 id="delete-event-title" className="text-lg font-semibold">Excluir compromisso?</h2>
          <p id="delete-event-description" className="mt-2 text-sm text-muted-foreground">
            “{eventToDelete.title}” será removido permanentemente da sua agenda.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEventToDelete(null)}
              disabled={Boolean(deletingEventId)}
              className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void removeEvent(eventToDelete.id)}
              disabled={Boolean(deletingEventId)}
              className="inline-flex items-center gap-2 rounded-lg bg-danger px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {deletingEventId ? "Excluindo..." : "Excluir"}
            </button>
          </div>
        </section>
      </div>
    )}
  </div>;
}
import "../../datepicker.css";
