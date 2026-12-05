// Vercel serverless entry point (CommonJS wrapper for ESM Express app).
// Vercel's Node runtime requires a CommonJS export; we bridge via createRequire.

let appPromise = null;

function getApp() {
  if (!appPromise) {
    appPromise = import('../server/app.js').then((m) => m.default);
  }
  return appPromise;
}

export default async function handler(req, res) {
  const app = await getApp();
  return app(req, res);
}
