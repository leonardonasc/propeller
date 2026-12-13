"use client";

import "../../datepicker.css";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import DatePicker from "react-datepicker";
import { DndContext, DragOverlay, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { CalendarDays, ChevronLeft, ChevronRight, FolderKanban, Plus, Tag, Trash2, Users, X } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "../_components/button";
import { PageHeader } from "../_components/page-header";
import { Select } from "../../src/components/select";
import { API_BASE_PATH } from "../../src/services/api";
import { subscribeToProject, type RealtimeMessage } from "../../src/realtime/project-realtime";
import { AGENDA_VIEW_STORAGE_KEY } from "../../../components/preference-keys";

type Category = { id: string; name: string; color: string };
type CalendarProject = { id: string; name: string };
type AgendaEvent = {
  id: string; userId: string; title: string; description: string | null; startsAt: string; endsAt: string;
  allDay: boolean; visibility: "personal" | "shared"; projectId: string | null; projectName: string | null;
  category: Category | null; reminderMinutes: number | null; canEdit: boolean;
};
type ViewMode = "day" | "week" | "month";
type Draft = { title: string; description: string; startsAt: Date; endsAt: Date; allDay: boolean; visibility: "personal" | "shared"; projectId: string; categoryId: string; reminderMinutes: string };

const ZONE = "America/Sao_Paulo";
const REMINDER_OPTIONS = [
  { value: "", label: "Sem lembrete" }, { value: "0", label: "No horário do evento" },
  { value: "5", label: "5 minutos antes" }, { value: "10", label: "10 minutos antes" },
  { value: "15", label: "15 minutos antes" }, { value: "30", label: "30 minutos antes" },
  { value: "60", label: "1 hora antes" }, { value: "1440", label: "1 dia antes" },
];
const VIEW_OPTIONS = [{ value: "day", label: "Dia" }, { value: "week", label: "Semana" }, { value: "month", label: "Mês" }];
const pad = (value: number) => String(value).padStart(2, "0");
const dayKey = (date: Date) => `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
const dateFromKey = (key: string) => { const [year, month, day] = key.split("-").map(Number); return new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, day ?? 1)); };
const startOfDay = (date: Date) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
const addDays = (date: Date, amount: number) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + amount));
const weekStart = (date: Date) => addDays(startOfDay(date), -((date.getUTCDay() + 6) % 7));
const hourLabel = (hour: number) => `${pad(hour)}:00`;
const formatClock = (value: string) => new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: ZONE }).format(new Date(value));
const formatFullDate = (date: Date) => new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(date);
const formatPeriod = (date: Date, view: ViewMode) => new Intl.DateTimeFormat("pt-BR", view === "month" ? { month: "long", year: "numeric", timeZone: "UTC" } : { month: "short", year: "numeric", timeZone: "UTC" }).format(date);

type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number };
function zonedParts(date: Date): ZonedParts {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute"), second: get("second") };
}
function zonedDateKey(date: Date) { const { year, month, day } = zonedParts(date); return `${year}-${pad(month)}-${pad(day)}`; }
function zonedWallTime(date: Date, hour: number, minute = 0, second = 0) {
  const target = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, minute, second);
  let instant = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const local = zonedParts(new Date(instant));
    const represented = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
    instant += target - represented;
  }
  return new Date(instant);
}
function zonedDayStart(date: Date) { return zonedWallTime(date, 0); }
function pickerDateFromInstant(instant: Date) {
  const local = zonedParts(instant);
  return new Date(local.year, local.month - 1, local.day, local.hour, local.minute, local.second, instant.getMilliseconds());
}
function pickerDateForDay(date: Date, hour = 0, minute = 0) {
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour, minute, 0, 0);
}
function pickerDateToInstant(date: Date) {
  const calendarDate = dateFromKey(`${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`);
  return zonedWallTime(calendarDate, date.getHours(), date.getMinutes(), date.getSeconds());
}
function startOfPickerDay(date: Date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
function addPickerDays(date: Date, amount: number) { return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount); }

function createDraft(date = pickerDateFromInstant(new Date()), exactTime = false): Draft {
  const startsAt = new Date(date);
  if (!exactTime) {
    startsAt.setSeconds(0, 0);
    if (startsAt.getHours() === 0 && startsAt.getMinutes() === 0) startsAt.setHours(9, 0, 0, 0);
    else if (startsAt.getMinutes() === 0) startsAt.setHours(startsAt.getHours() + 1);
    else if (startsAt.getMinutes() < 30) startsAt.setMinutes(30);
    else { startsAt.setHours(startsAt.getHours() + 1, 0, 0, 0); }
  }
  const endsAt = new Date(startsAt.getTime() + 60 * 60_000);
  return { title: "", description: "", startsAt, endsAt, allDay: false, visibility: "personal", projectId: "", categoryId: "", reminderMinutes: "" };
}

function EventDraggable({ event, top, height, lane, lanes, onOpen, onResize }: { event: AgendaEvent; top: number; height: number; lane: number; lanes: number; onOpen: () => void; onResize: (endsAt: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: event.id, disabled: !event.canEdit, data: { event } });
  const resize = useRef<{ pointerId: number; y: number; height: number } | null>(null);
  const [resizingHeight, setResizingHeight] = useState<number | null>(null);
  const style: CSSProperties = {
    position: "absolute", top, height: resizingHeight ?? height, left: `calc(${lane * (100 / lanes)}% + 2px)`, width: `calc(${100 / lanes}% - 4px)`,
    transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
    transition: isDragging ? undefined : "transform 160ms ease, top 160ms ease, height 160ms ease",
    zIndex: isDragging ? 20 : 2,
  };
  function beginResize(eventPointer: ReactPointerEvent<HTMLSpanElement>) {
    if (!event.canEdit) return;
    eventPointer.preventDefault(); eventPointer.stopPropagation();
    resize.current = { pointerId: eventPointer.pointerId, y: eventPointer.clientY, height: resizingHeight ?? height };
    eventPointer.currentTarget.setPointerCapture(eventPointer.pointerId);
  }
  function moveResize(eventPointer: ReactPointerEvent<HTMLSpanElement>) {
    if (!resize.current || resize.current.pointerId !== eventPointer.pointerId) return;
    eventPointer.stopPropagation();
    setResizingHeight(Math.max(24, resize.current.height + eventPointer.clientY - resize.current.y));
  }
  function endResize(eventPointer: ReactPointerEvent<HTMLSpanElement>) {
    if (!resize.current || resize.current.pointerId !== eventPointer.pointerId) return;
    eventPointer.stopPropagation();
    const nextHeight = Math.max(24, resize.current.height + eventPointer.clientY - resize.current.y);
    const durationMinutes = Math.max(15, Math.round((nextHeight / (64 / 60)) / 15) * 15);
    const endsAt = new Date(new Date(event.startsAt).getTime() + durationMinutes * 60_000).toISOString();
    resize.current = null; setResizingHeight(null); onResize(endsAt);
  }
  return <button ref={setNodeRef} type="button" style={style} {...attributes} {...listeners} onClick={onOpen}
    aria-label={`${event.title}, ${formatClock(event.startsAt)}${event.canEdit ? ", arraste para mover; use o puxador inferior para alterar a duração" : ""}`}
    className={`touch-none overflow-hidden rounded-sm border-l-[3px] px-1.5 py-1 text-left text-[11px] leading-4 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring ${event.canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"} ${isDragging ? "opacity-35" : ""} bg-primary/10 text-foreground`}
    onKeyDown={(keyboardEvent) => { if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") onOpen(); }}
    >
      <span className="block truncate font-semibold">{event.title}</span>
      <span className="block truncate text-[10px] text-muted-foreground">{formatClock(event.startsAt)}{event.visibility === "shared" ? ` · ${event.projectName ?? "Compartilhado"}` : ""}</span>
      {event.canEdit && <span aria-hidden="true" onPointerDown={beginResize} onPointerMove={moveResize} onPointerUp={endResize} onPointerCancel={endResize} onClick={(pointerEvent) => pointerEvent.stopPropagation()} className="absolute inset-x-0 bottom-0 z-20 h-2 cursor-ns-resize touch-none"/>}
    </button>;
}

function MonthEventDraggable({ event, onOpen }: { event: AgendaEvent; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: event.id, disabled: !event.canEdit, data: { event } });
  return <button ref={setNodeRef} type="button" {...attributes} {...listeners} onClick={onOpen} style={{ transform: transform ? `translate3d(${transform.x}px,${transform.y}px,0)` : undefined, borderColor: event.category?.color ?? "var(--primary)" }} className={`block w-full touch-none truncate rounded-sm border-l-2 bg-primary/10 px-1 py-0.5 text-left text-[9px] font-medium ${isDragging ? "opacity-35" : ""}`}>
    {event.title}
  </button>;
}

function DropSlot({ id, style, onClick }: { id: string; style: CSSProperties; onClick: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return <button ref={setNodeRef} type="button" onClick={onClick} aria-label="Criar evento neste horário" style={style}
    className={`absolute left-0 right-0 z-0 border-t border-border/65 text-left ${isOver ? "bg-primary/10" : "hover:bg-primary/[0.04]"}`} />;
}

function Modal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return <div className="fixed inset-0 z-[80] grid place-items-center bg-black/55 p-3 backdrop-blur-sm sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label={title} className={`max-h-[min(92dvh,900px)] w-full overflow-y-auto rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl sm:p-6 ${wide ? "max-w-2xl" : "max-w-lg"}`}>
      <div className="mb-5 flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">{title}</h2><button type="button" onClick={onClose} aria-label="Fechar" className="rounded-md p-2 text-muted-foreground hover:bg-secondary"><X size={17}/></button></div>
      {children}
    </section>
  </div>;
}

export default function CalendarClient({ initialToday }: { initialToday: string }) {
  const queryClient = useQueryClient();
  const [focusDate, setFocusDate] = useState(() => dateFromKey(initialToday));
  const [view, setView] = useState<ViewMode>("week");
  const [viewPreferenceLoaded, setViewPreferenceLoaded] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [projects, setProjects] = useState<CalendarProject[]>([]);
  const [showEditor, setShowEditor] = useState(false);
  const [showCategoryEditor, setShowCategoryEditor] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<AgendaEvent | null>(null);
  const [draft, setDraft] = useState<Draft>(() => createDraft());
  const [categoryDraft, setCategoryDraft] = useState({ id: "", name: "", color: "#80664A" });
  const [saving, setSaving] = useState(false);
  const [visibilityFilter, setVisibilityFilter] = useState<"all" | "personal" | "shared">("all");
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [projectFilter, setProjectFilter] = useState("");
  const [activeDrag, setActiveDrag] = useState<AgendaEvent | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [now, setNow] = useState<Date | null>(null);

  const week = useMemo(() => weekStart(focusDate), [focusDate]);
  const monthStart = useMemo(() => weekStart(new Date(Date.UTC(focusDate.getUTCFullYear(), focusDate.getUTCMonth(), 1))), [focusDate]);
  const monthEnd = useMemo(() => addDays(weekStart(new Date(Date.UTC(focusDate.getUTCFullYear(), focusDate.getUTCMonth() + 1, 0))), 7), [focusDate]);
  const visibleRange = useMemo(() => view === "month" ? [monthStart, monthEnd] as const : view === "week" ? [week, addDays(week, 7)] as const : [startOfDay(focusDate), addDays(startOfDay(focusDate), 1)] as const, [focusDate, monthEnd, monthStart, view, week]);
  const today = useMemo(() => dateFromKey(initialToday), [initialToday]);
  const todayWeek = useMemo(() => weekStart(today), [today]);
  const eventQueryKey = ["agenda", "events", visibleRange[0].toISOString(), visibleRange[1].toISOString(), todayWeek.toISOString()] as const;
  const eventsQuery = useQuery({
    queryKey: eventQueryKey,
    queryFn: async () => {
      const ranges = new Map<string, [Date, Date]>();
      const visibleFrom = zonedDayStart(visibleRange[0]);
      const visibleTo = zonedDayStart(visibleRange[1]);
      const todayFrom = zonedDayStart(todayWeek);
      const todayTo = zonedDayStart(addDays(todayWeek, 7));
      ranges.set(`${visibleFrom.toISOString()}_${visibleTo.toISOString()}`, [visibleFrom, visibleTo]);
      ranges.set(`${todayFrom.toISOString()}_${todayTo.toISOString()}`, [todayFrom, todayTo]);
      const batches = await Promise.all([...ranges.values()].map(async ([from, to]) => {
        const response = await fetch(`${API_BASE_PATH}/calendar/events?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`, { credentials: "include", cache: "no-store" });
        if (!response.ok) throw new Error("calendar-fetch");
        return response.json() as Promise<AgendaEvent[]>;
      }));
      const unique = new Map<string, AgendaEvent>();
      batches.flat().forEach((event) => unique.set(event.id, event));
      return [...unique.values()];
    },
    refetchOnWindowFocus: true,
  });
  const events = eventsQuery.data ?? [];
  const loading = eventsQuery.isLoading;
  const error = eventsQuery.isError;

  const loadEvents = useCallback(() => queryClient.invalidateQueries({ queryKey: ["agenda", "events"] }), [queryClient]);

  const load = useCallback(async () => {
    try {
      await loadEvents();
      const [categoryResponse, projectResponse] = await Promise.all([
        fetch(`${API_BASE_PATH}/calendar/categories`, { credentials: "include", cache: "no-store" }),
        fetch(`${API_BASE_PATH}/calendar/projects`, { credentials: "include", cache: "no-store" }),
      ]);
      if (categoryResponse.ok) setCategories(await categoryResponse.json());
      if (projectResponse.ok) setProjects(await projectResponse.json());
    } catch {
      toast.error("Não foi possível carregar a Agenda.");
    }
  }, [loadEvents]);

  useEffect(() => { void load(); }, [load]);
  useLayoutEffect(() => {
    const savedView = window.localStorage.getItem(AGENDA_VIEW_STORAGE_KEY);
    if (savedView === "day" || savedView === "week" || savedView === "month") setView(savedView);
    setViewPreferenceLoaded(true);
  }, []);
  useEffect(() => {
    if (viewPreferenceLoaded) window.localStorage.setItem(AGENDA_VIEW_STORAGE_KEY, view);
  }, [view, viewPreferenceLoaded]);
  useEffect(() => { setNow(new Date()); }, []);
  useEffect(() => {
    const eventId = new URLSearchParams(window.location.search).get("event");
    if (!eventId || !events.length) return;
    const event = events.find((item) => item.id === eventId);
    if (event) openEdit(event);
    window.history.replaceState({}, "", window.location.pathname);
  }, [events]);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const sync = () => setIsMobile(media.matches);
    sync(); media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const unsubscribers = projects.map((project) => subscribeToProject(project.id, (message: RealtimeMessage) => {
      if (message.type !== "project.changed") return;
      if (message.scope === "agenda") void loadEvents().catch(() => toast.error("Não foi possível sincronizar a Agenda."));
      if (message.scope === "members") void load();
    }));
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [load, loadEvents, projects]);

  const displayedDays = useMemo(() => {
    if (view === "day") return [startOfDay(focusDate)];
    if (view === "week") return Array.from({ length: 7 }, (_, index) => addDays(week, index));
    return [];
  }, [focusDate, isMobile, view, week]);
  const filteredEvents = events.filter((event) =>
    (visibilityFilter === "all" || event.visibility === visibilityFilter) &&
    (!projectFilter || event.projectId === projectFilter) &&
    (!categoryFilter.length || categoryFilter.includes(event.category?.id ?? ""))
  );
  const dayEvents = (date: Date) => {
    const dayStart = zonedDayStart(date).getTime(); const dayEnd = zonedDayStart(addDays(date, 1)).getTime();
    return filteredEvents.filter((event) => new Date(event.startsAt).getTime() < dayEnd && new Date(event.endsAt).getTime() > dayStart);
  };
  const todayStart = zonedDayStart(today);
  const todayEnd = zonedDayStart(addDays(today, 1));
  const weekRangeStart = zonedDayStart(todayWeek);
  const weekRangeEnd = zonedDayStart(addDays(todayWeek, 7));
  const todayEvents = events.filter((event) => new Date(event.startsAt) < todayEnd && new Date(event.endsAt) > todayStart);
  const weekEvents = events.filter((event) => new Date(event.startsAt) < weekRangeEnd && new Date(event.endsAt) > weekRangeStart);
  const nextEvents = events.filter((event) => now && new Date(event.startsAt) >= now).sort((first, second) => first.startsAt.localeCompare(second.startsAt)).slice(0, 5);
  const periodLabel = view === "day" ? formatFullDate(focusDate) : view === "week" ? `${formatPeriod(week, "month")} · ${pad(week.getUTCDate())}–${pad(addDays(week, 6).getUTCDate())}` : formatPeriod(focusDate, "month");
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 8 } }));

  function openCreate(date = pickerDateFromInstant(new Date()), exactTime = false) { setSelectedEvent(null); setDraft(createDraft(date, exactTime)); setShowEditor(true); }
  function openEdit(event: AgendaEvent) {
    setSelectedEvent(event);
    setDraft({ title: event.title, description: event.description ?? "", startsAt: pickerDateFromInstant(new Date(event.startsAt)), endsAt: pickerDateFromInstant(new Date(event.endsAt)), allDay: event.allDay, visibility: event.visibility, projectId: event.projectId ?? "", categoryId: event.category?.id ?? "", reminderMinutes: event.reminderMinutes == null ? "" : String(event.reminderMinutes) });
    setShowEditor(true);
  }
  function changePeriod(direction: -1 | 1) {
    setFocusDate((current) => view === "day" ? addDays(current, direction) : view === "week" ? addDays(current, direction * 7) : new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + direction, 1)));
  }

  async function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.endsAt <= draft.startsAt) { toast.error("O término deve ser posterior ao início."); return; }
    if (draft.visibility === "shared" && !draft.projectId) { toast.error("Escolha o projeto para compartilhar o evento."); return; }
    setSaving(true);
    const startsAt = pickerDateToInstant(draft.startsAt);
    const endsAt = pickerDateToInstant(draft.endsAt);
    const payload = { title: draft.title.trim(), description: draft.description.trim() || null, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), allDay: draft.allDay, visibility: draft.visibility, projectId: draft.visibility === "shared" ? draft.projectId : null, categoryId: draft.categoryId || null, reminderMinutes: draft.reminderMinutes === "" ? null : Number(draft.reminderMinutes) };
    try {
      if (!selectedEvent) {
        const response = await fetch(`${API_BASE_PATH}/calendar/events`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        if (!response.ok) throw new Error("save");
      } else if (selectedEvent.canEdit) {
        const response = await fetch(`${API_BASE_PATH}/calendar/events/${selectedEvent.id}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        if (!response.ok) throw new Error("save");
      } else {
        const [categoryResponse, reminderResponse] = await Promise.all([
          fetch(`${API_BASE_PATH}/calendar/events/${selectedEvent.id}/category`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categoryId: payload.categoryId }) }),
          fetch(`${API_BASE_PATH}/calendar/events/${selectedEvent.id}/reminder`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ minutesBefore: payload.reminderMinutes }) }),
        ]);
        if (!categoryResponse.ok || !reminderResponse.ok) throw new Error("save");
      }
      toast.success(selectedEvent ? "Evento atualizado." : "Evento criado.");
      setShowEditor(false); setSelectedEvent(null); await load();
    } catch { toast.error("Não foi possível salvar o evento. Confira os dados e suas permissões."); }
    finally { setSaving(false); }
  }

  async function deleteEvent() {
    if (!selectedEvent) return;
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/calendar/events/${selectedEvent.id}`, { method: "DELETE", credentials: "include" });
      if (!response.ok) throw new Error();
      queryClient.setQueryData<AgendaEvent[]>(eventQueryKey, (items = []) => items.filter((item) => item.id !== selectedEvent.id));
      setShowDeleteConfirm(false); setShowEditor(false); setSelectedEvent(null); toast.success("Evento excluído.");
    } catch { toast.error("Não foi possível excluir o evento."); }
    finally { setSaving(false); }
  }

  async function moveEvent(active: AgendaEvent, overId: string) {
    const match = overId.match(/^(?:slot|month):([0-9]{4}-[0-9]{2}-[0-9]{2})(?::([0-9]{1,2}))?$/);
    if (!match) return;
    const [, date, hour] = match;
    const [year, month, day] = date!.split("-").map(Number);
    const start = new Date(active.startsAt);
    const duration = new Date(active.endsAt).getTime() - start.getTime();
    const startTime = zonedParts(start);
    const moved = zonedWallTime(dateFromKey(`${year}-${pad(month!)}-${pad(day!)}`), hour ? Number(hour) : startTime.hour, hour ? 0 : startTime.minute);
    const optimistic = { ...active, startsAt: moved.toISOString(), endsAt: new Date(moved.getTime() + duration).toISOString() };
    queryClient.setQueryData<AgendaEvent[]>(eventQueryKey, (items = []) => items.map((item) => item.id === active.id ? optimistic : item));
    try {
      const response = await fetch(`${API_BASE_PATH}/calendar/events/${active.id}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ startsAt: optimistic.startsAt, endsAt: optimistic.endsAt }) });
      if (!response.ok) throw new Error();
      await queryClient.invalidateQueries({ queryKey: ["agenda", "events"] });
    } catch { queryClient.setQueryData<AgendaEvent[]>(eventQueryKey, (items = []) => items.map((item) => item.id === active.id ? active : item)); toast.error("O evento voltou ao horário anterior porque a alteração não foi salva."); }
  }

  async function resizeEvent(active: AgendaEvent, endsAt: string) {
    const previous = active.endsAt;
    queryClient.setQueryData<AgendaEvent[]>(eventQueryKey, (items = []) => items.map((item) => item.id === active.id ? { ...item, endsAt } : item));
    try {
      const response = await fetch(`${API_BASE_PATH}/calendar/events/${active.id}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endsAt }) });
      if (!response.ok) throw new Error();
    } catch { queryClient.setQueryData<AgendaEvent[]>(eventQueryKey, (items = []) => items.map((item) => item.id === active.id ? { ...item, endsAt: previous } : item)); toast.error("Não foi possível salvar a nova duração."); }
  }

  function startDrag(event: { active: { data: { current?: Record<string, unknown> } } }) {
    setActiveDrag(event.active.data.current?.event as AgendaEvent);
  }

  function endDrag(event: DragEndEvent) {
    if (activeDrag && event.over) void moveEvent(activeDrag, String(event.over.id));
    setActiveDrag(null);
  }

  async function saveCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/calendar/categories${categoryDraft.id ? `/${categoryDraft.id}` : ""}`, { method: categoryDraft.id ? "PATCH" : "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: categoryDraft.name, color: categoryDraft.color }) });
      if (!response.ok) throw new Error();
      setCategoryDraft({ id: "", name: "", color: "#80664A" });
      const categoriesResponse = await fetch(`${API_BASE_PATH}/calendar/categories`, { credentials: "include" });
      if (categoriesResponse.ok) setCategories(await categoriesResponse.json());
      toast.success("Categoria salva.");
    } catch { toast.error("Não foi possível salvar a categoria."); }
    finally { setSaving(false); }
  }

  async function removeCategory(id: string) {
    try {
      const response = await fetch(`${API_BASE_PATH}/calendar/categories/${id}`, { method: "DELETE", credentials: "include" });
      if (!response.ok) throw new Error();
      setCategories((items) => items.filter((item) => item.id !== id));
      setCategoryFilter((items) => items.filter((item) => item !== id));
      if (categoryDraft.id === id) setCategoryDraft({ id: "", name: "", color: "#80664A" });
      await load(); toast.success("Categoria excluída. Os eventos foram mantidos.");
    } catch { toast.error("Não foi possível excluir a categoria."); }
  }

  function renderTimedDay(date: Date, dayIndex: number) {
    const currentDayKey = dayKey(date);
    const eventsForDay = dayEvents(date).filter((event) => !event.allDay);
    const lanes: Array<{ end: number; items: AgendaEvent[] }> = [];
    const positioned = eventsForDay.slice().sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map((event) => {
      const start = zonedParts(new Date(event.startsAt)); const end = zonedParts(new Date(event.endsAt));
      const startMinutes = zonedDateKey(new Date(event.startsAt)) === currentDayKey ? start.hour * 60 + start.minute : 0;
      const endMinutes = zonedDateKey(new Date(event.endsAt)) !== currentDayKey ? 1440 : Math.max(startMinutes + 30, end.hour * 60 + end.minute);
      let lane = lanes.findIndex((column) => column.end <= startMinutes);
      if (lane < 0) lane = lanes.length;
      if (!lanes[lane]) lanes[lane] = { end: endMinutes, items: [event] };
      else { lanes[lane]!.end = endMinutes; lanes[lane]!.items.push(event); }
      return { event, startMinutes, endMinutes, lane };
    });
    const laneCount = Math.max(1, lanes.length);
    return <div key={dayKey(date)} className="relative h-[960px] min-w-[108px] flex-1 border-l border-border first:border-l-0" style={{ backgroundImage: "repeating-linear-gradient(to bottom, transparent 0, transparent 63px, var(--border) 64px)" }}>
      {Array.from({ length: 15 }, (_, index) => <DropSlot key={index} id={`slot:${dayKey(date)}:${index + 7}`} style={{ top: index * 64, height: 64 }} onClick={() => openCreate(pickerDateForDay(date, index + 7), true)} />)}
      {now && zonedDateKey(now) === currentDayKey && (() => { const currentTime = zonedParts(now); const minutes = currentTime.hour * 60 + currentTime.minute - 420; return minutes >= 0 && minutes <= 900 ? <div className="pointer-events-none absolute left-0 right-0 z-10 border-t border-primary" style={{ top: minutes * (64 / 60) }}><span className="absolute -left-1 -top-1 size-2 rounded-full bg-primary"/></div> : null; })()}
      {positioned.map(({ event, startMinutes, endMinutes, lane }) => {
        const visibleStart = Math.max(420, startMinutes); const visibleEnd = Math.min(1320, endMinutes);
        if (visibleEnd <= visibleStart) return null;
        const top = (visibleStart - 420) * (64 / 60); const height = Math.max(32, (visibleEnd - visibleStart) * (64 / 60));
        return <EventDraggable key={event.id} event={event} top={top} height={height} lane={lane} lanes={laneCount} onOpen={() => openEdit(event)} onResize={(endsAt) => void resizeEvent(event, endsAt)} />;
      })}
      <span className="sr-only">Coluna {dayIndex + 1} da semana</span>
    </div>;
  }

  return <div className="flex min-h-0 flex-1 flex-col gap-5 pb-8">
    <PageHeader eyebrow="Seu tempo" icon={CalendarDays} title="Agenda" description="Compromissos pessoais e do time, em um só lugar." actions={<Button onClick={() => openCreate()}><Plus size={15}/>Novo evento</Button>} />

    <section aria-label="Resumo dos compromissos" className="grid grid-cols-1 divide-y divide-border border-y border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      <div className="py-3 sm:pr-5"><p className="text-xs text-muted-foreground">Hoje</p><p className="mt-1 text-xl font-semibold tabular-nums">{todayEvents.length}<span className="ml-2 text-xs font-normal text-muted-foreground">{todayEvents.length === 1 ? "compromisso" : "compromissos"}</span></p></div>
      <div className="py-3 sm:px-5"><p className="text-xs text-muted-foreground">Nesta semana</p><p className="mt-1 text-xl font-semibold tabular-nums">{weekEvents.length}<span className="ml-2 text-xs font-normal text-muted-foreground">{weekEvents.length === 1 ? "compromisso" : "compromissos"}</span></p></div>
      <div className="min-w-0 py-3 sm:pl-5"><p className="text-xs text-muted-foreground">Próximo compromisso</p><p className="mt-1 truncate text-sm font-semibold">{nextEvents[0]?.title ?? "Agenda livre"}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{nextEvents[0] ? `${formatFullDate(dateFromKey(zonedDateKey(new Date(nextEvents[0].startsAt))))}, ${formatClock(nextEvents[0].startsAt)}` : "Nenhum evento próximo"}</p></div>
    </section>

    <section className="min-w-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-3 sm:px-4">
        <div className="mr-auto flex items-center gap-1.5"><button type="button" aria-label="Período anterior" onClick={() => changePeriod(-1)} className="grid size-8 place-items-center rounded-md border border-border text-muted-foreground hover:bg-secondary hover:text-foreground"><ChevronLeft size={16}/></button><button type="button" onClick={() => setFocusDate(today)} className="h-8 rounded-md border border-border px-2.5 text-xs font-medium hover:bg-secondary">Hoje</button><button type="button" aria-label="Próximo período" onClick={() => changePeriod(1)} className="grid size-8 place-items-center rounded-md border border-border text-muted-foreground hover:bg-secondary hover:text-foreground"><ChevronRight size={16}/></button><h2 className="ml-2 min-w-0 truncate text-sm font-semibold capitalize">{periodLabel}</h2></div>
        <div role="group" aria-label="Visualização da Agenda" className="flex items-center rounded-md border border-border bg-background p-0.5">{VIEW_OPTIONS.map((option) => <button key={option.value} type="button" aria-pressed={view === option.value} onClick={() => setView(option.value as ViewMode)} className={`h-7 rounded px-2.5 text-xs transition-colors ${view === option.value ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}`}>{option.label}</button>)}</div>
        <Button variant="ghost" size="sm" onClick={() => setShowCategoryEditor(true)}><Tag size={14}/>Categorias</Button>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-1 rounded-md bg-background p-0.5" role="group" aria-label="Tipo de evento">{([ ["all", "Todos"], ["personal", "Pessoais"], ["shared", "Compartilhados"] ] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={visibilityFilter === key} onClick={() => setVisibilityFilter(key)} className={`rounded px-2 py-1 text-[11px] ${visibilityFilter === key ? "bg-secondary font-medium text-foreground" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>)}</div>
        {projects.length > 0 && <Select aria-label="Filtrar por projeto" value={projectFilter} onValueChange={setProjectFilter} size="sm" options={[{ value: "", label: "Todos os projetos" }, ...projects.map((project) => ({ value: project.id, label: project.name }))]} />}
        {categories.map((category) => <button type="button" key={category.id} aria-pressed={categoryFilter.includes(category.id)} onClick={() => setCategoryFilter((current) => current.includes(category.id) ? current.filter((id) => id !== category.id) : [...current, category.id])} className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] transition ${categoryFilter.includes(category.id) ? "border-primary/50 bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}><span className="size-2 rounded-full" style={{ backgroundColor: category.color }}/>{category.name}</button>)}
      </div>

      {error ? <div className="grid min-h-80 place-items-center p-6 text-center"><div><p className="text-sm font-medium">A Agenda não carregou</p><Button variant="secondary" className="mt-3" onClick={() => void load()}>Tentar novamente</Button></div></div> : loading ? <div role="status" className="grid min-h-80 place-items-center text-sm text-muted-foreground">Carregando compromissos…</div> : view === "month" ? (
        <DndContext id="calendar-month-view-dnd" sensors={sensors} onDragStart={startDrag} onDragCancel={() => setActiveDrag(null)} onDragEnd={endDrag}>
        <div className="grid grid-cols-7">
          {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((label) => <div key={label} className="border-b border-border py-2 text-center text-[10px] font-medium text-muted-foreground">{label}</div>)}
          {Array.from({ length: Math.round((monthEnd.getTime() - monthStart.getTime()) / 86400000) }, (_, index) => addDays(monthStart, index)).map((date) => {
            const items = dayEvents(date); const currentMonth = date.getUTCMonth() === focusDate.getUTCMonth();
            return <div key={dayKey(date)} className={`group relative min-h-24 overflow-hidden border-b border-r border-border p-1.5 sm:min-h-32 sm:p-2 ${!currentMonth ? "bg-background/40" : ""}`} onDoubleClick={() => openCreate(pickerDateForDay(date, 9))}>
              <DropSlot id={`month:${dayKey(date)}`} style={{ inset: 0 }} onClick={() => openCreate(pickerDateForDay(date, 9))} />
              <button type="button" onClick={() => openCreate(pickerDateForDay(date, 9))} className={`relative z-[1] grid size-6 place-items-center rounded-full text-xs ${dayKey(date) === dayKey(today) ? "bg-primary font-semibold text-primary-foreground" : currentMonth ? "text-foreground" : "text-muted-foreground"}`}>{date.getUTCDate()}</button>
              <div className="relative z-[1] mt-1 space-y-0.5">{items.slice(0, isMobile ? 1 : 3).map((item) => <MonthEventDraggable key={item.id} event={item} onOpen={() => openEdit(item)}/>)}{items.length > (isMobile ? 1 : 3) && <p className="px-1 text-[9px] text-muted-foreground">+{items.length - (isMobile ? 1 : 3)} eventos</p>}</div>
            </div>;
          })}
        </div>
        <DragOverlay>{activeDrag && <div className="rounded-sm border-l-4 border-primary bg-card px-2 py-2 text-xs font-semibold text-foreground shadow-xl">{activeDrag.title}</div>}</DragOverlay>
        </DndContext>
      ) : (
        <DndContext id="calendar-week-view-dnd" sensors={sensors} onDragStart={startDrag} onDragCancel={() => setActiveDrag(null)} onDragEnd={endDrag}>
          <div className="overflow-x-auto">
            <div style={{ minWidth: view === "week" ? (isMobile ? 810 : 900) : isMobile ? 360 : 520 }}>
              <div className="grid border-b border-border" style={{ gridTemplateColumns: `54px repeat(${displayedDays.length}, minmax(0, 1fr))` }}>
                <div className="border-r border-border"/>
                {displayedDays.map((date) => <button key={dayKey(date)} type="button" onClick={() => setFocusDate(date)} className={`border-r border-border px-2 py-2.5 text-center ${dayKey(date) === dayKey(today) ? "text-primary" : "text-muted-foreground"}`}><span className="block text-[10px] uppercase">{new Intl.DateTimeFormat("pt-BR", { weekday: "short", timeZone: "UTC" }).format(date).replace(".", "")}</span><span className="mx-auto mt-1 grid size-7 place-items-center rounded-full text-sm font-semibold" style={dayKey(date) === dayKey(today) ? { background: "var(--primary)", color: "var(--primary-foreground)" } : undefined}>{date.getUTCDate()}</span></button>)}
              </div>
              <div className="grid border-b border-border" style={{ gridTemplateColumns: `54px repeat(${displayedDays.length}, minmax(0, 1fr))` }}>
                <div className="flex items-center justify-end border-r border-border px-2 py-1 text-[9px] text-muted-foreground">Dia todo</div>
                {displayedDays.map((date) => <div key={dayKey(date)} className="min-h-9 border-r border-border px-1 py-1">{dayEvents(date).filter((event) => event.allDay).map((event) => <button key={event.id} type="button" onClick={() => openEdit(event)} className="mb-0.5 block w-full truncate rounded-sm border-l-2 bg-primary/10 px-1.5 py-1 text-left text-[10px] font-medium" style={{ borderColor: event.category?.color ?? "var(--primary)" }}>{event.title}</button>)}<button type="button" onClick={() => { const at = pickerDateForDay(date); const end = addPickerDays(at, 1); setDraft({ ...createDraft(at, true), allDay: true, startsAt: at, endsAt: end }); setSelectedEvent(null); setShowEditor(true); }} className="sr-only">Criar evento de dia inteiro</button></div>)}
              </div>
              <div className="grid max-h-[min(68dvh,760px)] overflow-y-auto" style={{ gridTemplateColumns: `54px repeat(${displayedDays.length}, minmax(0, 1fr))` }}>
                <div className="relative h-[960px] border-r border-border">{Array.from({ length: 15 }, (_, index) => <span key={index} className="absolute right-2 -translate-y-1/2 text-[9px] text-muted-foreground" style={{ top: index * 64 }}>{hourLabel(index + 7)}</span>)}</div>
                {displayedDays.map((date, index) => renderTimedDay(date, index))}
              </div>
            </div>
          </div>
          <DragOverlay>{activeDrag && <div className="w-52 rounded-sm border-l-4 border-primary bg-card px-2 py-2 text-xs font-semibold text-foreground shadow-xl"><span className="block truncate">{activeDrag.title}</span><span className="mt-1 block text-[10px] font-normal text-muted-foreground">Solte no novo horário</span></div>}</DragOverlay>
        </DndContext>
      )}
    </section>

    <section className="space-y-2.5" aria-labelledby="upcoming-title">
      <div className="flex items-center justify-between"><h2 id="upcoming-title" className="text-sm font-semibold">Próximos compromissos</h2><span className="text-xs text-muted-foreground">{nextEvents.length}</span></div>
      {nextEvents.length ? <div className="divide-y divide-border border-y border-border">{nextEvents.map((event) => <button key={event.id} type="button" onClick={() => openEdit(event)} className="flex w-full min-w-0 items-center gap-3 py-3 text-left hover:bg-secondary/30">
        <span className="grid size-10 shrink-0 place-items-center rounded-md border border-border text-center"><span className="text-[9px] text-muted-foreground">{new Intl.DateTimeFormat("pt-BR", { month: "short", timeZone: "UTC" }).format(dateFromKey(zonedDateKey(new Date(event.startsAt)))).replace(".", "")}</span><span className="text-sm font-semibold leading-4">{new Intl.DateTimeFormat("pt-BR", { day: "2-digit", timeZone: "UTC" }).format(dateFromKey(zonedDateKey(new Date(event.startsAt))))}</span></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{event.title}</span><span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground"><span>{event.allDay ? "Dia inteiro" : `${formatClock(event.startsAt)}–${formatClock(event.endsAt)}`}</span>{event.visibility === "shared" && <span className="inline-flex items-center gap-1"><Users size={11}/>{event.projectName}</span>}{event.category && <span className="inline-flex items-center gap-1"><i className="size-1.5 rounded-full" style={{ backgroundColor: event.category.color }}/>{event.category.name}</span>}</span></span>
        {event.visibility === "shared" && <FolderKanban size={14} className="shrink-0 text-muted-foreground"/>}
      </button>)}</div> : <p className="border-y border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">Nenhum compromisso futuro. Use “Novo evento” para reservar um horário.</p>}
    </section>

    {showEditor && <Modal title={selectedEvent ? (selectedEvent.canEdit ? "Editar evento" : "Detalhes do evento") : "Novo evento"} onClose={() => { setShowEditor(false); setSelectedEvent(null); }} wide>
      <form onSubmit={saveEvent} className="space-y-4">
        <label className="block space-y-1.5 text-xs font-medium">Título<input autoFocus required maxLength={160} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} disabled={Boolean(selectedEvent && !selectedEvent.canEdit)} className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm font-normal outline-none focus:border-primary" placeholder="Ex.: Revisão semanal"/></label>
        <label className="block space-y-1.5 text-xs font-medium">Descrição <span className="font-normal text-muted-foreground">(opcional)</span><textarea maxLength={2000} rows={3} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} disabled={Boolean(selectedEvent && !selectedEvent.canEdit)} className="w-full resize-y rounded-md border border-input bg-background px-3 py-2.5 text-sm font-normal outline-none focus:border-primary"/></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1.5 text-xs font-medium">Início<DatePicker selected={draft.startsAt} onChange={(date: Date | null) => { if (!date) return; const startsAt = draft.allDay ? startOfPickerDay(date) : date; const endsAt = draft.allDay ? addPickerDays(startsAt, 1) : new Date(date.getTime() + Math.max(15 * 60_000, draft.endsAt.getTime() - draft.startsAt.getTime())); setDraft({ ...draft, startsAt, endsAt }); }} showTimeSelect={!draft.allDay} timeIntervals={15} timeCaption="Horário" dateFormat={draft.allDay ? "dd/MM/yyyy" : "dd/MM/yyyy HH:mm"} className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm font-normal outline-none focus:border-primary" disabled={Boolean(selectedEvent && !selectedEvent.canEdit)} /></label><label className="space-y-1.5 text-xs font-medium">Término<DatePicker selected={draft.endsAt} onChange={(date: Date | null) => { if (!date) return; let endsAt = draft.allDay ? startOfPickerDay(date) : date; if (draft.allDay && endsAt <= draft.startsAt) endsAt = addPickerDays(draft.startsAt, 1); setDraft({ ...draft, endsAt }); }} showTimeSelect={!draft.allDay} timeIntervals={15} timeCaption="Horário" dateFormat={draft.allDay ? "dd/MM/yyyy" : "dd/MM/yyyy HH:mm"} minDate={draft.startsAt} className="w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm font-normal outline-none focus:border-primary" disabled={Boolean(selectedEvent && !selectedEvent.canEdit)} /></label></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.allDay} onChange={(event) => {
          const allDay = event.target.checked;
          if (allDay) {
            const startsAt = startOfPickerDay(draft.startsAt);
            setDraft({ ...draft, allDay, startsAt, endsAt: addPickerDays(startsAt, 1) });
          } else setDraft({ ...draft, allDay, endsAt: new Date(draft.startsAt.getTime() + 60 * 60_000) });
        }} disabled={Boolean(selectedEvent && !selectedEvent.canEdit)} className="size-4 accent-[var(--primary)]"/>Dia inteiro</label>
        <div className="grid gap-3 sm:grid-cols-2">
          {!selectedEvent && <label className="space-y-1.5 text-xs font-medium">Agenda<Select aria-label="Tipo de evento" value={draft.visibility} onValueChange={(value) => setDraft({ ...draft, visibility: value as Draft["visibility"], projectId: value === "personal" ? "" : draft.projectId })} options={[{ value: "personal", label: "Pessoal" }, { value: "shared", label: "Compartilhado" }]} /></label>}
          {draft.visibility === "shared" && !selectedEvent && <label className="space-y-1.5 text-xs font-medium">Projeto<Select aria-label="Projeto" value={draft.projectId} onValueChange={(value) => setDraft({ ...draft, projectId: value })} options={[{ value: "", label: "Escolha um projeto" }, ...projects.map((project) => ({ value: project.id, label: project.name }))]} /></label>}
          <label className="space-y-1.5 text-xs font-medium">Categoria<Select aria-label="Categoria" value={draft.categoryId} onValueChange={(value) => setDraft({ ...draft, categoryId: value })} options={[{ value: "", label: "Sem categoria" }, ...categories.map((category) => ({ value: category.id, label: category.name }))]} /></label>
          <label className="space-y-1.5 text-xs font-medium">Lembrete<Select aria-label="Lembrete" value={draft.reminderMinutes} onValueChange={(value) => setDraft({ ...draft, reminderMinutes: value })} options={REMINDER_OPTIONS} /></label>
        </div>
        {selectedEvent?.visibility === "shared" && <p className="text-xs text-muted-foreground">Evento compartilhado com <strong className="font-medium text-foreground">{selectedEvent.projectName}</strong>. Categorias e lembretes são pessoais.</p>}
        <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
          <span>{selectedEvent?.canEdit && <Button type="button" variant="destructive" size="sm" onClick={() => setShowDeleteConfirm(true)}><Trash2 size={14}/>Excluir</Button>}</span>
          <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setShowEditor(false)}>Cancelar</Button><Button type="submit" loading={saving} disabled={Boolean(selectedEvent && !selectedEvent.canEdit && !selectedEvent.visibility)}>{selectedEvent?.canEdit || !selectedEvent ? "Salvar evento" : "Salvar preferências"}</Button></div>
        </div>
      </form>
    </Modal>}

    {showDeleteConfirm && selectedEvent && <Modal title="Excluir evento?" onClose={() => setShowDeleteConfirm(false)}><p className="text-sm leading-6 text-muted-foreground">“{selectedEvent.title}” será removido da Agenda. Os lembretes pendentes também serão cancelados.</p><div className="mt-6 flex justify-end gap-2"><Button variant="secondary" onClick={() => setShowDeleteConfirm(false)}>Cancelar</Button><Button variant="destructive" loading={saving} onClick={() => void deleteEvent()}>Excluir evento</Button></div></Modal>}

    {showCategoryEditor && <Modal title="Categorias pessoais" onClose={() => setShowCategoryEditor(false)}>
      <form className="flex flex-wrap items-end gap-2" onSubmit={saveCategory}><label className="min-w-0 flex-1 space-y-1.5 text-xs font-medium">Nome<input required maxLength={40} value={categoryDraft.name} onChange={(event) => setCategoryDraft({ ...categoryDraft, name: event.target.value })} className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal" placeholder="Ex.: Estudos"/></label><label className="space-y-1.5 text-xs font-medium">Cor<input aria-label="Cor da categoria" type="color" value={categoryDraft.color} onChange={(event) => setCategoryDraft({ ...categoryDraft, color: event.target.value })} className="block h-9 w-14 cursor-pointer rounded-md border border-input bg-background p-1"/></label><Button type="submit" size="sm" loading={saving}>{categoryDraft.id ? "Salvar" : "Criar"}</Button></form>
      <div className="mt-5 divide-y divide-border border-y border-border">{categories.map((category) => <div key={category.id} className="flex items-center gap-2 py-2.5"><span className="size-2.5 rounded-full" style={{ backgroundColor: category.color }}/><span className="min-w-0 flex-1 truncate text-sm">{category.name}</span><button type="button" onClick={() => setCategoryDraft({ ...category })} aria-label={`Editar categoria ${category.name}`} className="rounded p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"><Tag size={14}/></button><button type="button" onClick={() => void removeCategory(category.id)} aria-label={`Excluir categoria ${category.name}`} className="rounded p-1.5 text-muted-foreground hover:bg-danger/10 hover:text-danger"><Trash2 size={14}/></button></div>)}</div>
      {!categories.length && <p className="mt-5 text-sm text-muted-foreground">Crie uma categoria para filtrar seus eventos. Categorias são privadas e podem ser aplicadas aos eventos compartilhados só para você.</p>}
    </Modal>}
  </div>;
}
