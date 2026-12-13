"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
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

export const notificationQueryKey = ["notifications"] as const;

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
  return useQuery({
    queryKey: notificationQueryKey,
    queryFn: getNotifications,
    enabled: Boolean(session?.user),
    refetchOnWindowFocus: true,
  });
}

/** A single authenticated observer owns the ten second polling timer. */
export function NotificationPolling() {
  const { data: session } = authClient.useSession();
  const queryClient = useQueryClient();
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const userId = session?.user.id;

  useEffect(() => subscribeToRealtimeStatus(setRealtimeConnected), []);
  useEffect(() => {
    if (!userId) {
      queryClient.setQueryData<Notification[]>(notificationQueryKey, []);
      return;
    }
    return subscribeToNotifications(userId, (message: RealtimeMessage) => {
      if (message.type === "notifications.changed" || message.type === "notifications.sync") {
        void queryClient.invalidateQueries({ queryKey: notificationQueryKey, exact: true });
      }
    });
  }, [queryClient, userId]);

  useQuery({
    queryKey: notificationQueryKey,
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
