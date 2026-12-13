import ProjectCreateButton from "../project-create-button";
import { FolderKanban } from "lucide-react";

export function EmptyProjects() {
  return (
    <section className="flex min-h-72 flex-col items-center justify-center border-y border-border px-6 text-center">
      <FolderKanban size={24} aria-hidden="true" className="mb-4 text-primary" />
      <h2 className="font-semibold tracking-tight">Nenhum projeto ainda</h2>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
        Crie seu primeiro projeto para organizar tarefas e acompanhar o progresso.
      </p>
      <div className="mt-5"><ProjectCreateButton /></div>
    </section>
  );
}
