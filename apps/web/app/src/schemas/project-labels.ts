import { z } from "zod";

export const projectLabelSchema = z.object({
    id: z.string(),
    projectId: z.string(),
    name: z.string(),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
});

export const createProjectLabelSchema = z.object({
    name: z
        .string()
        .transform((value) => value.normalize("NFKC").trim().replace(/\s+/gu, " "))
        .pipe(z.string().min(1, "O nome da etiqueta é obrigatório.").max(40)),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Escolha uma cor válida."),
});

export const updateProjectLabelSchema = createProjectLabelSchema
    .partial()
    .refine((value) => Object.keys(value).length > 0, {
        message: "Altere o nome ou a cor da etiqueta.",
    });

export const projectLabelsSchema = z.array(projectLabelSchema);

export type ProjectLabel = z.infer<typeof projectLabelSchema>;
export type CreateProjectLabelInput = z.infer<typeof createProjectLabelSchema>;
export type UpdateProjectLabelInput = z.infer<typeof updateProjectLabelSchema>;
