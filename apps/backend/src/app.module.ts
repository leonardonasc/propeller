import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { AuthGuard, AuthModule } from '@thallesp/nestjs-better-auth';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { emailOTP } from 'better-auth/plugins';
import { Resend } from 'resend';

import { DatabaseModule } from './database/database.module.js';
import { DATABASE_CONNECTION } from './database/database-connection.js';
import { UsersModule } from './users/users.module.js';
import { ProjectsModule } from './projects/projects.module.js';
import { RoadmapModule } from './roadmap/roadmap.module.js';
import { TasksModule } from './tasks/tasks.module.js';
import { AdminModule } from './admin/admin.module.js';
import { AccountBanGuard } from './auth/guards/account-ban.guard.js';
import { CalendarModule } from './calendar/calendar.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { ChangelogModule } from './changelog/changelog.module.js';
import { sendAuthOTP } from './auth/send-auth-otp.js';
import { parseRequireEmailVerification } from './auth/email-verification-config.js';
import { RealtimePublisherService } from './realtime/realtime-publisher.service.js';

@Module({
  imports: [
    ConfigModule.forRoot(),

    DatabaseModule,

    UsersModule,

    AuthModule.forRootAsync({
      imports: [DatabaseModule, ConfigModule, NotificationsModule],

      useFactory: (
        database: NodePgDatabase,
        configService: ConfigService,
        realtimePublisher: RealtimePublisherService,
      ) => {
        const googleClientId = configService.get<string>('GOOGLE_CLIENT_ID');
        const googleClientSecret = configService.get<string>(
          'GOOGLE_CLIENT_SECRET',
        );
        const resend = new Resend(
          configService.getOrThrow<string>('RESEND_API_KEY'),
        );
        const resendFromEmail =
          configService.getOrThrow<string>('RESEND_FROM_EMAIL');
        const isProduction =
          configService.get<string>('NODE_ENV', 'development') === 'production';
        const requireEmailVerification = parseRequireEmailVerification(
          configService.get<string>('REQUIRE_EMAIL_VERIFICATION'),
        );
        const resendDevelopmentRecipient = isProduction
          ? undefined
          : configService.getOrThrow<string>('RESEND_DEV_TO');

        if (Boolean(googleClientId) !== Boolean(googleClientSecret)) {
          throw new Error(
            'GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET devem ser configurados juntos.',
          );
        }

        return {
          auth: betterAuth({
            baseURL: new URL(
              '/api/auth',
              configService.getOrThrow('UI_URL'),
            ).toString(),
            database: drizzleAdapter(database, {
              provider: 'pg',
            }),

            user: {
              additionalFields: {
                role: {
                  type: 'string',
                  input: false,
                  defaultValue: 'user',
                },
                plan: {
                  type: 'string',
                  input: false,
                  defaultValue: 'free',
                },
                username: { type: 'string', input: false, required: false },
                isBanned: {
                  type: 'boolean',
                  input: false,
                  defaultValue: false,
                },
                bannedUntil: {
                  type: 'date',
                  input: false,
                  required: false,
                },
              },
            },

            emailAndPassword: {
              enabled: true,
              autoSignIn: true,
              requireEmailVerification,
            },

            emailVerification: {
              sendOnSignUp: requireEmailVerification,
              sendOnSignIn: true,
              autoSignInAfterVerification: true,
            },

            account: {
              accountLinking: {
                enabled: true,
                trustedProviders: ['google'],
                disableImplicitLinking: false,
                requireLocalEmailVerified: true,
              },
            },

            trustedOrigins: [configService.getOrThrow('UI_URL')],
            ...(googleClientId && googleClientSecret
              ? {
                  socialProviders: {
                    google: {
                      clientId: googleClientId,
                      clientSecret: googleClientSecret,
                    },
                  },
                }
              : {}),
            plugins: [
              emailOTP({
                overrideDefaultEmailVerification: true,
                otpLength: 6,
                expiresIn: 300,
                allowedAttempts: 5,
                async sendVerificationOTP({ email, otp, type }) {
                  await sendAuthOTP(
                    resend,
                    resendFromEmail,
                    {
                      email: resendDevelopmentRecipient ?? email,
                      otp,
                      type,
                    },
                    (recipient) =>
                      realtimePublisher.assertAuthEmailRateLimit(recipient),
                  );
                },
              }),
            ],
          }),
        };
      },

      inject: [DATABASE_CONNECTION, ConfigService, RealtimePublisherService],
    }),

    ProjectsModule,

    RoadmapModule,

    TasksModule,

    AdminModule,

    CalendarModule,

    NotificationsModule,

    ChangelogModule,
  ],

  controllers: [],

  providers: [
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    {
      provide: APP_GUARD,
      useClass: AccountBanGuard,
    },
  ],
})
export class AppModule {}
