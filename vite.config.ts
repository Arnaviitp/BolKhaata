import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In-memory mock sync endpoint during dev/preview so offline-to-online sync works out of the box
function bolkhataSyncPlugin() {
  const syncedStore = new Map<string, unknown>();

  return {
    name: 'bolkhata-sync-api',
    configureServer(server: { middlewares: { use: (path: string, handler: (req: any, res: any) => void) => void } }) {
      server.middlewares.use('/api/sync', (req, res) => {
        if (req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: Buffer) => {
            body += chunk.toString();
          });
          req.on('end', () => {
            try {
              const payload = JSON.parse(body || '{}');
              const items = Array.isArray(payload.items) ? payload.items : [];
              for (const item of items) {
                if (item && item.id) {
                  syncedStore.set(item.id, item);
                }
              }
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  ok: true,
                  syncedCount: items.length,
                  totalCloudRecords: syncedStore.size,
                  syncedAt: Date.now(),
                })
              );
            } catch {
              res.statusCode = 400;
              res.end(JSON.stringify({ ok: false, error: 'Invalid JSON' }));
            }
          });
          return;
        }
        if (req.method === 'GET') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, totalCloudRecords: syncedStore.size }));
          return;
        }
        res.statusCode = 405;
        res.end();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), bolkhataSyncPlugin()],
  server: {
    host: true,
    port: 5173,
  },
});
