"use client";

import { useQuery } from "@tanstack/react-query";
import { authClient } from "../lib/auth-client";
import { API_BASE_PATH } from "../app/src/services/api";

export type Notification = {
  id: string;
  title: string;
  message: string;
  invitationId: string | null;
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
  useQuery({
    queryKey: notificationQueryKey,
    queryFn: getNotifications,
    enabled: Boolean(session?.user),
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
  return null;
}
