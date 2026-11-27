import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { AuthGuard, AuthModule } from '@thallesp/nestjs-better-auth';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';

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

@Module({
  imports: [
    ConfigModule.forRoot(),

    DatabaseModule,

    UsersModule,

    AuthModule.forRootAsync({
      imports: [DatabaseModule, ConfigModule],

      useFactory: (database: NodePgDatabase, configService: ConfigService) => {
        const googleClientId = configService.get<string>('GOOGLE_CLIENT_ID');
        const googleClientSecret = configService.get<string>(
          'GOOGLE_CLIENT_SECRET',
        );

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
          }),
        };
      },

      inject: [DATABASE_CONNECTION, ConfigService],
    }),

    ProjectsModule,

    RoadmapModule,

    TasksModule,

    AdminModule,

    CalendarModule,

    NotificationsModule,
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
