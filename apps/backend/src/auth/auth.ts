import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

export const auth = betterAuth({
    database: drizzleAdapter({}, {
        provider: 'pg',
    }),
    account: {
        accountLinking: {
            enabled: true,
            trustedProviders: ['google'],
            disableImplicitLinking: false,
        },
    }
})