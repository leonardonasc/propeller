import { changelogEntriesSchema } from "../schemas/changelog";

export async function getChangelog() {
  const response = await fetch(`${process.env.API_URL}/changelog`, {
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Não foi possível carregar o changelog (${response.status}).`);
  }
  return changelogEntriesSchema.parse(await response.json());
}
