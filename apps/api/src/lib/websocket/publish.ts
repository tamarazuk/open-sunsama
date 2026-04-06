/**
 * Publish events to a user's WebSocket connections via Durable Objects.
 * Replaces the old Redis pub/sub + ws implementation.
 */

import type { WebSocketEvent } from "../../durable-objects/websocket.js";

export type WebSocketEventType = string;

/**
 * Publish an event to all of a user's connected WebSockets.
 * Sends a POST request to the user's Durable Object, which broadcasts to all sockets.
 *
 * @param doNamespace - The WEBSOCKET_DO Durable Object namespace binding
 * @param userId - The user to send the event to
 * @param type - The event type (e.g. "task:created")
 * @param payload - The event payload
 */
export async function publishEventViaDO(
  doNamespace: DurableObjectNamespace,
  userId: string,
  type: WebSocketEventType,
  payload: unknown
): Promise<void> {
  const event: WebSocketEvent = {
    type,
    payload,
    timestamp: new Date().toISOString(),
  };

  const id = doNamespace.idFromName(userId);
  const stub = doNamespace.get(id);

  try {
    await stub.fetch("http://internal/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
    });
  } catch (error) {
    // Fire and forget — don't fail the request if WebSocket broadcast fails
    console.error(`[WS] Failed to publish event to user ${userId}:`, error);
  }
}
