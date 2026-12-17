# GitHub Pages 部署说明

## 在线地址

- 站点：<https://howe12.github.io/board-anatomy/>
- 仓库：<https://github.com/howe12/board-anatomy>（公开，项目站点）
- 来源：`main` 分支的构建产物 `dist/`；页面没有服务端运行时代码，所有课程状态放在 URL hash。

首次由用户要求“做成 GitHub.io 形式的网站”后启用 GitHub Pages：仓库 Pages 的 `build_type` 为 `workflow`、HTTPS 强制开启。站点由 `.github/workflows/deploy-pages.yml` 构建和发布，不依赖长期令牌或自定义域名。

## 工作流

工作流在以下情况运行：

- push 到 `main`；
- 在 Actions 页或 `gh workflow run deploy-pages.yml --ref main` 手动运行。

`build` job：

1. `npm ci`；`npm run check`；`npm test`；`npm run build`；T01 正/负例校验；
2. 在 `dist/` 放 `.nojekyll`；
3. `actions/configure-pages@v5` + `actions/upload-pages-artifact@v3` 上传整个 `dist/`。

`deploy` job 使用 `github-pages` environment 和 `actions/deploy-pages@v4`；工作流权限为 `contents: read`、`pages: write`、`id-token: write`。并发组为 `pages`，`cancel-in-progress: false`，避免旧产物覆盖新发布。CI 与 Pages 工作流都只读取仓库；没有额外 secrets。

## 路径与静态产物

- `vite.config.ts` 的 `base` 是 `/board-anatomy/`，与项目页地址一致；`index.html`、哈希 assets、`boards/` JSON 和三维懒加载 chunk 都在这个子路径下。
- `boards/` 由 Vite 插件原样复制到 `dist/boards/`；`tests/fixtures/` 不进入构建，也不在 `boards/index.json` 中。
- 入口只加载二维代码，Three.js chunk 仅在 3D 需要时动态导入；无 WebGL2 回退不会请求该 chunk。
- 页面使用 hash 保存 view/selection/side/config/course 状态，不需要 404 fallback、 rewrite 规则或服务端；复制带 hash 的链接刷新仍恢复状态。
- 只发布 `dist/`；`docs/`、`tests/`、`.github/`、下载的官方参考包和本机路径不进入 Pages 产物。

## 本地复现与验证线上

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1
node scripts/smoke-e2e.mjs

# 把同一套浏览器冒烟指向线上 Page（README 有 Edge 前置说明）
PREVIEW_URL=https://howe12.github.io/board-anatomy/ node scripts/smoke-e2e.mjs
```

线上检查覆盖默认 3D 首屏、画布 raycast 选中/抬升/回装、J6 翻面、2D↔3D、刷新恢复、WebGL2 fallback 及 T02 的二维回归。具体结果/日期记录在 PR #4 与 [项目进度](PROGRESS.md)。

## 回滚与重发

- 代码回滚：恢复 `main` 上一次已验证的构建提交，再 push；工作流会重新构建并发布该提交。
- 仅重发当前 main：在 Actions 运行 `Deploy GitHub Pages` 的 workflow_dispatch；新 run 完成后旧 artifact 不再对外。
- Pages 设置中可停用站点；恢复时需重新将 Pages 的 source 设为 GitHub Actions（`build_type=workflow`）。
- 若改动静态资源路径，先同步改 `vite.config.ts` 的 `base` 和 README/文档中的链接，再验证子路径与刷新，最后合并。

## 未覆盖

- 这只是 GitHub Pages 基础静态托管，不等于 T06 的性能/可访问性验收；未测真机帧率、跨浏览器、屏幕阅读器或自定义域名。
- 未使用个人访问令牌作为 GitHub Actions secret；本地 API 启用 Pages 的凭据不写入仓库。
