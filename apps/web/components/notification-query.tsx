"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { authClient } from "../lib/auth-client";
import { API_BASE_PATH } from "../app/src/services/api";
import { subscribeToNotifications, subscribeToRealtimeStatus, type RealtimeMessage } from "../app/src/realtime/project-realtime";

export type Notification = {
  id: string;
  title: string;
  message: string;
  invitationId: string | null;
  calendarEventId?: string | null;
  createdAt: string;
  readAt: string | null;
};

export const notificationQueryKey = (userId: string | null) => ["users", userId, "notifications"] as const;

async function getNotifications(): Promise<Notification[]> {
  const response = await fetch(`${API_BASE_PATH}/notifications`, {
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Não foi possível carregar as notificações.");
  return response.json() as Promise<Notification[]>;
}

export function useNotifications() {
  const { data: session } = authClient.useSession();
  const userId = session?.user.id ?? null;
  const query = useQuery({
    queryKey: notificationQueryKey(userId),
    queryFn: getNotifications,
    enabled: Boolean(userId),
    refetchOnWindowFocus: true,
  });
  return { query, queryKey: notificationQueryKey(userId) };
}

/** A single authenticated observer owns the ten second polling timer. */
export function NotificationPolling() {
  const { data: session } = authClient.useSession();
  const queryClient = useQueryClient();
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const invalidateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userId = session?.user.id;

  useEffect(() => subscribeToRealtimeStatus(setRealtimeConnected), []);
  useEffect(() => {
    if (!userId) return;
    return subscribeToNotifications(userId, (message: RealtimeMessage) => {
      if (message.type !== "notifications.changed" && message.type !== "notifications.sync") return;
      if (invalidateTimer.current) clearTimeout(invalidateTimer.current);
      invalidateTimer.current = setTimeout(() => {
        invalidateTimer.current = null;
        void queryClient.invalidateQueries({ queryKey: notificationQueryKey(userId), exact: true });
      }, 120);
    });
  }, [queryClient, userId]);

  useEffect(() => () => {
    if (invalidateTimer.current) clearTimeout(invalidateTimer.current);
  }, []);

  useQuery({
    queryKey: notificationQueryKey(userId ?? null),
    queryFn: getNotifications,
    enabled: Boolean(userId),
    // Keep the current fallback only while the websocket transport is unavailable.
    // Once connected, database-backed notifications are refreshed by Redis events.
    refetchInterval: userId && !realtimeConnected ? 10_000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
  return null;
}
