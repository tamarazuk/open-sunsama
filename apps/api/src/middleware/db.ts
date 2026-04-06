/**
 * Database middleware for Cloudflare Workers.
 *
 * Creates a request-scoped Drizzle client using Hyperdrive's connection string
 * and stores it on Hono context as `c.var.db`.
 *
 * Replaces the singleton `getDb()` pattern which doesn't work in Workers
 * (no persistent process to hold a global connection).
 */

import type { MiddlewareHandler } from "hono";
import { createDbClient, type DbClient } from "@open-sunsama/database";
import type { Bindings } from "../types/env.js";

export interface DbVariables {
  db: DbClient;
}

/**
 * Hono middleware that injects a request-scoped database client.
 * Uses Hyperdrive's connection string from the environment binding.
 */
export const dbMiddleware: MiddlewareHandler<{
  Bindings: Bindings;
  Variables: DbVariables;
}> = async (c, next) => {
  const connectionString = c.env.HYPERDRIVE.connectionString;
  const db = createDbClient(connectionString);
  c.set("db", db);
  await next();
};
