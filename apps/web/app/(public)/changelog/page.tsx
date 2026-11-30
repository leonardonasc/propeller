import type { Metadata } from "next";
import { getChangelog } from "../../src/services/changelog";

export const metadata: Metadata = {
  title: "Novidades",
  description: "Acompanhe as novidades e melhorias do Propeller.",
};

export default async function ChangelogPage() {
  const entries = await getChangelog();

  return (
    <main className="px-4 py-8 sm:px-0">
      <header className="mb-8">
        <p className="mb-2 text-sm font-medium text-primary">Changelog</p>
        <h1 className="text-3xl font-semibold tracking-tight">Novidades do Propeller</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Atualizações, melhorias e novas funcionalidades.
        </p>
      </header>
      <div className="space-y-4">
        {entries.map((entry) => (
          <article key={entry.id} className="rounded-lg border border-border bg-card p-5">
            <time
              dateTime={entry.createdAt.toISOString()}
              className="text-xs font-medium text-muted-foreground"
            >
              {entry.createdAt.toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "long",
                year: "numeric",
              })}
            </time>
            <h2 className="mt-2 font-semibold">{entry.title}</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
              {entry.content}
            </p>
          </article>
        ))}
        {entries.length === 0 && (
          <p className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
            Ainda não há novidades publicadas.
          </p>
        )}
      </div>
    </main>
  );
}
