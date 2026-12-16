import Link from "next/link";
import { cookies } from "next/headers";
import { CalendarDays, KeyRound, UserRound } from "lucide-react";
import { UnderlineTabs } from "../_components/underline-tabs";
import { PageHeader } from "../_components/page-header";
import { getUser } from "../../src/services/users";
import { ProfileAvatarEditor } from "../profile/_components/profile-avatar-editor";
import { ProfileEditor } from "../profile/_components/profile-editor";
import { ProfileSummary } from "../profile/_components/profile-summary";
import SettingsPreferences from "../settings/settings-preferences";
import { normalizeTheme } from "../../../components/theme-options";
import { SIDEBAR_COLLAPSED_STORAGE_KEY, THEME_STORAGE_KEY } from "../../../components/preference-keys";

const tabs = [
  { id: "profile", label: "Perfil" },
  { id: "general", label: "Geral" },
  { id: "appearance", label: "Aparência" },
  { id: "security", label: "Segurança" },
] as const;

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const [{ tab }, cookieStore, user] = await Promise.all([
    searchParams,
    cookies(),
    getUser(),
  ]);
  const selectedTab = tabs.some((item) => item.id === tab) ? tab! : "profile";
  const initialTheme = normalizeTheme(cookieStore.get(THEME_STORAGE_KEY)?.value ?? null);
  const initialSidebarCollapsed = cookieStore.get(SIDEBAR_COLLAPSED_STORAGE_KEY)?.value === "true";

  if (!user) return <p className="text-muted-foreground">Usuário não encontrado.</p>;

  const memberSince = new Date(user.createdAt).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <div data-mobile-scroll-content className="w-full flex-none space-y-5 pb-[calc(var(--mobile-nav-height)+var(--mobile-nav-offset)+env(safe-area-inset-bottom)+1rem)] md:pb-8">
      <PageHeader eyebrow="Sua conta" icon={UserRound} title="Minha conta" description="Gerencie seu perfil e suas preferências." />
      <UnderlineTabs label="Seções da conta" items={tabs.map((item) => ({
        ...item,
        selected: item.id === selectedTab,
        href: `/account?tab=${item.id}`,
      }))} />

      {selectedTab === "profile" && <section aria-label="Perfil" className="overflow-hidden rounded-2xl border border-border bg-card">
        <ProfileSummary name={user.name} username={user.username} email={user.email} emailVerified={user.emailVerified} image={user.image} role={user.role} plan={user.plan} />
        <div className="grid gap-3 p-4 sm:p-5 md:grid-cols-2">
          <ProfileEditor initialName={user.name} initialUsername={user.username} />
          <ProfileAvatarEditor initialImage={user.image} />
        </div>
        <div className="flex items-center gap-2 border-t border-border px-5 py-3 text-xs text-muted-foreground">
          <CalendarDays size={14} className="text-primary" /><span>Membro desde {memberSince}</span>
        </div>
      </section>}

      {(selectedTab === "general" || selectedTab === "appearance") && <SettingsPreferences initialTheme={initialTheme} initialSidebarCollapsed={initialSidebarCollapsed} section={selectedTab} />}

      {selectedTab === "security" && <section aria-labelledby="account-security-title" className="max-w-2xl rounded-2xl border border-border bg-card p-5">
        <h2 id="account-security-title" className="text-lg font-semibold">Acesso à conta</h2>
        <p className="mt-1 text-sm text-muted-foreground">Altere sua senha por meio do fluxo seguro de recuperação.</p>
        <Link href="/login?mode=forgot" className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium transition hover:bg-secondary">
          <KeyRound size={16} aria-hidden="true" />Alterar senha
        </Link>
      </section>}
    </div>
  );
}
