// Runtime configuration for Bio-Genetic Terminal
// On Cloudflare Pages with Functions enabled, "/api/xenocanto" works same-origin with zero CORS setup.
// If deploying static-only without Functions/Worker, set xenoCantoProxyUrl to "".
window.BIO_CONFIG = Object.assign({
  xenoCantoProxyUrl: "/api/xenocanto",
  dataBaseUrl: "src/data/"
}, window.BIO_CONFIG || {});
