import ProjectCreateButton from "../../projects/project-create-button";
import { PageHeader } from "../../_components/page-header";

function getDayGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

export function DashboardHeader({ userName }: { userName: string }) {
  return (
    <PageHeader
      title={`${getDayGreeting()}, ${userName.split(" ")[0]}`}
      description="Seu trabalho e seus projetos, em um só lugar."
      actions={<ProjectCreateButton />}
      className="mb-6"
    />
  );
}
