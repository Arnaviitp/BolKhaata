import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

const syncStore = new Map();

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const headers = { 'Content-Type': mime };
  if (ext === '.html' || filePath.endsWith('sw.js')) {
    headers['Cache-Control'] = 'no-cache';
  }
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  // Offline-to-online sync endpoint
  if (urlPath === '/api/sync') {
    if (req.method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        service: 'bolkhata-sync',
        totalCloudRecords: syncStore.size,
        syncedAt: new Date().toISOString(),
      });
      return;
    }

    if (req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        if (!body || typeof body !== 'object' || !Array.isArray(body.items)) {
          sendJson(res, 400, { ok: false, error: 'Expected { items: [...] } JSON body' });
          return;
        }

        const syncedIds = [];
        for (const item of body.items) {
          if (item && typeof item === 'object' && typeof item.id === 'string' && item.id.trim()) {
            syncStore.set(item.id, item);
            syncedIds.push(item.id);
          }
        }

        sendJson(res, 200, {
          ok: true,
          syncedIds,
          syncedCount: syncedIds.length,
          syncedAt: new Date().toISOString(),
        });
      } catch (err) {
        sendJson(res, 400, {
          ok: false,
          error: err instanceof Error ? err.message : 'Invalid request',
        });
      }
      return;
    }

    sendJson(res, 405, { ok: false, error: 'Method not allowed' });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405);
    res.end();
    return;
  }

  // Static asset serving from ./dist with path traversal guard and SPA fallback
  const safeRel = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  let targetPath = path.join(DIST_DIR, safeRel === '/' || safeRel === '\\' ? 'index.html' : safeRel);

  if (!targetPath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const stat = fs.existsSync(targetPath) ? fs.statSync(targetPath) : null;
    if (stat && stat.isFile()) {
      serveFile(res, targetPath);
      return;
    }

    // SPA fallback to dist/index.html
    const indexPath = path.join(DIST_DIR, 'index.html');
    if (fs.existsSync(indexPath)) {
      serveFile(res, indexPath);
      return;
    }
  } catch {
    // fall through to 500
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found — run "npm run build" first.');
});

server.listen(PORT, HOST, () => {
  console.log(`BolKhata server listening on http://${HOST}:${PORT}`);
});
