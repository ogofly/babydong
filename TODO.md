# TODO

- [x] 可选模块：Cloudflare 云同步（客户端 + Worker 代码已实现，默认关闭）
  - 客户端：工具与数据 → 云同步（可选）；生成/输入同步码，AES-GCM 端到端加密后上传；自动同步、手动同步、冲突处理（使用云端/保留本机）、关闭并删除云端数据。
  - Worker：`cloudflare/worker.mjs` + `cloudflare/schema.sql` + `cloudflare/wrangler.toml.example` + `cloudflare/README.md`；支持 Workers + D1（绑定 `DB`）或 Workers + KV（绑定 `SYNC_KV`）。
  - 单元测试：`node --test test/worker.test.mjs`；本地 mock Worker 端到端已验证双设备同步、冲突与删除。
- [ ] 部署 Cloudflare 并配置默认同步地址（等待开通产品并提供凭证 / Worker URL）
  - 开通 Cloudflare 后部署 `cloudflare/`（Workers + D1 或 KV），把 Worker 地址填入 `index.html` 的 `DEFAULT_SYNC_ENDPOINT` 作为默认服务地址并重新部署 Pages；
  - 当前未配置默认地址时，用户可在同步弹层「高级设置：同步服务地址」手动填写自己的 Worker URL。
