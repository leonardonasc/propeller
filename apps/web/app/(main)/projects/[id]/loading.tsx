import { LoaderCircle } from "lucide-react";

export default function ProjectLoading() {
  return (
    <div role="status" aria-label="Carregando projeto" className="grid min-h-64 place-items-center text-sm text-muted-foreground">
      <span className="flex items-center gap-2">
        <LoaderCircle size={18} className="animate-spin" />
        Carregando projeto...
      </span>
    </div>
  );
}
