/**
 * Open Sunsama API — Cloudflare Workers Entry Point
 *
 * Exports fetch (HTTP), scheduled (cron), and queue (background jobs) handlers.
 * Replaces the Node.js createServer() + PG Boss + ws approach in index.ts.
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

import type { Bindings } from "./types/env.js";
import { errorHandler, notFoundHandler } from "./middleware/error.js";
import { dbMiddleware } from "./middleware/db.js";
import { setGoogleCredentials } from "./services/calendar-providers/google-helpers.js";
import { setOutlookCredentials } from "./services/calendar-providers/outlook-helpers.js";
import { authRouter } from "./routes/auth.js";
import { tasksRouter } from "./routes/tasks.js";
import { subtasksRouter } from "./routes/subtasks.js";
import { timeBlocksRouter } from "./routes/time-blocks.js";
import { apiKeysRouter } from "./routes/api-keys.js";
import { notificationsRouter } from "./routes/notifications.js";
import { uploadsRouter } from "./routes/uploads.js";
import { attachmentsRouter } from "./routes/attachments.js";
import { pushRouter } from "./routes/push.js";
import { calendarOAuthRouter } from "./routes/calendar-oauth.js";
import { calendarCaldavRouter } from "./routes/calendar-caldav.js";
import { calendarAccountsRouter } from "./routes/calendar-accounts.js";
import { calendarsRouter } from "./routes/calendars.js";
import { calendarEventsRouter } from "./routes/calendar-events.js";
import { releasesRouter } from "./routes/releases.js";
import { taskSeriesRouter } from "./routes/task-series.js";

// Background job processors
import { processTimezoneRolloverCheck } from "./workers/rollover/timezone-check.js";
import { processUserBatchRollover } from "./workers/rollover/batch-processor.js";
import { processDailySummaryCheck } from "./workers/email/daily-summary.js";
import { processSendDailySummary } from "./workers/email/send-summary.js";
import { processTaskReminderCheck } from "./workers/email/task-reminder.js";
import { processSendTaskReminder } from "./workers/email/send-reminder.js";
import { processCalendarSyncCheck } from "./workers/calendar-sync/sync-check.js";
import { processSyncAccount } from "./workers/calendar-sync/sync-account.js";
import { processRecurringTaskCheck } from "./workers/recurring/timezone-check.js";
import { processGenerateRecurringTask } from "./workers/recurring/task-generator.js";
import { createDbClient } from "@open-sunsama/database";

// ── App setup ─────────────────────────────────────────────────
const app = new Hono<{ Bindings: Bindings }>();

// Global middleware
app.use("*", logger());
app.use("*", (c, next) => {
  const origins = c.env.CORS_ORIGIN?.split(",") || ["http://localhost:3000"];
  return cors({
    origin: origins,
    allowHeaders: ["Content-Type", "Authorization", "X-API-Key"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    exposeHeaders: ["X-Total-Count", "X-Page", "X-Limit"],
    maxAge: 86400,
    credentials: true,
  })(c, next);
});

// Inject request-scoped database client via Hyperdrive
app.use("*", dbMiddleware);

// Initialize OAuth credentials from environment bindings
app.use("*", async (c, next) => {
  setGoogleCredentials(c.env.GOOGLE_CLIENT_ID, c.env.GOOGLE_CLIENT_SECRET);
  setOutlookCredentials(c.env.MICROSOFT_CLIENT_ID, c.env.MICROSOFT_CLIENT_SECRET);
  await next();
});

// Health check
app.get("/health", (c) => {
  return c.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    runtime: "cloudflare-workers",
  });
});

// API info
app.get("/", (c) => {
  return c.json({
    name: "Open Sunsama API",
    runtime: "cloudflare-workers",
    endpoints: {
      auth: "/auth",
      tasks: "/tasks",
      subtasks: "/tasks/:taskId/subtasks",
      timeBlocks: "/time-blocks",
      apiKeys: "/api-keys",
      notifications: "/notifications",
      uploads: "/uploads",
      attachments: "/attachments",
      push: "/push",
      calendarOAuth: "/calendar/oauth",
      calendarCaldav: "/calendar/caldav",
      calendarAccounts: "/calendar/accounts",
      calendars: "/calendars",
      calendarEvents: "/calendar-events",
      releases: "/releases",
    },
  });
});

// Mount routes
app.route("/auth", authRouter);
app.route("/tasks", tasksRouter);
app.route("/tasks", subtasksRouter);
app.route("/time-blocks", timeBlocksRouter);
app.route("/api-keys", apiKeysRouter);
app.route("/notifications", notificationsRouter);
app.route("/uploads", uploadsRouter);
app.route("/attachments", attachmentsRouter);
app.route("/push", pushRouter);
app.route("/calendar/oauth", calendarOAuthRouter);
app.route("/calendar/caldav", calendarCaldavRouter);
app.route("/calendar/accounts", calendarAccountsRouter);
app.route("/calendars", calendarsRouter);
app.route("/calendar-events", calendarEventsRouter);
app.route("/releases", releasesRouter);
app.route("/task-series", taskSeriesRouter);

// WebSocket upgrade route — authenticates JWT then forwards to user's Durable Object
app.get("/ws", async (c) => {
  const upgradeHeader = c.req.header("Upgrade");
  if (upgradeHeader !== "websocket") {
    return c.text("Expected WebSocket upgrade", 426);
  }

  // Authenticate via query param token
  const token = new URL(c.req.url).searchParams.get("token");
  if (!token) {
    return c.text("Token required", 401);
  }

  try {
    const { verifyToken } = await import("./lib/jwt.js");
    const { userId } = await verifyToken(token, c.env.JWT_SECRET);

    // Forward the upgrade request to the user's Durable Object
    const id = c.env.WEBSOCKET_DO.idFromName(userId);
    const stub = c.env.WEBSOCKET_DO.get(id);
    return stub.fetch(c.req.raw);
  } catch {
    return c.text("Invalid token", 401);
  }
});

// Error handling
app.onError(errorHandler);
app.notFound(notFoundHandler);

// ── Exports ───────────────────────────────────────────────────

export default {
  /**
   * HTTP request handler — delegates to Hono app
   */
  fetch: app.fetch,

  /**
   * Cron Trigger handler — dispatches scheduled check jobs to the queue
   */
  async scheduled(
    event: ScheduledEvent,
    env: Bindings,
    ctx: ExecutionContext
  ): Promise<void> {
    const cron = event.cron;

    // Every-minute cron: rollover, daily summary, task reminders, recurring tasks
    if (cron === "*/1 * * * *") {
      ctx.waitUntil(
        Promise.all([
          env.JOB_QUEUE.send({ type: "timezone-rollover-check" }),
          env.JOB_QUEUE.send({ type: "daily-summary-check" }),
          env.JOB_QUEUE.send({ type: "task-reminder-check" }),
          env.JOB_QUEUE.send({ type: "recurring-task-check" }),
        ])
      );
    }

    // Every-5-minute cron: calendar sync
    if (cron === "*/5 * * * *") {
      ctx.waitUntil(
        env.JOB_QUEUE.send({ type: "calendar-sync-check" })
      );
    }
  },

  /**
   * Queue consumer handler — processes background jobs
   */
  async queue(
    batch: MessageBatch,
    env: Bindings,
    ctx: ExecutionContext
  ): Promise<void> {
    const db = createDbClient(env.HYPERDRIVE.connectionString);
    const sendJob = (jobData: { type: string; [key: string]: unknown }) =>
      env.JOB_QUEUE.send(jobData);

    for (const message of batch.messages) {
      const { type, ...data } = message.body as { type: string; [key: string]: unknown };

      try {
        switch (type) {
          // ── Scheduled checks (dispatch individual work items) ──
          case "timezone-rollover-check":
            await processTimezoneRolloverCheck(db, (payload) =>
              sendJob({ type: "user-batch-rollover", ...payload }));
            break;
          case "daily-summary-check":
            await processDailySummaryCheck(db, (payload) =>
              sendJob({ type: "send-daily-summary", ...payload }));
            break;
          case "task-reminder-check":
            await processTaskReminderCheck(db, (payload) =>
              sendJob({ type: "send-task-reminder", ...payload }));
            break;
          case "calendar-sync-check":
            await processCalendarSyncCheck(db, (payload) =>
              sendJob({ type: "sync-calendar-account", ...payload }));
            break;
          case "recurring-task-check":
            await processRecurringTaskCheck(db, (payload) =>
              sendJob({ type: "generate-recurring-task", ...payload }));
            break;

          // ── Individual work items ──────────────────────────────
          case "user-batch-rollover":
            await processUserBatchRollover(db, data as any);
            break;
          case "send-daily-summary":
            await processSendDailySummary(db, data as any);
            break;
          case "send-task-reminder":
            await processSendTaskReminder(db, data as any);
            break;
          case "sync-calendar-account":
            await processSyncAccount(db, data as any);
            break;
          case "generate-recurring-task":
            await processGenerateRecurringTask(db, data as any);
            break;

          default:
            console.warn(`[Queue] Unknown job type: ${type}`);
        }

        message.ack();
      } catch (error) {
        console.error(`[Queue] Failed to process ${type}:`, error);
        message.retry();
      }
    }
  },
};

// Export Durable Object class (referenced in wrangler.toml)
export { UserWebSocket } from "./durable-objects/websocket.js";

export type AppType = typeof app;
