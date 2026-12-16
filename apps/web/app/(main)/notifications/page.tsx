import { PageHeader } from "../_components/page-header";
import { Bell } from "lucide-react";
import { NotificationsPage } from "./notifications-page";

export default function NotificationsRoute() {
  return <div className="w-full space-y-5 pb-2 md:pb-8">
    <PageHeader eyebrow="Workspace" icon={Bell} title="Notificações" description="Acompanhe convites e atualizações recentes." />
    <NotificationsPage />
  </div>;
}
