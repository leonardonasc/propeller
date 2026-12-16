"use client";

import { useState } from "react";
import { LoaderCircle, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { API_BASE_PATH } from "../../../src/services/api";

export function ProfileAvatarEditor({ initialImage }: { initialImage: string | null }) {
  const router = useRouter();
  const [url, setUrl] = useState(initialImage ?? "");
  const [saving, setSaving] = useState(false);

  async function updateAvatar(nextUrl: string) {
    setSaving(true);
    try {
      const response = await fetch(`${API_BASE_PATH}/users/me/avatar`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: nextUrl }),
      });
      if (!response.ok) {
        const result: unknown = await response.json();
        const message =
          typeof result === "object" &&
          result !== null &&
          "message" in result &&
          typeof result.message === "string"
            ? result.message
            : "Não foi possível atualizar a foto.";
        throw new Error(message);
      }

      toast.success(nextUrl.trim() ? "Foto de perfil atualizada." : "Foto de perfil removida.");
      setUrl(nextUrl);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar a foto.");
    } finally {
      setSaving(false);
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await updateAvatar(url);
  }

  return (
    <form onSubmit={save} className="min-w-0 space-y-4 rounded-xl border border-border/70 bg-background/40 p-4">
      <div>
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <UserRound size={15} className="text-primary" />
          Foto de perfil
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          A foto do Google é usada quando disponível. Você também pode informar uma URL HTTPS; deixe em branco para usar as iniciais.
        </p>
      </div>
      <label className="block space-y-1.5 text-sm font-medium">
        URL da imagem
        <input
          type="url"
          inputMode="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://exemplo.com/minha-foto.png"
          maxLength={2048}
          className="h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base font-normal outline-none focus:border-primary sm:h-10 sm:text-sm"
        />
      </label>
      <div className="flex flex-wrap justify-end gap-2">
        {initialImage ? (
          <button
            type="button"
            onClick={() => void updateAvatar("")}
            disabled={saving}
            className="min-h-11 flex-1 rounded-lg border border-border px-3 text-sm font-medium text-danger transition hover:bg-danger/10 disabled:opacity-50 sm:flex-none sm:px-4"
          >
            Remover foto
          </button>
        ) : <span />}
        <button
          type="submit"
          disabled={saving || url === (initialImage ?? "")}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-50 sm:flex-none sm:px-4"
        >
          {saving && <LoaderCircle size={15} className="animate-spin" />}
          Salvar foto
        </button>
      </div>
    </form>
  );
}
