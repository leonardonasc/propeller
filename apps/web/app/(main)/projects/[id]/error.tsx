"use client";

import Link from "next/link";
import { RefreshCw } from "lucide-react";

export default function ProjectError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div role="alert" className="grid min-h-64 place-items-center">
      <div className="max-w-md text-center">
        <h2 className="text-lg font-semibold">Não foi possível carregar o projeto</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Verifique sua conexão e tente novamente.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            <RefreshCw size={15} />
            Tentar novamente
          </button>
          <Link
            href="/projects"
            className="rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-secondary"
          >
            Voltar aos projetos
          </Link>
        </div>
      </div>
    </div>
  );
}
