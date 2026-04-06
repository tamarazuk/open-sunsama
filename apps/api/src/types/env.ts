/**
 * Cloudflare Workers environment bindings and Hono app types.
 *
 * All environment variables, secrets, and service bindings are typed here
 * and accessed via Hono's `c.env` rather than `process.env`.
 */

import type { DbClient } from "@open-sunsama/database";

/**
 * Combined Hono environment used by all routers.
 * Includes Bindings (env vars / CF services) and Variables (request-scoped state).
 */
export interface AppEnv {
  Bindings: Bindings;
  Variables: {
    /** Request-scoped database client (injected by dbMiddleware) */
    db: DbClient;
    /** Authenticated user ID (injected by auth middleware) */
    userId: string;
    /** Which auth method was used */
    authMethod: "jwt" | "api-key";
    /** API key ID if using api-key auth */
    apiKeyId?: string;
    /** API key scopes if using api-key auth */
    apiKeyScopes?: string[];
  };
}

export interface Bindings {
  // ── Cloudflare service bindings ──────────────────────────────
  /** Hyperdrive binding for PostgreSQL connection pooling */
  HYPERDRIVE: Hyperdrive;
  /** R2 bucket for file uploads (avatars, attachments) */
  R2_BUCKET: R2Bucket;
  /** Queue for dispatching background jobs */
  JOB_QUEUE: Queue;
  /** Durable Object namespace for per-user WebSocket management */
  WEBSOCKET_DO: DurableObjectNamespace;

  // ── Core ─────────────────────────────────────────────────────
  NODE_ENV: string;

  // ── Authentication ───────────────────────────────────────────
  JWT_SECRET: string;
  JWT_EXPIRES_IN?: string;

  // ── Database (fallback for non-Hyperdrive contexts) ──────────
  DATABASE_URL?: string;

  // ── Encryption ───────────────────────────────────────────────
  CALENDAR_ENCRYPTION_KEY: string;

  // ── OAuth: Google ────────────────────────────────────────────
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;

  // ── OAuth: Microsoft / Outlook ───────────────────────────────
  MICROSOFT_CLIENT_ID: string;
  MICROSOFT_CLIENT_SECRET: string;

  // ── Email (Resend) ───────────────────────────────────────────
  RESEND_API_KEY?: string;
  FROM_EMAIL?: string;
  FRONTEND_URL?: string;

  // ── Web Push (VAPID) ────────────────────────────────────────
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;

  // ── URLs ─────────────────────────────────────────────────────
  CORS_ORIGIN?: string;
  API_URL?: string;
  WEB_APP_URL?: string;

  // ── Feature flags ────────────────────────────────────────────
  ROLLOVER_ENABLED?: string;
  EMAIL_WORKERS_ENABLED?: string;
  CALENDAR_SYNC_ENABLED?: string;
  RECURRING_ENABLED?: string;

  // ── Releases ─────────────────────────────────────────────────
  RELEASE_SECRET?: string;
}
