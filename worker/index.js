const DEFAULT_ALLOWED = [
  "http://localhost:8788",
  "http://localhost:5173",
  "http://127.0.0.1:8788",
  "http://127.0.0.1:5173",
];

function resolveCorsOrigin(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return null;
  const configured = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowlist = configured.length ? configured : DEFAULT_ALLOWED;
  return allowlist.includes(origin) ? origin : null;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const allowedOrigin = resolveCorsOrigin(request, env);
    const baseHeaders = {
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Vary": "Origin",
    };
    if (allowedOrigin) {
      baseHeaders["Access-Control-Allow-Origin"] = allowedOrigin;
      baseHeaders["Access-Control-Allow-Methods"] = "GET, OPTIONS";
      baseHeaders["Access-Control-Allow-Headers"] = "Content-Type";
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: allowedOrigin ? 204 : 403, headers: baseHeaders });
    }
    if (request.method !== "GET") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { ...baseHeaders, "Content-Type": "application/json; charset=utf-8" },
      });
    }

    if (url.pathname === "/api/health") {
      return new Response(
        JSON.stringify({ ok: true, xenocantoConfigured: Boolean(env.XENO_CANTO_KEY) }),
        { status: 200, headers: { ...baseHeaders, "Content-Type": "application/json; charset=utf-8" } }
      );
    }

    if (url.pathname === "/api/xenocanto") {
      const q = (url.searchParams.get("q") || "").trim();
      if (!q || q.length > 120) {
        return new Response(JSON.stringify({ error: "Query q must be 1–120 characters" }), {
          status: 400,
          headers: { ...baseHeaders, "Content-Type": "application/json; charset=utf-8" },
        });
      }
      if (!env.XENO_CANTO_KEY) {
        return new Response(JSON.stringify({ recordings: [], disabled: true }), {
          status: 200,
          headers: { ...baseHeaders, "Content-Type": "application/json; charset=utf-8" },
        });
      }
      try {
        const upstream = `https://xeno-canto.org/api/3/recordings?query=${encodeURIComponent(q)}&key=${encodeURIComponent(env.XENO_CANTO_KEY)}`;
        const res = await fetch(upstream, { cf: { cacheTtl: 3600, cacheEverything: true } });
        if (!res.ok) {
          return new Response(JSON.stringify({ recordings: [], upstreamStatus: res.status }), {
            status: 502,
            headers: { ...baseHeaders, "Content-Type": "application/json; charset=utf-8" },
          });
        }
        const body = await res.text();
        return new Response(body, {
          status: 200,
          headers: {
            ...baseHeaders,
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
      } catch (_) {
        return new Response(JSON.stringify({ recordings: [], error: "Upstream unavailable" }), {
          status: 504,
          headers: { ...baseHeaders, "Content-Type": "application/json; charset=utf-8" },
        });
      }
    }

    return new Response("Not found", { status: 404, headers: baseHeaders });
  },
};
