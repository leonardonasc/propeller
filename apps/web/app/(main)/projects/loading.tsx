export default function ProjectsLoading() {
  return (
    <div role="status" aria-label="Carregando projetos" className="space-y-8">
      <div className="space-y-3">
        <div className="h-3 w-20 animate-pulse rounded bg-secondary" />
        <div className="h-8 w-48 animate-pulse rounded bg-secondary" />
        <div className="h-4 w-80 max-w-full animate-pulse rounded bg-secondary" />
      </div>

      <div className="flex flex-wrap items-center gap-3" aria-hidden="true">
        <div className="h-10 w-64 max-w-full animate-pulse rounded-lg bg-secondary" />
        <div className="h-10 w-10 animate-pulse rounded-lg bg-secondary" />
        <div className="h-10 w-56 animate-pulse rounded-xl bg-secondary" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="rounded-xl border border-border bg-card p-4"
          >
            <div className="mb-4 flex items-start justify-between">
              <div className="size-8 animate-pulse rounded-lg bg-secondary" />
              <div className="h-4 w-16 animate-pulse rounded bg-secondary" />
            </div>
            <div className="h-4 w-2/3 animate-pulse rounded bg-secondary" />
            <div className="mt-3 h-10 animate-pulse rounded bg-secondary" />
            <div className="mt-5 border-t border-border pt-3">
              <div className="h-6 w-full animate-pulse rounded bg-secondary" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
