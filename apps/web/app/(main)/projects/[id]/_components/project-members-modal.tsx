"use client";

import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, MailPlus, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";

import {
    getProjectMembers,
    inviteProjectMember,
    removeProjectMember,
} from "../../../../src/services/project-members";

interface ProjectMembersModalProps {
    open: boolean;
    projectId: string;
    projectName: string;
    onClose: () => void;
}

export default function ProjectMembersModal({
    open,
    projectId,
    projectName,
    onClose,
}: ProjectMembersModalProps) {
    const queryClient = useQueryClient();
    const [email, setEmail] = useState("");
    const [isInviting, setIsInviting] = useState(false);
    const [removingMember, setRemovingMember] = useState<{
        userId: string;
        name: string;
    } | null>(null);
    const [isRemoving, setIsRemoving] = useState(false);
    const membersQuery = useQuery({
        queryKey: ["project-members", projectId],
        queryFn: () => getProjectMembers(projectId),
        enabled: open,
    });

    if (!open) return null;

    async function submitInvitation(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!email.trim() || isInviting) return;
        setIsInviting(true);
        try {
            await inviteProjectMember(projectId, email);
            setEmail("");
            await queryClient.invalidateQueries({
                queryKey: ["project-members", projectId],
            });
            toast.success("Convite enviado pela central de notificações.");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível enviar o convite.");
        } finally {
            setIsInviting(false);
        }
    }

    async function confirmRemoveMember() {
        if (!removingMember || isRemoving) return;
        setIsRemoving(true);
        try {
            await removeProjectMember(projectId, removingMember.userId);
            setRemovingMember(null);
            await queryClient.invalidateQueries({
                queryKey: ["project-members", projectId],
            });
            toast.success("Acesso do membro removido.");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Não foi possível remover o membro.");
        } finally {
            setIsRemoving(false);
        }
    }

    return (
        <div
            className="fixed inset-0 z-[60] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !isInviting && !isRemoving) {
                    onClose();
                }
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="project-members-title"
                className="flex max-h-[min(88dvh,760px)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
            >
                <header className="flex items-start justify-between gap-4 border-b border-border p-5 sm:p-6">
                    <div className="flex items-start gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                            <Users size={19} aria-hidden="true" />
                        </span>
                        <div>
                            <h2 id="project-members-title" className="text-lg font-semibold">
                                Membros do projeto
                            </h2>
                            <p className="mt-1 text-sm text-muted-foreground">{projectName}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Fechar gerenciamento de membros"
                        className="rounded-lg p-2 text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                    >
                        <X size={17} aria-hidden="true" />
                    </button>
                </header>

                <div className="min-h-0 space-y-6 overflow-y-auto p-5 sm:p-6">
                    <form onSubmit={(event) => void submitInvitation(event)} className="space-y-3">
                        <label className="block space-y-1.5 text-sm font-medium">
                            Convidar uma conta Propeller
                            <input
                                type="email"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                maxLength={254}
                                required
                                placeholder="nome@exemplo.com"
                                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                            />
                        </label>
                        <p className="text-xs leading-5 text-muted-foreground">
                            O convite será enviado pela central de notificações. Não será enviado e-mail.
                        </p>
                        <button
                            type="submit"
                            disabled={isInviting || !email.trim()}
                            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isInviting ? <LoaderCircle size={15} className="animate-spin" /> : <MailPlus size={15} />}
                            {isInviting ? "Enviando convite..." : "Enviar convite"}
                        </button>
                    </form>

                    {membersQuery.isPending ? (
                        <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                            <LoaderCircle size={16} className="animate-spin" />
                            Carregando membros...
                        </div>
                    ) : membersQuery.isError ? (
                        <div role="alert" className="flex items-center justify-between gap-3 text-sm text-danger">
                            <span>Não foi possível carregar membros e convites.</span>
                            <button
                                type="button"
                                onClick={() => void membersQuery.refetch()}
                                className="font-medium underline underline-offset-2"
                            >
                                Tentar novamente
                            </button>
                        </div>
                    ) : (
                        <>
                            <section aria-labelledby="project-owner-heading" className="space-y-2">
                                <h3 id="project-owner-heading" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                    Proprietário
                                </h3>
                                <div className="rounded-lg border border-border bg-background px-3 py-2.5">
                                    <p className="text-sm font-medium">{membersQuery.data.owner.name}</p>
                                    <p className="text-xs text-muted-foreground">{membersQuery.data.owner.email}</p>
                                </div>
                            </section>

                            <section aria-labelledby="project-members-heading" className="space-y-2">
                                <h3 id="project-members-heading" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                    Membros ({membersQuery.data.members.length})
                                </h3>
                                {membersQuery.data.members.length ? (
                                    <ul className="divide-y divide-border rounded-lg border border-border">
                                        {membersQuery.data.members.map((member) => (
                                            <li key={member.userId} className="flex items-center justify-between gap-3 px-3 py-2.5">
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-medium">{member.name}</p>
                                                    <p className="truncate text-xs text-muted-foreground">{member.email}</p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setRemovingMember({ userId: member.userId, name: member.name })}
                                                    aria-label={`Remover ${member.name} do projeto`}
                                                    title="Remover membro"
                                                    className="shrink-0 rounded-lg p-2 text-muted-foreground transition hover:bg-danger/10 hover:text-danger"
                                                >
                                                    <Trash2 size={15} aria-hidden="true" />
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="rounded-lg border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
                                        Ainda não há membros neste projeto.
                                    </p>
                                )}
                            </section>

                            <section aria-labelledby="pending-invitations-heading" className="space-y-2">
                                <h3 id="pending-invitations-heading" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                    Convites pendentes ({membersQuery.data.invitations.length})
                                </h3>
                                {membersQuery.data.invitations.length ? (
                                    <ul className="space-y-2">
                                        {membersQuery.data.invitations.map((invitation) => (
                                            <li key={invitation.id} className="rounded-lg border border-border bg-background px-3 py-2.5">
                                                <p className="text-sm font-medium">{invitation.name}</p>
                                                <p className="text-xs text-muted-foreground">{invitation.email}</p>
                                                <p className="mt-1 text-[11px] text-warning">Aguardando resposta na central de notificações</p>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="text-sm text-muted-foreground">Nenhum convite aguardando resposta.</p>
                                )}
                            </section>
                        </>
                    )}
                </div>
            </section>

            {removingMember && (
                <div className="fixed inset-0 z-[80] grid place-items-center bg-black/65 p-4 backdrop-blur-sm">
                    <section
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="remove-project-member-title"
                        className="w-full max-w-sm rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl"
                    >
                        <h2 id="remove-project-member-title" className="font-semibold">
                            Remover membro?
                        </h2>
                        <p className="mt-2 text-sm leading-6 text-muted-foreground">
                            {removingMember.name} perderá acesso ao projeto. Tarefas, comentários e atividades serão preservados.
                        </p>
                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setRemovingMember(null)}
                                disabled={isRemoving}
                                className="rounded-lg border border-border px-3 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-50"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={() => void confirmRemoveMember()}
                                disabled={isRemoving}
                                className="inline-flex items-center gap-2 rounded-lg bg-danger px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                            >
                                {isRemoving && <LoaderCircle size={14} className="animate-spin" />}
                                Remover
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
}
