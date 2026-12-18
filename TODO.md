# TODO

- [ ] 可选模块：Cloudflare 云同步（等待开通产品并提供凭证后实现）
  - 建议产品：Cloudflare Workers（免费额度足够）+ KV（或 D1），不引入自建服务器。
  - 客户端默认保持纯本地；用户在设置/工具中主动开启云同步后才上传。
  - 计划：匿名同步码（设备间输入同一同步码即可关联）+ WebCrypto AES-GCM 端到端加密，Worker 只保存密文；支持手动同步与自动同步、冲突合并（沿用 v7 备份结构与数据指纹）、删除云端数据。
  - 待用户开通后提供：Worker 部署方式/API Token（或 Worker URL）与 KV/D1 命名空间信息；随后补 Worker 代码、设置界面、测试与 README。
