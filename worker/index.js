function withProductionHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Embedder-Policy", "require-corp");
  headers.set("X-Content-Type-Options", "nosniff");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const response = await env.ASSETS.fetch(request);
    const acceptsHtml = request.headers.get("accept")?.includes("text/html");
    const shouldServeApp =
      request.method === "GET" &&
      (url.pathname === "/" || (response.status === 404 && acceptsHtml));

    if (!shouldServeApp) return withProductionHeaders(response);

    url.pathname = "/index.html";
    const appResponse = await env.ASSETS.fetch(new Request(url, request));
    return withProductionHeaders(appResponse);
  }
};
