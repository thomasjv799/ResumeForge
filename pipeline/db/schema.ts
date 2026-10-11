import {
  sqliteTable,
  text,
  integer,
  index,
  primaryKey,
} from "drizzle-orm/sqlite-core";
export const jobs = sqliteTable(
  "jobs",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    data: text("data").notNull(),
    revision: integer("revision").notNull().default(0),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("jobs_owner_created").on(table.ownerId, table.createdAt)],
);
export const mutationRequests = sqliteTable(
  "mutation_requests",
  {
    ownerId: text("owner_id").notNull(),
    requestId: text("request_id").notNull(),
    fingerprint: text("fingerprint").notNull(),
    response: text("response").notNull(),
    jobId: text("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.ownerId, table.requestId] })],
);

export const applications = sqliteTable(
  "applications",
  {
    jobId: text("job_id")
      .primaryKey()
      .references(() => jobs.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull(),
    data: text("data").notNull(),
    revision: integer("revision").notNull().default(0),
    lastMutation: text("last_mutation").notNull(),
  },
  (table) => [index("applications_owner").on(table.ownerId)],
);
export const statusEvents = sqliteTable(
  "status_events",
  {
    id: text("id").primaryKey(),
    jobId: text("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull(),
    data: text("data").notNull(),
    sequence: integer("sequence").notNull(),
  },
  (table) => [index("events_owner_job").on(table.ownerId, table.jobId)],
);
export const resumeVersions = sqliteTable(
  "resume_versions",
  {
    id: text("id").primaryKey(),
    jobId: text("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    ownerId: text("owner_id").notNull(),
    data: text("data").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (table) => [index("resumes_owner_job").on(table.ownerId, table.jobId)],
);
