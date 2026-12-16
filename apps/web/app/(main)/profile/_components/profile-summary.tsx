import { UserAvatar } from "../../../../components/user-avatar";

interface ProfileSummaryProps {
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  username: string;
  role: string;
  plan: string;
}

export function ProfileSummary({ name, username, email, emailVerified, image, role, plan }: ProfileSummaryProps) {
  return (
    <div className="flex items-center gap-3 border-b border-border px-4 py-4 sm:px-5">
      <UserAvatar name={name} image={image} className="size-12 rounded-xl text-base" />
      <div className="min-w-0 flex-1">
        <h2 className="break-words text-base font-semibold [overflow-wrap:anywhere]">{name}</h2>
        <p className="break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">@{username}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="min-w-0 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{email}</p>
          <span className={`text-[10px] ${emailVerified ? "text-success" : "text-warning"}`}>
            {emailVerified ? "Verificado" : "Não verificado"}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-[10px] font-medium text-primary">
            {role === "admin" ? "Administrador" : "Usuário"}
          </span>
          <span className="rounded-full bg-success/10 px-2.5 py-0.5 text-[10px] font-medium capitalize text-success">
            Plano {plan}
          </span>
        </div>
      </div>
    </div>
  );
}
