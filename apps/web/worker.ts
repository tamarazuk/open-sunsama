// SPA fallback — if the asset handler doesn't find a file,
// serve index.html so client-side routing can handle it.
interface Env {
  ASSETS: Fetcher;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Try serving the exact asset first
    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404) {
      return assetResponse;
    }

    // For non-asset paths (SPA routes), serve index.html
    const indexRequest = new Request(new URL("/index.html", url.origin), request);
    return env.ASSETS.fetch(indexRequest);
  },
};
