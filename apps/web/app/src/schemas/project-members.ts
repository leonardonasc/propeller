import { z } from "zod";

const memberSchema = z.object({
    userId: z.string(),
    name: z.string(),
    email: z.string(),
    image: z.string().nullable(),
    joinedAt: z.coerce.date(),
});

const pendingInvitationSchema = z.object({
    id: z.string(),
    inviteeUserId: z.string(),
    name: z.string(),
    email: z.string(),
    status: z.literal("pending"),
    createdAt: z.coerce.date(),
});

export const projectMembersSchema = z.object({
    owner: z.object({
        id: z.string(),
        name: z.string(),
        email: z.string(),
        image: z.string().nullable(),
    }),
    members: z.array(memberSchema),
    invitations: z.array(pendingInvitationSchema),
});

export const projectInvitationSchema = z.object({
    id: z.string(),
    projectId: z.string(),
    projectName: z.string(),
    ownerName: z.string(),
    status: z.enum(["pending", "accepted", "declined", "revoked"]),
    createdAt: z.coerce.date(),
    respondedAt: z.coerce.date().nullable(),
});

export const projectInvitationResponseSchema = z.object({
    id: z.string(),
    projectId: z.string(),
    inviterUserId: z.string(),
    inviteeUserId: z.string(),
    status: z.enum(["accepted", "declined"]),
    createdAt: z.coerce.date(),
    respondedAt: z.coerce.date().nullable(),
    updatedAt: z.coerce.date(),
});

export type ProjectMembers = z.infer<typeof projectMembersSchema>;
export type ProjectInvitation = z.infer<typeof projectInvitationSchema>;
