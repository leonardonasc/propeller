import CalendarClient from "./calendar-client";

function getTodayInBrazil(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export default function CalendarPage() {
  const initialToday = getTodayInBrazil(new Date());
  return <CalendarClient initialToday={initialToday} />;
}
