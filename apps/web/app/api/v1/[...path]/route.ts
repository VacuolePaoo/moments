import { sameOrigin, sessionHeaders, workerApiBaseUrl } from "@/lib/worker-api";

async function proxy(request: Request) {
  const url = new URL(request.url);
  if (!/^\/api\/v1\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/u.test(url.pathname)) {
    return new Response(null, { status: 404 });
  }
  const headers = sessionHeaders(request);
  const write = request.method !== "GET" && request.method !== "HEAD";
  if (write) {
    if (!sameOrigin(request))
      return Response.json(
        { error: { message: "请求来源不正确。" } },
        { status: 403 },
      );
    headers.set("origin", url.origin);
    const contentType = request.headers.get("content-type");
    if (contentType) headers.set("content-type", contentType);
  }
  const path = url.pathname === "/api/v1/health" ? "/health" : url.pathname;
  const init: RequestInit & { duplex: "half" } = {
    method: request.method,
    headers,
    body: write ? request.body : null,
    duplex: "half",
    cache: "no-store",
    redirect: "error",
    signal: request.signal,
  };
  try {
    const response = await fetch(workerApiBaseUrl() + path + url.search, init);
    const output = new Headers({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    for (const name of ["content-type", "x-request-id", "retry-after"]) {
      const value = response.headers.get(name);
      if (value) output.set(name, value);
    }
    const cookie = response.headers.get("set-cookie");
    if (
      path.startsWith("/api/v1/auth/") &&
      cookie?.startsWith("__Host-moments=")
    )
      output.set("set-cookie", cookie);
    return new Response(response.body, {
      status: response.status,
      headers: output,
    });
  } catch {
    return Response.json(
      { error: { message: "暂时无法连接站点服务。" } },
      { status: 502 },
    );
  }
}
export { proxy as GET, proxy as POST, proxy as PATCH, proxy as DELETE };
