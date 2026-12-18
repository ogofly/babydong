# 可选云同步：Cloudflare Workers 部署说明

这个目录是「孕期小工具」PWA 的可选云同步后端。它只保存客户端加密后的密文，不保存同步码明文，也不做账号系统。

- **免费方案**：Cloudflare Workers + D1（推荐，免费额度写操作更多）或 Workers + KV。
- **接口**：`GET/PUT/DELETE /v1/sync/:id`，另有 `GET /health`。
- **隐私**：浏览器本机用同步码派生 AES-GCM 密钥加密后才上传；Worker 只存 `iv` + 密文 + 更新时间。

## 部署（二选一）

```sh
# 安装并登录 wrangler
npm install -g wrangler
wrangler login

cd cloudflare
cp wrangler.toml.example wrangler.toml
```

### 方案 A：Workers + D1（推荐）

```sh
wrangler d1 create babydong-sync
# 把输出里的 database_id 填入 wrangler.toml
wrangler d1 execute babydong-sync --remote --file=schema.sql
wrangler deploy
```

### 方案 B：Workers + KV

```sh
wrangler kv namespace create SYNC_KV
# 把输出里的 id 填入 wrangler.toml（取消 kv_namespaces 注释，并注释 d1_databases）
wrangler deploy
```

部署成功后终端会输出 Worker 地址，例如：

```
https://babydong-sync.<your-subdomain>.workers.dev
```

把该地址填入 PWA「工具与数据 → 云同步（可选）→ 同步服务地址」即可立即使用；
后续也可以把地址写进 `index.html` 的 `DEFAULT_SYNC_ENDPOINT` 作为默认服务地址。

## 本地测试

```sh
node --test test/worker.test.mjs
```
