# 项目进度记录

## 2026-12-18 · T01 / T02 合入 main

按维护者要求依次合并，保留提交历史并使用 merge commit；未删除已有历史分支，未部署，未自动进入 T03 正式实现。

| 顺序 | PR | 内容 | 合并提交 |
|---|---|---|---|
| 1 | [#1](https://github.com/howe12/board-anatomy/pull/1) | T01 Radxa ZERO 3W V1.11 板卡证据与定位台账；合并前在 PR 头提交本地复跑 T01 正向校验与 7/7 负例 | `eeb6025e9b47f291fae2cb9306657f8e1d5f3408` |
| 2 | [#2](https://github.com/howe12/board-anatomy/pull/2) | T02 二维学习页任务书、首屏设计与验收清单（文档 4 文件，+56/-1） | `b9cba5c4f0b2390d3df0a00791d664c86a2a5379` |
| 3 | [#3](https://github.com/howe12/board-anatomy/pull/3) | T02 二维学习页与首课；先合 #1/#2 后，把 main 同步回分支（`9d46d7f`）并确认仅剩 T02 的 44 个文件增量、CI 成功后合入 | `c0b9bd2e932760da662b340b689ceb8bac9e9e65` |

合并后的 `main`：`c0b9bd2e932760da662b340b689ceb8bac9e9e65`。T02 两轮独立复核通过（第二轮：`PR #3 review 6395668610`，HEAD `6270819`），评审记录与未测项见 [T02 验证记录](T02-verification.md)。下一次维护者复核可按 PR 历史与 `docs/T03-RESEARCH.md` 继续。

### 合并后同步 main 的复测

在本地 `main` 上重新同步并执行：

- `npm ci` → exit 0（44 个包，0 个已知漏洞）
- `npm run check` → exit 0；T02 数据校验 0 errors（24 inventory / 31 sources / 24 scene nodes / 8 edges / 1 lesson / 3 knowledge cards）
- `npm test` → exit 0；4 个测试文件、26 个测试通过
- `npm run build` → exit 0（Vite 8.4.4；主脚本 48.37 kB、样式 32.65 kB，未压缩）
- `node boards/radxa-zero-3w/v1.11/validate.mjs` → exit 0；T01 正向 PASS
- `node boards/radxa-zero-3w/v1.11/negative-cases.mjs` → exit 0；7/7 负例拒绝、baseline 通过
- 预览运行中 `node scripts/smoke-e2e.mjs` → exit 0；浏览器回归 62/62 通过（Windows 无头 Edge；桌面 1280×720、手机 390×844 模拟触摸）

### 下一步

- T03 已按用户“按照最合适先直接执行”的要求，在 PR #4（`dsh/t03-pre-research`）中实现三维学习页：Three.js 整板、U1/U10/J6 抬升/回装、正背翻转、目录/画布选中、2D/3D 切换、无 WebGL2 回退、共享数据与可选 `model3d` 字段。**尚待评审，未合并 main**。
- [T03 前期技术调研](T03-RESEARCH.md) 与 [T03 详细设计](T03-DESIGN.md) 保留为设计与验收依据；[T03 实现验证记录](T03-verification.md) 记录命令、截图、实测资源计数与未测项。
- T04 的连续时间轴、断电练习与测验仍未开始；不部署、不删除历史分支、不扩大开发范围。
