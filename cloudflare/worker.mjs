/**
 * 孕期小工具 · 可选云同步 Worker（Cloudflare Workers）
 *
 * 存储：D1（绑定名 DB，推荐）或 KV（绑定名 SYNC_KV，二选一即可）
 * 接口：
 *   GET    /v1/sync/:id   -> { ok, v, iv, ciphertext, deviceId, updatedAt } / 404
 *   PUT    /v1/sync/:id   -> { ok, updatedAt }
 *   DELETE /v1/sync/:id   -> { ok }
 *   GET    /health        -> { ok, service }
 *
 * 客户端在本机用同步码派生 AES-GCM 密钥并加密后才上传，Worker 只保存密文。
 * id 是由同步码派生的 32 位十六进制串（不可逆），同时充当访问凭证。
 */

const ID_RE = /^[a-f0-9]{32}$/;
const BASE64_RE = /^[A-Za-z0-9+/=]+$/;
const MAX_BODY_BYTES = 512 * 1024;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
  'Access-Control-Max-Age': '86400',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    }, CORS_HEADERS),
  });
}

function empty(status = 204) {
  return new Response(null, { status, headers: CORS_HEADERS });
}

function storageKind(env) {
  if (env && env.DB) return 'd1';
  if (env && env.SYNC_KV) return 'kv';
  return '';
}

// ---------- D1 ----------
async function d1Get(env, id) {
  const row = await env.DB
    .prepare('SELECT payload, updated_at FROM sync_blobs WHERE id = ?')
    .bind(id)
    .first();
  if (!row) return null;
  let payload;
  try {
    payload = JSON.parse(row.payload);
  } catch (e) {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;
  return Object.assign({}, payload, { updatedAt: Number(row.updated_at) || 0 });
}

async function d1Put(env, id, record) {
  const now = Date.now();
  await env.DB
    .prepare('INSERT INTO sync_blobs (id, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at')
    .bind(id, JSON.stringify(record), now)
    .run();
  return now;
}

async function d1Delete(env, id) {
  await env.DB.prepare('DELETE FROM sync_blobs WHERE id = ?').bind(id).run();
}

// ---------- KV ----------
async function kvGet(env, id) {
  const raw = await env.SYNC_KV.get(id);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

async function kvPut(env, id, record) {
  const now = Date.now();
  await env.SYNC_KV.put(id, JSON.stringify(Object.assign({}, record, { updatedAt: now })));
  return now;
}

async function kvDelete(env, id) {
  await env.SYNC_KV.delete(id);
}

function validatePutBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'invalid_body';
  if (body.v !== 1) return 'unsupported_version';
  if (typeof body.iv !== 'string' || !body.iv || body.iv.length > 64 || !BASE64_RE.test(body.iv)) {
    return 'invalid_iv';
  }
  if (typeof body.ciphertext !== 'string' || !body.ciphertext || body.ciphertext.length > MAX_BODY_BYTES || !BASE64_RE.test(body.ciphertext)) {
    return 'invalid_ciphertext';
  }
  if (body.deviceId != null && (typeof body.deviceId !== 'string' || body.deviceId.length > 64)) {
    return 'invalid_device_id';
  }
  return '';
}

async function handle(request, env) {
  if (request.method === 'OPTIONS') return empty(204);

  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (path === '/' || path === '/health' || path === '/v1/health') {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return json({ ok: false, error: 'method_not_allowed' }, 405);
    }
    return json({ ok: true, service: 'babydong-sync' });
  }

  const m = path.match(/^\/v1\/sync\/([^/]+)$/);
  if (!m) return json({ ok: false, error: 'not_found' }, 404);
  const id = m[1];
  if (!ID_RE.test(id)) return json({ ok: false, error: 'invalid_id' }, 400);

  const kind = storageKind(env);
  if (!kind) return json({ ok: false, error: 'storage_not_configured' }, 500);

  if (request.method === 'GET') {
    const record = kind === 'd1' ? await d1Get(env, id) : await kvGet(env, id);
    if (!record) return json({ ok: false, error: 'not_found' }, 404);
    return json({
      ok: true,
      v: 1,
      iv: record.iv,
      ciphertext: record.ciphertext,
      deviceId: record.deviceId || '',
      updatedAt: Number(record.updatedAt) || 0,
    });
  }

  if (request.method === 'PUT') {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return json({ ok: false, error: 'payload_too_large' }, 413);
    let body;
    try {
      body = JSON.parse(raw);
    } catch (e) {
      return json({ ok: false, error: 'invalid_json' }, 400);
    }
    const err = validatePutBody(body);
    if (err) return json({ ok: false, error: err }, 400);
    const record = {
      v: 1,
      iv: body.iv,
      ciphertext: body.ciphertext,
      deviceId: typeof body.deviceId === 'string' ? body.deviceId.slice(0, 64) : '',
    };
    const updatedAt = kind === 'd1' ? await d1Put(env, id, record) : await kvPut(env, id, record);
    return json({ ok: true, updatedAt });
  }

  if (request.method === 'DELETE') {
    if (kind === 'd1') await d1Delete(env, id);
    else await kvDelete(env, id);
    return json({ ok: true });
  }

  return json({ ok: false, error: 'method_not_allowed' }, 405);
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (e) {
      return json({ ok: false, error: 'internal_error' }, 500);
    }
  },
};
