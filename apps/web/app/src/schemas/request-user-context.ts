import { z } from "zod";

export const requestUserAuthorizationSchema = z.object({
  role: z.string(),
  isBanned: z.boolean(),
  bannedUntil: z.string().nullable(),
  isDeactivated: z.boolean(),
});

export const requestUserContextSchema = z.object({
  id: z.string(),
  name: z.string(),
  username: z.string(),
  email: z.string(),
  emailVerified: z.boolean(),
  role: z.string(),
  plan: z.string(),
  bannedUntil: z.string().nullable(),
  image: z.string().nullable(),
  createdAt: z.string(),
  isBanned: z.boolean(),
  isDeactivated: z.boolean(),
});

export const REQUEST_USER_CONTEXT_HEADER = "x-propeller-user-context";
