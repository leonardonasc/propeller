import { z } from 'zod';

export const projectColumnOptionSchema = z.object({
  id: z.string(),
  kind: z.enum(['icon', 'color']),
  label: z.string(),
  value: z.string(),
  enabled: z.boolean(),
  position: z.number(),
});

export const projectColumnOptionsSchema = z.array(projectColumnOptionSchema);

export type ProjectColumnOption = z.infer<typeof projectColumnOptionSchema>;
