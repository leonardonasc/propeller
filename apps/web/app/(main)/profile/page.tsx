import { headers } from "next/headers";
import Link from "next/link";
import { CalendarDays, KeyRound, UserRound } from "lucide-react";
import { getUser } from "../../src/services/users";
import { ProfileSummary } from "./_components/profile-summary";
import { ProfileEditor } from "./_components/profile-editor";
import { ProfileAvatarEditor } from "./_components/profile-avatar-editor";
import { PageHeader } from "../_components/page-header";

export default async function ProfilePage() {
  const cookie = (await headers()).get("cookie") || "";
  const user = await getUser({ cookie });

  if (!user) return <p className="text-muted-foreground">Usuário não encontrado.</p>;

  const memberSince = new Date(user.createdAt).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="w-full space-y-5">
      <PageHeader
        eyebrow="Sua conta"
        icon={UserRound}
        title="Meu perfil"
        description="Atualize seus dados pessoais e sua foto."
        actions={
          <Link
            href="/login?mode=forgot"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium transition hover:border-primary/50 hover:bg-secondary"
          >
            <KeyRound size={16} aria-hidden="true" />
            Alterar senha
          </Link>
        }
      />

      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-black/5">
        <ProfileSummary
          name={user.name}
          username={user.username}
          email={user.email}
          emailVerified={user.emailVerified}
          image={user.image}
          role={user.role}
          plan={user.plan}
        />
        <div className="grid gap-3 p-4 md:grid-cols-2 sm:p-5">
          <ProfileEditor initialName={user.name} initialUsername={user.username} />
          <ProfileAvatarEditor initialImage={user.image} />
        </div>
        <div className="flex items-center gap-2 border-t border-border px-5 py-3 text-xs text-muted-foreground">
          <CalendarDays size={14} className="text-primary" />
          <span>Membro desde {memberSince}</span>
        </div>
      </section>
    </div>
  );
}
