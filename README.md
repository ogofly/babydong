# 计胎动 · 离线 PWA (v4)

零外部依赖的孕期自我胎动监测离线 PWA，数据保存在本机浏览器 `localStorage`，不上传云端。

## 早/中/晚自动判定规则

* **早**：`05:00 – 11:59`
* **中**：`12:00 – 17:59`
* **晚**：`18:00 – 次日 04:59`

## 部署方式

1. **Cloudflare Pages（推荐）**：直接拖拽解压目录部署，内置 `_headers` 自动确保 `sw.js` 及时更新。
2. **Nginx / Caddy 自托管**：配置为 HTTPS 静态根目录，对 `sw.js` 设置 `Cache-Control: no-cache`。
3. **本地预览**：`python3 -m http.server 8080`，访问 `http://localhost:8080`。
