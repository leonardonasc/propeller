"use client";

import { toast } from "sonner";
import type { ProjectDeletion } from "../../../src/schemas/project";
import { restoreProjects } from "../../../src/services/projects-client";

export function showProjectDeletionToast(
  deletedProjects: ProjectDeletion[],
  onRestored: () => void,
) {
  const projectIds = deletedProjects.map(({ id }) => id);
  const label =
    projectIds.length === 1
      ? "O projeto foi excluído."
      : `${projectIds.length} projetos foram excluídos.`;

  toast(`${label} Você tem 10 segundos para restaurar.`, {
    duration: 10_000,
    action: {
      label: "Restaurar",
      onClick: () => {
        void restoreProjects(deletedProjects)
          .then(() => {
            toast.success(
              projectIds.length === 1
                ? "Projeto restaurado."
                : "Projetos restaurados.",
            );
            onRestored();
          })
          .catch((error: unknown) => {
            toast.error(
              error instanceof Error
                ? error.message
                : "Não foi possível restaurar os projetos.",
            );
          });
      },
    },
  });
}
