export async function onRequestGet({ env }) {
  return new Response(
    JSON.stringify({ ok: true, xenocantoConfigured: Boolean(env.XENO_CANTO_KEY) }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    }
  );
}
