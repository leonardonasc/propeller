"use client";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section role="alert" className="rounded-xl border border-danger/30 bg-card p-8 text-center">
      <h1 className="text-lg font-semibold">Não foi possível carregar a dashboard</h1>
      <p className="mt-2 text-sm text-muted-foreground">Tente novamente em instantes.</p>
      <button type="button" onClick={reset} className="mt-5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Tentar novamente</button>
    </section>
  );
}
