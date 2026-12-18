# 项目进度记录

## 2026-12-18 · T03A 零基础导览（实现 PR，等待主控独立评审）

按 [BEGINNER.md](BEGINNER.md) 的 T03A 段实现，分支 `dsh/t03a-beginner-guide`；只交付一个实现 PR，不自动合并、部署或进入 T04。

- **入口与流程**：裸地址首次打开显示「我第一次看板」「自由探索」「学画一块板」三个入口；“学画一块板”只有 T04/T04A/T04B 可读预览，无空按钮；已有状态深链接直接定位。旧折叠导读收成一个入口，导览沿用现有右栏/手机抽屉，没有第三维或新栏。六站依次是照片情景、卡和卡槽、主控、运行内存、小件、四角色配对，含上一步/下一步/跳过/从头看/退出恢复和完成后的回看、五步读卡入口。
- **中文与查词**：29 条术语覆盖必选前缀/缩写并补充通用概念，每条有中文、白话、例子、易混点；导览内可就地查，关闭后焦点回原词。顶栏与欢迎层都能按位号、型号、中文、别名搜索；纯字母数字按 token 边界匹配，`u1`/`主控`/`RK3566` 首条为同一 U1 主控，U10、U19、1U1 不再被当作 U1。
- **数据与证据**：新增 `boards/radxa-zero-3w/v1.11/beginner.json`、`src/beginner.ts`、`src/beginnerRender.ts`；`validateBeginnerData`、`validateBeginnerGlossary` 并进既有数据检查。C160 显示 22uF 6.3V / VCC_DDR 证据，R146 与任意仅有类别证据的 R 写“本位号功能待核实”；通用 R1、1 kΩ、0603 示例独立于实板。eMMC 按配置单独说明，未选装时不当作实装器件。
- **视图层**：`render.ts`、`main.ts`、`three3d.ts`、`styles.css` 接入欢迎层、搜索、导览抽屉与标注投影。默认只标当前中文角色，提供显示位号开关；练习开始前抑制旧高亮，答错时只高亮对应器件。二维回退同样默认隐藏原始标注并可切换。保留现有 3D 模型、382 小件位号图锚点、抬升/回装、翻面旋转、2D/3D 与子路径刷新；T01 台账事实未改。
- **实际验证**：2026-12-18 本地最终构建上 `npm ci` exit 0；`npm run check` exit 0（24 inventory / 31 sources / 24 scene nodes / 8 edges / 1 lesson / 3 knowledge cards）；`npm test` exit 0（6 文件、50/50，新增 `tests/t03a.test.ts` 12 项）；`npm run build` exit 0；T01 正向 PASS、负例 7/7 拒绝；`npm run test:e2e` exit 0（既有回归 85/85 + T03A 77/77）；`npm run screenshots:t03a` 重拍 19 张。覆盖 1280×720、390×844、320×568、844×390、触摸点击、键盘 Enter/Escape、无 WebGL2 文本路线、配置切换和减少动态效果；包括 C160/R146 两类样本与真实 3D 小件点击。完整命令、截图与未测项见 [T03A 验证记录](T03A-verification.md)，外部方法比较见 [开源项目实现调研](OPEN-SOURCE-RESEARCH.md)。
- **评审前自检修订**：关闭术语卡后焦点与滚动回到原词；桌面和手机对话框内 Escape 只关术语卡、不误退导览；quiz 开始/答题后舞台提示不再沿用旧“当前中文角色”；二维/无 WebGL 小件提示改用文字目录文案，隐藏的 2D 标注同时从辅助技术隐藏。本轮仍是 T03A 内部优化，不合并、不部署、不进入 T04。
- **未决/未做**：没有真实新手参与、真实手机 GPU/Safari/Firefox/屏幕阅读器实测，也没有 CI/线上结果可引用；等待主控独立评审。

## 2026-12-18 · T03 真实风格增强（PR #5）

用户反馈“嵌入式板要结合板子图分析、需要更真实并显示电阻等小件、且没有基础”。PR #5 在已上线的 T03 三维页面上追加：

- 从 V1.11 top/bottom SMB 位号图解析 **382 个小件锚点**（正面 135/背面 247；118 R、213 C；其余 L/D/Q/Y/FB/LED/小芯片/连接器等），排除已建模大件与不贴的 R45/R46；额外 `view3d.silk` 加入 bottom DXF 的 7 个背面丝印文字。
- `src/three3d.ts`：InstancedMesh 画小件本体/金属端头，加入绿油渐变、焊盘、细纹、过孔和装饰走线；hover/tap 小件显示 `R146 · 电阻` 位号+类别 tooltip；初学折叠导读 + `docs/BOARD-READING.md` 解释 U1/U10/J6、丝印字母和教学近似边界。
- 实测：`npm test` 38/38；`npm run build` exit 0（entry JS gzip 18.58 kB、CSS gzip 9.34 kB、3D chunk gzip 158.18 kB）；无头 Edge e2e **85/85**（含小件计数/导读/hover）；首帧 `triangles=43096, drawCalls=39, smallPartCount=382`，落在设计硬上限 80k/60 内，同轮将目标预算更新为 ≤50k/≤45。
- 小件坐标来自 SMB 文字框中心而非封装中心；尺寸、朝向、走线纹理为教学示意，不能当作真实布线、制造尺寸或官方 CAD；因此小件是**显示层**，不增加目录条目，不做 T04/T05。真机帧率、移动 GPU、跨浏览器仍列未测。

## 2026-12-18 · T03 合入与 GitHub Pages 上线

按用户要求“做成 GitHub.io 形式的网站”，T03 三维学习页随 PR #4 合入 `main`；仓库 Pages 的 `build_type` 设为 `workflow`，新增 `.github/workflows/deploy-pages.yml`。在线站点：<https://howe12.github.io/board-anatomy/>。工作流在 `main` push（以及手动触发）时安装、校验、构建、上传 `dist/` 并用 `actions/deploy-pages` 发布；不依赖自定义域名或额外 secrets。路径、手动触发、线上复测方式与回滚见 [GitHub Pages 部署说明](DEPLOYMENT.md)。

上线前的本地证据：`npm ci` exit 0；`npm run check` exit 0；`npm test` 5 文件 34/34 通过；`npm run build` exit 0（入口 JS gzip 17.53 kB、CSS gzip 8.98 kB、3D 懒 chunk gzip 155.43 kB）；T01 正向 PASS 与 7/7 负例拒绝；无头 Edge `node scripts/smoke-e2e.mjs` 82/82 检查通过；[T03 验证记录](T03-verification.md) 已更新含 4 张 3D 截图与未测项。GitHub Actions 的 Pages deployment 结果以 [Actions run 历史](https://github.com/howe12/board-anatomy/actions/workflows/deploy-pages.yml) 与本 PR 复测记录为准。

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

- T03 已合入 main 并上线到 GitHub Pages：Three.js 整板、U1/U10/J6 抬升/回装、正背翻转、目录/画布选中、2D/3D 切换、无 WebGL2 回退、共享数据与可选 `model3d` 字段；[T03 前期技术调研](T03-RESEARCH.md)、[T03 详细设计](T03-DESIGN.md) 与 [T03 实现验证记录](T03-verification.md) 保留为设计与验收依据。
- T04 的连续时间轴、断电练习与测验仍未开始；不删除历史分支、不扩大开发范围。
