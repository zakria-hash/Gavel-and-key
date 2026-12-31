// Serves the main Gavel & Key static site from the repo root and proxies /api/* to the API.
// Usage: node scripts/serve-site.mjs   (SITE_PORT=3000 by default; API at 127.0.0.1:4000)
import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sitePort = Number(process.env.SITE_PORT ?? 3000);
const apiPort = Number(process.env.API_PORT ?? 4000);
// Optional full API URL (for a host where the API runs as a separate service).
const apiBase = process.env.API_URL ? new URL(process.env.API_URL) : null;
// Local default only. Set SITE_HOST=0.0.0.0 behind a reverse proxy on a public host.
const host = process.env.SITE_HOST ?? '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const SECURITY_HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: https:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Resource-Policy': 'same-site',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

function proxy(req, res) {
  const target = apiBase
    ? {
        protocol: apiBase.protocol,
        host: apiBase.hostname,
        port: Number(apiBase.port || (apiBase.protocol === 'https:' ? 443 : 80)),
      }
    : { protocol: 'http:', host: '127.0.0.1', port: apiPort };
  const mod = target.protocol === 'https:' ? https : http;
  const headers = { ...req.headers, host: `${target.host}:${target.port}`, 'x-forwarded-proto': req.headers['x-forwarded-proto'] || (target.protocol === 'https:' ? 'https' : 'http') };
  const upstream = mod.request({ host: target.host, port: target.port, path: req.url, method: req.method, headers }, (up) => {
    res.writeHead(up.statusCode || 502, up.headers);
    up.pipe(res);
  });
  upstream.on('error', () => {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: { code: 'API_DOWN', message: 'The API is not running. Start it with npm run dev -w @auction/api.' } }));
  });
  req.pipe(upstream);
}

function sendFile(res, file) {
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext];
  if (!type || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const headers = { 'Content-Type': type, 'Cache-Control': 'no-cache', ...SECURITY_HEADERS };
  if (res.req && (res.req.headers['x-forwarded-proto'] === 'https' || res.req.socket.encrypted)) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  }
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    const url = new URL(req.url || '/', `http://${host}:${sitePort}`);
    pathname = decodeURIComponent(url.pathname);
  } catch {
    // A malformed URL (for example a bad % escape) must not stop the site server.
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }

  if (pathname.startsWith('/api/')) return proxy(req, res);

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method not allowed');
    return;
  }

  if (pathname === '/' || pathname === '') return sendFile(res, path.join(root, 'index.html'));

  // Seed photos use /img/<name>.jpg; the files live in assets/img.
  if (pathname.startsWith('/img/')) {
    const img = path.join(root, 'assets', 'img', path.basename(pathname));
    return sendFile(res, img);
  }

  // Only plain static site files from the repo root are exposed (no dotfiles, no server code).
  const safeRoot = path.resolve(root);
  const file = path.resolve(safeRoot, '.' + pathname);
  const rel = path.relative(safeRoot, file);
  if (!file.startsWith(safeRoot + path.sep) || rel.split(path.sep).some((p) => p.startsWith('.'))) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  return sendFile(res, file);
});

server.listen(sitePort, host, () => {
  console.log(`Gavel & Key site: http://${host}:${sitePort}  (API proxy → http://${host}:${apiPort}/api/v1)`);
});
