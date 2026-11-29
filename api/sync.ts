export default async function handler(req: any, res: any) {
  if (req.method === 'GET') {
    res.status(200).json({ ok: true, service: 'bolkhata-sync', ts: Date.now() });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const items = Array.isArray(body.items) ? body.items : [];
    const syncedIds = items
      .map((item: { id?: string }) => item?.id)
      .filter((id: unknown): id is string => typeof id === 'string');

    res.status(200).json({
      ok: true,
      syncedIds,
      syncedCount: syncedIds.length,
      syncedAt: Date.now(),
    });
  } catch {
    res.status(400).json({ ok: false, error: 'Invalid sync payload' });
  }
}
