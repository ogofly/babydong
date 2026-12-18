import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/worker.mjs';

function createKV() {
  const map = new Map();
  return {
    map,
    async get(k) { return map.has(k) ? map.get(k) : null; },
    async put(k, v) { map.set(k, v); },
    async delete(k) { map.delete(k); },
  };
}

function createD1() {
  const rows = new Map();
  return {
    rows,
    prepare(sql) {
      let params = [];
      return {
        bind(...args) { params = args; return this; },
        async first() {
          if (!sql.includes('SELECT')) throw new Error('unexpected sql');
          const row = rows.get(params[0]);
          return row || null;
        },
        async run() {
          if (sql.includes('INSERT')) {
            rows.set(params[0], { payload: params[1], updated_at: params[2] });
          } else if (sql.includes('DELETE')) {
            rows.delete(params[0]);
          } else {
            throw new Error('unexpected sql: ' + sql);
          }
          return { success: true };
        },
      };
    },
  };
}

const ID = 'a'.repeat(32);
const VALID_BODY = { v: 1, iv: 'MTIzNDU2Nzg5MDEy', ciphertext: 'YWJjZGVm', deviceId: 'dev-1' };

function req(method, path, body, headers = {}) {
  const init = { method, headers: Object.assign({}, headers) };
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
    init.headers['Content-Type'] = init.headers['Content-Type'] || 'application/json';
  }
  return new Request('https://sync.test' + path, init);
}

test('OPTIONS 预检返回 CORS 头', async () => {
  const res = await worker.fetch(req('OPTIONS', '/v1/sync/' + ID), { SYNC_KV: createKV() });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  assert.ok(res.headers.get('Access-Control-Allow-Methods').includes('PUT'));
});

test('health 接口', async () => {
  const res = await worker.fetch(req('GET', '/health'), {});
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.service, 'babydong-sync');
});

test('未配置存储时返回 500', async () => {
  const res = await worker.fetch(req('GET', '/v1/sync/' + ID), {});
  assert.equal(res.status, 500);
  assert.equal((await res.json()).error, 'storage_not_configured');
});

test('KV：PUT / GET / DELETE 生命周期', async () => {
  const env = { SYNC_KV: createKV() };
  let res = await worker.fetch(req('GET', '/v1/sync/' + ID), env);
  assert.equal(res.status, 404);

  res = await worker.fetch(req('PUT', '/v1/sync/' + ID, VALID_BODY), env);
  assert.equal(res.status, 200);
  const put = await res.json();
  assert.equal(put.ok, true);
  assert.ok(Number.isFinite(put.updatedAt));
  const stored = JSON.parse(env.SYNC_KV.map.get(ID));
  assert.equal(stored.ciphertext, VALID_BODY.ciphertext);
  assert.equal(stored.iv, VALID_BODY.iv);
  assert.equal(stored.v, 1);

  res = await worker.fetch(req('GET', '/v1/sync/' + ID), env);
  assert.equal(res.status, 200);
  const got = await res.json();
  assert.equal(got.ciphertext, VALID_BODY.ciphertext);
  assert.equal(got.deviceId, 'dev-1');
  assert.equal(got.updatedAt, put.updatedAt);

  res = await worker.fetch(req('DELETE', '/v1/sync/' + ID), env);
  assert.equal(res.status, 200);
  res = await worker.fetch(req('GET', '/v1/sync/' + ID), env);
  assert.equal(res.status, 404);
});

test('D1：PUT / GET / DELETE 生命周期', async () => {
  const env = { DB: createD1() };
  let res = await worker.fetch(req('PUT', '/v1/sync/' + ID, VALID_BODY), env);
  assert.equal(res.status, 200);
  const put = await res.json();
  assert.ok(put.updatedAt > 0);
  assert.equal(env.DB.rows.size, 1);

  // 覆盖写入
  res = await worker.fetch(req('PUT', '/v1/sync/' + ID, Object.assign({}, VALID_BODY, { ciphertext: 'bmV3' })), env);
  assert.equal(res.status, 200);
  res = await worker.fetch(req('GET', '/v1/sync/' + ID), env);
  let got = await res.json();
  assert.equal(got.ciphertext, 'bmV3');
  assert.equal(got.ok, true);

  res = await worker.fetch(req('DELETE', '/v1/sync/' + ID), env);
  assert.equal(res.status, 200);
  assert.equal(env.DB.rows.size, 0);
  res = await worker.fetch(req('GET', '/v1/sync/' + ID), env);
  assert.equal(res.status, 404);
});

test('校验 id、方法、请求体与大小', async () => {
  const env = { SYNC_KV: createKV() };
  let res = await worker.fetch(req('GET', '/v1/sync/not-a-valid-id'), env);
  assert.equal(res.status, 400);
  res = await worker.fetch(req('POST', '/v1/sync/' + ID, VALID_BODY), env);
  assert.equal(res.status, 405);
  res = await worker.fetch(req('PUT', '/v1/sync/' + ID, 'not json'), env);
  assert.equal(res.status, 400);
  res = await worker.fetch(req('PUT', '/v1/sync/' + ID, { v: 2, iv: VALID_BODY.iv, ciphertext: VALID_BODY.ciphertext }), env);
  assert.equal(res.status, 400);
  res = await worker.fetch(req('PUT', '/v1/sync/' + ID, { v: 1, iv: 'bad!!', ciphertext: VALID_BODY.ciphertext }), env);
  assert.equal(res.status, 400);
  res = await worker.fetch(req('PUT', '/v1/sync/' + ID, { v: 1, iv: VALID_BODY.iv, ciphertext: '' }), env);
  assert.equal(res.status, 400);
  res = await worker.fetch(req('PUT', '/v1/sync/' + ID, { v: 1, iv: VALID_BODY.iv, ciphertext: 'a'.repeat(512 * 1024 + 1) }), env);
  assert.equal(res.status, 413);
});
