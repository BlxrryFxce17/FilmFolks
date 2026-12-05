import app from '../backend/app.js';

// Vercel rewrites nested catalog paths to one Node function. Preserve the
// original request path when supplied; otherwise reconstruct it from the rewrite.
export default function handler(req, res) {
  const url = new URL(req.url || '/api/router', 'http://filmfolks.internal');
  if (url.pathname === '/api/router' || url.pathname === '/api/router.js') {
    const route = url.searchParams.get('__route') ?? req.query?.__route;
    if (typeof route !== 'string' || !/^[a-z0-9_/-]{1,160}$/i.test(route) || route.startsWith('/')) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'API route not found.' }));
      return;
    }
    url.searchParams.delete('__route');
    req.url = '/api/' + route + url.search;
  }
  return app(req, res);
}
