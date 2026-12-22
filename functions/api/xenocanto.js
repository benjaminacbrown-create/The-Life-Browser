export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim();
  const baseHeaders = {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
  };
  if (!q || q.length > 120) {
    return new Response(JSON.stringify({ error: "Query q must be 1–120 characters" }), {
      status: 400,
      headers: baseHeaders,
    });
  }
  if (!env.XENO_CANTO_KEY) {
    return new Response(JSON.stringify({ recordings: [], disabled: true }), {
      status: 200,
      headers: baseHeaders,
    });
  }
  try {
    const upstream = `https://xeno-canto.org/api/3/recordings?query=${encodeURIComponent(q)}&key=${encodeURIComponent(env.XENO_CANTO_KEY)}`;
    const res = await fetch(upstream, { cf: { cacheTtl: 3600, cacheEverything: true } });
    if (!res.ok) {
      return new Response(JSON.stringify({ recordings: [], upstreamStatus: res.status }), {
        status: 502,
        headers: baseHeaders,
      });
    }
    const body = await res.text();
    return new Response(body, {
      status: 200,
      headers: { ...baseHeaders, "Cache-Control": "public, max-age=3600" },
    });
  } catch (_) {
    return new Response(JSON.stringify({ recordings: [], error: "Upstream unavailable" }), {
      status: 504,
      headers: baseHeaders,
    });
  }
}
