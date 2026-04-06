/**
 * WebSocket event publishing for Cloudflare Workers.
 *
 * This module provides a `publishEvent` function that route handlers call
 * after data mutations. It delegates to the user's Durable Object to
 * broadcast the event to all connected WebSocket clients.
 *
 * Note: The actual WebSocket connections are managed by the UserWebSocket
 * Durable Object in src/durable-objects/websocket.ts.
 */

export { publishEventViaDO as publishEvent } from "./publish.js";

// Re-export types used by callers
export type { WebSocketEventType } from "./publish.js";
export type { WebSocketEvent } from "../../durable-objects/websocket.js";
