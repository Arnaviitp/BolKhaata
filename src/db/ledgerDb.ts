import { Customer, LanguageCode, ShopSettings, SyncQueueItem, TransactionEntry } from '../types/ledger';

const DB_NAME = 'bolkhata_ledger_db';
const DB_VERSION = 1;
const STORE_CUSTOMERS = 'customers';
const STORE_TRANSACTIONS = 'transactions';
const STORE_SYNC_QUEUE = 'syncQueue';
const STORE_META = 'meta';

const SHOP_SETTINGS_KEY = 'bolkhata_shop_settings';
const SYNC_META_KEY = 'bolkhata_sync_meta';

export const DEFAULT_SHOP_SETTINGS: ShopSettings = {
  shopName: 'Sharma Kirana Store',
  upiId: 'bolkhata@upi',
};

export function getShopSettings(): ShopSettings {
  if (typeof localStorage === 'undefined') return DEFAULT_SHOP_SETTINGS;
  try {
    const raw = localStorage.getItem(SHOP_SETTINGS_KEY);
    if (!raw) return DEFAULT_SHOP_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      shopName: typeof parsed.shopName === 'string' && parsed.shopName.trim() ? parsed.shopName : DEFAULT_SHOP_SETTINGS.shopName,
      upiId: typeof parsed.upiId === 'string' && parsed.upiId.trim() ? parsed.upiId : DEFAULT_SHOP_SETTINGS.upiId,
    };
  } catch {
    return DEFAULT_SHOP_SETTINGS;
  }
}

export function saveShopSettings(settings: ShopSettings): ShopSettings {
  const clean: ShopSettings = {
    shopName: settings.shopName.trim() || DEFAULT_SHOP_SETTINGS.shopName,
    upiId: settings.upiId.trim() || DEFAULT_SHOP_SETTINGS.upiId,
  };
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SHOP_SETTINGS_KEY, JSON.stringify(clean));
  }
  return clean;
}

export function getLastSyncMeta(): { mode: 'cloud' | 'demo'; syncedAt: number | null } {
  if (typeof localStorage === 'undefined') return { mode: 'cloud', syncedAt: null };
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (!raw) return { mode: 'cloud', syncedAt: null };
    return JSON.parse(raw);
  } catch {
    return { mode: 'cloud', syncedAt: null };
  }
}

export const SEEDED_CUSTOMERS: Customer[] = [
  {
    id: 'cust-ramesh-sharma',
    displayName: 'Ramesh Sharma',
    aliases: ['ramesh sharma', 'ramesh', 'sharma', 'sharma ji', 'ramesh ji', 'रमेश शर्मा', 'रमेश', 'शर्मा', 'शर्मा जी'],
    preferredLang: 'hi',
    phone: '919800000001',
    balance: 0,
    updatedAt: Date.now() - 86400000 * 3,
    syncStatus: 'synced',
  },
  {
    id: 'cust-suresh-sharma',
    displayName: 'Suresh Sharma',
    aliases: ['suresh sharma', 'suresh', 'sharma', 'sharma ji', 'suresh ji', 'सुरेश शर्मा', 'सुरेश', 'शर्मा', 'शर्मा जी'],
    preferredLang: 'hi',
    phone: '919800000002',
    balance: 350,
    updatedAt: Date.now() - 86400000 * 2,
    syncStatus: 'synced',
  },
  {
    id: 'cust-gupta-ji',
    displayName: 'Gupta ji',
    aliases: ['gupta ji', 'gupta', 'गुप्ता जी', 'गुप्ता'],
    preferredLang: 'hinglish',
    phone: '919800000003',
    balance: 650,
    updatedAt: Date.now() - 86400000,
    syncStatus: 'synced',
  },
];

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CUSTOMERS)) {
        db.createObjectStore(STORE_CUSTOMERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_TRANSACTIONS)) {
        const txStore = db.createObjectStore(STORE_TRANSACTIONS, { keyPath: 'id' });
        txStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
        db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function txPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function waitTx(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function initAndSeedLedger(): Promise<{
  customers: Customer[];
  transactions: TransactionEntry[];
  pendingSyncCount: number;
}> {
  const db = await openDb();
  const metaTx = db.transaction(STORE_META, 'readonly');
  const seeded = await txPromise(metaTx.objectStore(STORE_META).get('seeded'));

  if (!seeded) {
    const writeTx = db.transaction([STORE_CUSTOMERS, STORE_META], 'readwrite');
    const cStore = writeTx.objectStore(STORE_CUSTOMERS);
    for (const c of SEEDED_CUSTOMERS) {
      cStore.put(c);
    }
    writeTx.objectStore(STORE_META).put({ key: 'seeded', value: true });
    await waitTx(writeTx);
  }

  return getLedgerSnapshot();
}

export async function getLedgerSnapshot(): Promise<{
  customers: Customer[];
  transactions: TransactionEntry[];
  pendingSyncCount: number;
}> {
  const db = await openDb();
  const tx = db.transaction([STORE_CUSTOMERS, STORE_TRANSACTIONS, STORE_SYNC_QUEUE], 'readonly');
  const [customers, rawTxs, queue] = await Promise.all([
    txPromise(tx.objectStore(STORE_CUSTOMERS).getAll()) as Promise<Customer[]>,
    txPromise(tx.objectStore(STORE_TRANSACTIONS).getAll()) as Promise<TransactionEntry[]>,
    txPromise(tx.objectStore(STORE_SYNC_QUEUE).getAll()) as Promise<SyncQueueItem[]>,
  ]);

  const transactions = rawTxs
    .filter((t) => !t.deleted)
    .sort((a, b) => b.createdAt - a.createdAt);

  return {
    customers: customers.sort((a, b) => b.balance - a.balance),
    transactions,
    pendingSyncCount: queue.length,
  };
}

export function normalizeNameQuery(name: string): string {
  return name
    .toLowerCase()
    .replace(/[।?!,;:"']/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Lightweight Devanagari-to-Latin phonetic normalizer so Hindi STT output
 * (e.g. "वर्मा जी", "शर्मा", "रमेश") matches Romanized customer names & vice versa.
 */
export function devanagariToLatin(input: string): string {
  const map: Record<string, string> = {
    'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh',
    'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
    'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h', 'ड़': 'd', 'ढ़': 'dh', 'ज़': 'z', 'फ़': 'f',
    'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
    'ं': 'n', 'ँ': 'n', '्': '', '़': '',
  };
  let out = '';
  for (const ch of input) {
    out += map[ch] !== undefined ? map[ch] : ch;
  }
  return out.toLowerCase();
}

export function findMatchingCustomers(query: string, customers: Customer[]): Customer[] {
  const norm = normalizeNameQuery(query);
  if (!norm) return [];

  const normNoHonorific = norm.replace(/(?:^|\s)(ji|bhai|bhau|ben|dada|sahab|जी|भाई)(?=\s|$)/g, '').trim();
  const latinNorm = devanagariToLatin(normNoHonorific || norm);

  // 1. Exact displayName or exact alias match
  const exactMatches = customers.filter((c) => {
    const dn = c.displayName.toLowerCase();
    if (dn === norm || (normNoHonorific && dn === normNoHonorific)) return true;
    return c.aliases.some((a) => a === norm || (normNoHonorific && a === normNoHonorific));
  });
  if (exactMatches.length > 0) return exactMatches;

  // 2. Token match (e.g. "Sharma ji" matches both Ramesh Sharma and Suresh Sharma)
  const queryTokens = (normNoHonorific || norm).split(' ').filter((t) => t.length >= 2);
  const latinTokens = latinNorm.split(' ').filter((t) => t.length >= 2);

  return customers.filter((c) => {
    const haystack = `${c.displayName.toLowerCase()} ${c.aliases.join(' ')}`;
    if (queryTokens.length > 0 && queryTokens.every((tok) => haystack.includes(tok))) {
      return true;
    }
    const latinHaystack = devanagariToLatin(haystack);
    return latinTokens.length > 0 && latinTokens.every((tok) => latinHaystack.includes(tok));
  });
}

export async function createNewCustomer(
  displayName: string,
  preferredLang: LanguageCode
): Promise<Customer> {
  const db = await openDb();
  const norm = normalizeNameQuery(displayName);
  const noJi = norm.replace(/\b(ji|bhai|जी)\b/g, '').trim();
  const aliases = Array.from(new Set([norm, noJi].filter(Boolean)));

  const customer: Customer = {
    id: `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    displayName,
    aliases,
    preferredLang,
    balance: 0,
    updatedAt: Date.now(),
    syncStatus: 'pending',
  };

  const queueItem: SyncQueueItem = {
    id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'customer',
    payload: customer,
    createdAt: Date.now(),
    attempts: 0,
  };

  const tx = db.transaction([STORE_CUSTOMERS, STORE_SYNC_QUEUE], 'readwrite');
  tx.objectStore(STORE_CUSTOMERS).put(customer);
  tx.objectStore(STORE_SYNC_QUEUE).put(queueItem);
  await waitTx(tx);

  return customer;
}

export async function saveLedgerEntry(params: {
  customer: Customer;
  udhaar: number;
  jama: number;
  note?: string;
  rawTranscript: string;
  language: LanguageCode;
}): Promise<{ entry: TransactionEntry; updatedCustomer: Customer }> {
  const db = await openDb();
  const { customer, udhaar, jama, note, rawTranscript, language } = params;
  const now = Date.now();
  const newBalance = customer.balance + udhaar - jama;

  const updatedCustomer: Customer = {
    ...customer,
    balance: newBalance,
    preferredLang: customer.preferredLang || language,
    updatedAt: now,
    syncStatus: 'pending',
  };

  const entry: TransactionEntry = {
    id: `tx-${now}-${Math.random().toString(36).slice(2, 6)}`,
    customerId: customer.id,
    customerName: customer.displayName,
    udhaar,
    jama,
    balanceAfter: newBalance,
    note,
    rawTranscript,
    language,
    createdAt: now,
    syncStatus: 'pending',
  };

  const queueItem: SyncQueueItem = {
    id: `sync-${now}-${Math.random().toString(36).slice(2, 6)}`,
    kind: 'transaction',
    payload: { entry, customer: updatedCustomer },
    createdAt: now,
    attempts: 0,
  };

  const tx = db.transaction([STORE_CUSTOMERS, STORE_TRANSACTIONS, STORE_SYNC_QUEUE], 'readwrite');
  tx.objectStore(STORE_CUSTOMERS).put(updatedCustomer);
  tx.objectStore(STORE_TRANSACTIONS).put(entry);
  tx.objectStore(STORE_SYNC_QUEUE).put(queueItem);
  await waitTx(tx);

  return { entry, updatedCustomer };
}

export async function undoLastSavedTransaction(): Promise<{
  removedEntry?: TransactionEntry;
  restoredCustomer?: Customer;
}> {
  const db = await openDb();
  const readTx = db.transaction([STORE_TRANSACTIONS, STORE_CUSTOMERS], 'readonly');
  const allTxs = (await txPromise(readTx.objectStore(STORE_TRANSACTIONS).getAll())) as TransactionEntry[];
  const active = allTxs.filter((t) => !t.deleted).sort((a, b) => b.createdAt - a.createdAt);

  if (active.length === 0) {
    return {};
  }

  const target = active[0];
  const customer = (await txPromise(
    readTx.objectStore(STORE_CUSTOMERS).get(target.customerId)
  )) as Customer | undefined;

  const removedEntry: TransactionEntry = { ...target, deleted: true, syncStatus: 'pending' };
  const restoredCustomer: Customer | undefined = customer
    ? {
        ...customer,
        balance: customer.balance - (target.udhaar - target.jama),
        updatedAt: Date.now(),
        syncStatus: 'pending',
      }
    : undefined;

  const queueItem: SyncQueueItem = {
    id: `sync-undo-${Date.now()}`,
    kind: 'undo',
    payload: { transactionId: target.id, restoredCustomer },
    createdAt: Date.now(),
    attempts: 0,
  };

  const writeTx = db.transaction([STORE_CUSTOMERS, STORE_TRANSACTIONS, STORE_SYNC_QUEUE], 'readwrite');
  writeTx.objectStore(STORE_TRANSACTIONS).put(removedEntry);
  if (restoredCustomer) {
    writeTx.objectStore(STORE_CUSTOMERS).put(restoredCustomer);
  }
  writeTx.objectStore(STORE_SYNC_QUEUE).put(queueItem);
  await waitTx(writeTx);

  return { removedEntry, restoredCustomer };
}

export async function syncPendingQueue(isOnline: boolean): Promise<{
  syncedCount: number;
  remainingCount: number;
  syncMode: 'cloud' | 'demo';
  syncedAt: number | null;
}> {
  const db = await openDb();
  const readTx = db.transaction(STORE_SYNC_QUEUE, 'readonly');
  const queue = (await txPromise(readTx.objectStore(STORE_SYNC_QUEUE).getAll())) as SyncQueueItem[];

  if (queue.length === 0) {
    const meta = getLastSyncMeta();
    return { syncedCount: 0, remainingCount: 0, syncMode: meta.mode, syncedAt: meta.syncedAt };
  }

  if (!isOnline) {
    const meta = getLastSyncMeta();
    return { syncedCount: 0, remainingCount: queue.length, syncMode: meta.mode, syncedAt: meta.syncedAt };
  }

  let syncMode: 'cloud' | 'demo' = 'cloud';
  let syncedAt = Date.now();

  try {
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: queue }),
    });
    if (res.status === 404) {
      // Static preview environment fallback: mark synced locally as Demo Sync
      syncMode = 'demo';
    } else if (!res.ok) {
      const meta = getLastSyncMeta();
      return { syncedCount: 0, remainingCount: queue.length, syncMode: meta.mode, syncedAt: meta.syncedAt };
    } else {
      const data = await res.json().catch(() => null);
      if (data && typeof data.syncedAt === 'number') {
        syncedAt = data.syncedAt;
      } else if (data && typeof data.syncedAt === 'string') {
        const parsedTs = Date.parse(data.syncedAt);
        if (!Number.isNaN(parsedTs)) syncedAt = parsedTs;
      }
    }
  } catch {
    const meta = getLastSyncMeta();
    return { syncedCount: 0, remainingCount: queue.length, syncMode: meta.mode, syncedAt: meta.syncedAt };
  }

  // Mark customers & transactions synced and clear queue
  const rwTx = db.transaction([STORE_CUSTOMERS, STORE_TRANSACTIONS, STORE_SYNC_QUEUE], 'readwrite');
  const cStore = rwTx.objectStore(STORE_CUSTOMERS);
  const tStore = rwTx.objectStore(STORE_TRANSACTIONS);
  const qStore = rwTx.objectStore(STORE_SYNC_QUEUE);

  const [customers, txs] = await Promise.all([
    txPromise(cStore.getAll()) as Promise<Customer[]>,
    txPromise(tStore.getAll()) as Promise<TransactionEntry[]>,
  ]);

  for (const c of customers) {
    if (c.syncStatus === 'pending') {
      cStore.put({ ...c, syncStatus: 'synced' });
    }
  }
  for (const t of txs) {
    if (t.syncStatus === 'pending') {
      tStore.put({ ...t, syncStatus: 'synced' });
    }
  }
  for (const q of queue) {
    qStore.delete(q.id);
  }
  await waitTx(rwTx);

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SYNC_META_KEY, JSON.stringify({ mode: syncMode, syncedAt }));
  }

  return { syncedCount: queue.length, remainingCount: 0, syncMode, syncedAt };
}

export async function resetDemoLedger(): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_CUSTOMERS, STORE_TRANSACTIONS, STORE_SYNC_QUEUE, STORE_META],
    'readwrite'
  );
  tx.objectStore(STORE_CUSTOMERS).clear();
  tx.objectStore(STORE_TRANSACTIONS).clear();
  tx.objectStore(STORE_SYNC_QUEUE).clear();
  tx.objectStore(STORE_META).clear();
  await waitTx(tx);
  await initAndSeedLedger();
}
