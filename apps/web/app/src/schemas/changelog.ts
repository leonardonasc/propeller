import { z } from "zod";

export const changelogEntrySchema = z.object({
  id: z.string(),
  title: z.string(),
  content: z.string(),
  createdAt: z.coerce.date(),
  updatedAt: z.coerce.date(),
});

export const changelogEntriesSchema = z.array(changelogEntrySchema);

export type ChangelogEntry = z.infer<typeof changelogEntrySchema>;
export type ChangelogDraft = Pick<ChangelogEntry, "title" | "content">;
