import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { DATABASE_CONNECTION } from "./database-connection.js";
import { Pool } from "pg";
import * as authSchema from "./schema/auth.js";
import * as projectsSchema from "./schema/projects.js";
import * as roadmapSchema from "./schema/roadmap.js";
import * as tasksSchema from "./schema/tasks.js";
import * as projectLabelsSchema from "./schema/project-labels.js";
import * as projectColumnOptionsSchema from "./schema/project-column-options.js";
import * as projectMembersSchema from "./schema/project-members.js";
import * as calendarSchema from "./schema/calendar.js";
import * as notificationsSchema from "./schema/notifications.js";
import * as changelogSchema from "./schema/changelog.js";

import { drizzle } from "drizzle-orm/node-postgres";

@Module({
    imports: [ConfigModule],
    providers: [
        {
            provide: DATABASE_CONNECTION,
            useFactory: (configService: ConfigService) => {
                const pool = new Pool({
                    connectionString: configService.get<string>("DATABASE_URL"),
                })
                return drizzle(pool, {
                    schema: {
                        ...authSchema,
                        ...projectsSchema,
                        ...roadmapSchema,
                        ...tasksSchema,
                        ...projectLabelsSchema,
                        ...projectColumnOptionsSchema,
                        ...projectMembersSchema,
                        ...calendarSchema,
                        ...notificationsSchema,
                        ...changelogSchema,
                    }
                });
            },
            inject: [ConfigService],
        }
    ],
    exports: [DATABASE_CONNECTION]
})
export class DatabaseModule { }
