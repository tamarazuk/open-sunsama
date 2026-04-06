/**
 * UserWebSocket Durable Object
 *
 * Manages WebSocket connections for a single user. Each user gets their own
 * Durable Object instance, so all connections for a user converge here
 * regardless of which Worker handled the HTTP request.
 *
 * Replaces the ws + Redis pub/sub architecture from the Node.js implementation.
 */

export interface WebSocketEvent {
  type: string;
  payload: unknown;
  timestamp: string;
}

export class UserWebSocket implements DurableObject {
  private state: DurableObjectState;

  constructor(state: DurableObjectState, _env: unknown) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // Handle WebSocket upgrade
    if (request.headers.get("Upgrade") === "websocket") {
      return this.handleWebSocketUpgrade();
    }

    // Handle event broadcast from other Workers
    if (request.method === "POST" && url.pathname === "/broadcast") {
      const event = (await request.json()) as WebSocketEvent;
      this.broadcast(event);
      return new Response("ok", { status: 200 });
    }

    return new Response("Not Found", { status: 404 });
  }

  private handleWebSocketUpgrade(): Response {
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];

    this.state.acceptWebSocket(server);

    server.send(
      JSON.stringify({
        type: "connected",
        timestamp: new Date().toISOString(),
      })
    );

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(
    _ws: WebSocket,
    message: string | ArrayBuffer
  ): Promise<void> {
    if (typeof message === "string" && message === "ping") {
      _ws.send("pong");
    }
  }

  async webSocketClose(
    ws: WebSocket,
    code: number,
    reason: string,
    _wasClean: boolean
  ): Promise<void> {
    ws.close(code, reason);
  }

  async webSocketError(_ws: WebSocket, error: unknown): Promise<void> {
    console.error("[UserWebSocket] WebSocket error:", error);
    _ws.close(1011, "Internal error");
  }

  private broadcast(event: WebSocketEvent): void {
    const message = JSON.stringify(event);
    const sockets = this.state.getWebSockets();

    for (const ws of sockets) {
      try {
        ws.send(message);
      } catch {
        // Socket is dead, will be cleaned up
      }
    }
  }
}
