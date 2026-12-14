# 计胎动 · 极简离线 PWA (v6.2)

零外部依赖的孕期自我胎动监测离线 PWA，所有数据保存在本机浏览器 `localStorage`，不上传云端。

## 早/中/晚自动归类规则

* **早**：`05:00 – 11:59`
* **中**：`12:00 – 17:59`
* **晚**：`18:00 – 次日 04:59`（凌晨 00:00–04:59 自动归入前一日晚时段）

## GitHub Pages 快速部署

```bash
cd fetal-movement-pwa-v6.2
git init -b main
git add .
git commit -m "deploy fetal movement pwa v6.2"
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

随后在 GitHub 仓库的 **Settings → Pages** 中选择 `Deploy from a branch` → `main` / `/ (root)` 保存即可。
