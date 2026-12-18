# Board Anatomy · 开发板拆解实验室

**为什么板上已经有存储，还需要一颗内存？** 从 Radxa ZERO 3W 开始，点击板上的器件，拆开看它的位置，再跟着一次程序加载，看数据经过谁、谁在发命令、谁负责供电。

T01 与 T02 已合入 `main`（2026-12-18，合并后 `c0b9bd2`；T02-R1 复审通过）：第一张可交互二维学习页包含 Radxa ZERO 3W V1.11 文档版的正背定位、模块目录、U1/U10/J6 教学卡、依据台账、eMMC 选装配置和五步首课。T03 三维学习页已在 PR #4 实现并合入 `main`：Three.js 整板、三核心几何抬升/回装、翻面/转动/缩放、2D/3D 切换与无 WebGL2 回退。站点已发布到 GitHub Pages；T04 的连续时间轴与断电对照练习尚未进入。T03A 的零基础导览与位号查找由本实现分支 `dsh/t03a-beginner-guide` 交付，等待独立评审，未合并、未部署。本仓库不操作真机。

2026-12-18 追加的真实风格层从 V1.11 top/bottom 位号图提取 **382 个电阻/电容等小件锚点**（118 R、213 C，另有电感、二极管、晶体管、晶振、小芯片等），在三维里以金属端头、绿油纹理、焊盘和丝印显示；小件可悬停或点按看位号/类别。T03A 在裸地址首次打开时提供「我第一次看板」「自由探索」「学画一块板」三入口；六站导览从“照片放在哪”走到四角色配对，包含中文术语就地解释、位号/型号/别名搜索、可重试练习和证据分层的小件样本。无 WebGL2 时同一路线可在二维文本界面走完。详见 [T03A 验证记录](docs/T03A-verification.md) 与 [开源项目实现调研](docs/OPEN-SOURCE-RESEARCH.md)。小件的大小、朝向和程序化走线仍是教学近似，见 [第一次看板：从大件到小件](docs/BOARD-READING.md) 与 [T03 验证记录](docs/T03-verification.md)。

## 在线访问

[https://howe12.github.io/board-anatomy/](https://howe12.github.io/board-anatomy/)

这是 `main` 的纯静态 GitHub Pages 站点（基础路径 `/board-anatomy/`）。`.github/workflows/deploy-pages.yml` 在 `main` push 或手动触发时先校验、构建，再发布 `dist/`；视图/选中项/课程状态在 URL hash 中，无需服务端路由。部署方式、手动触发与回滚见 [GitHub Pages 部署说明](docs/DEPLOYMENT.md)。

## 本地运行

需要 Node.js 24 与 npm（版本锁定在 `package.json` / `package-lock.json`）。首次安装：

```sh
npm ci
```

开发服务器（站点固定使用 `/board-anatomy/` 基础路径）：

```sh
npm run dev
# 打开 http://localhost:5173/board-anatomy/
```

生产构建与本地预览：

```sh
npm run build
npm run preview -- --host 127.0.0.1
# 打开 http://127.0.0.1:4173/board-anatomy/
# 在此路径刷新页面、复制带 hash 的链接可恢复板面、选中项、配置与首课步骤
```

构建会把 `boards/` 原样复制到 `dist/boards/`，页面运行时从同一子路径读取 JSON 与数据生成的 SVG；`dist/` 不提交。`npm run build` 前会重跑数据校验与类型检查。

## 检查与测试

```sh
npm run check                         # tsc --noEmit + 台账/边/课程结构校验
npm test                              # Vitest：数据、镜像、状态、选装过滤、两节点测试板
npm run build                         # 生产构建（带基础路径）
node boards/radxa-zero-3w/v1.11/validate.mjs          # T01 正向校验，保留
node boards/radxa-zero-3w/v1.11/negative-cases.mjs    # T01 7 个负例，保留
```

浏览器冒烟与截图需要系统 Microsoft Edge（通过 `playwright-core` 使用，不额外下载浏览器）以及一个已启动的 `npm run preview`：

```sh
# 另一个终端里
npm run preview -- --host 127.0.0.1
npm run test:e2e                      # T02/T03 回归 + T03A 导览、搜索、手机与无 WebGL 检查
npm run screenshots                   # 重拍 T02/T03 的验收截图
npm run screenshots:t03a              # 重拍 T03A 的欢迎、导览、搜索与回退截图
```

可用 `PREVIEW_URL` 覆盖预览地址（例如把检查指向线上 Pages 站点），用 `EDGE_PATH` 指定 Edge 可执行文件。浏览器检查与截图是本地自测，不在 CI 中跑；CI 执行安装、检查、单测、构建与 T01 两个校验；Pages 部署工作流还会构建并上传站点产物。

## 数据与实现边界

- `boards/index.json` 注册板型、版本、配置和 `boardFrame`；每版的 `inventory.json`、`sources.json` 来自 T01。`scene.json`、`edges.json`、`lessons.json`、`knowledge.json` 是 T02 的场景、首课连线、步骤和教学卡。页面与图共用台账 ID，无板名分支。
- T03A 的角色、六站步骤、小件样本、练习和别名放在 `beginner.json`，由可选 `RevisionFiles.beginner` 读取并校验；术语、通用 R1/1 kΩ/0603 示例和纯导览状态在 `src/beginner.ts`，不与实板参数混存。R146 仍只有类别证据；C160 的 22uF 6.3V 只引用既有 V1.11 证据。导览是独立于课程 `AppState` 的瞬态会话，不写 URL，退出恢复原板面与选择。
- `boardFrame.width = 65.014476 mm` 是 T01 位号图的同一基准 W：背视只对显示层做一次 `x′ = W − x`。公称 65×30 mm 与 DXF 外框 65.001648×30.005528 mm 的差记录在数据与测试中。
- 坐标、器件存在性和型号以台账为准；外形、颜色、圆角、器件大小和卡槽绘形是自绘教学示意，不是结构尺寸或实测回执。U10 的具体颗粒型号、J6 的插卡方向仍为 unknown。
- 外接 microSD 卡没有板载坐标，只在“全部模块”里作为目录说明出现；不会画进板图。`emmc-optional`（U24）随“板载 eMMC”配置出现/消失，取消时选中状态回到 U10。外接卡不计作板载芯片。
- 首课本体固定前提是卡已初始化且所需内容尚未缓存；它是简化的按需分段读取，不含连续时间轴、断电练习或测验。T03A 另有独立的四角色配对练习，不是 T04 的连续时序仿真。连线只存在数据与文案里，路径均为逻辑示意，没有声称实际布线或耗时。T02 的二维页仍是回退路径；三维与回装动画属于 T03。
- 独立的两节点测试板在 `tests/fixtures/two-node/`，只供校验器和渲染器证明无板名依赖，不在 `boards/index.json` 或构建产物目录中。
- 其他器件未编写三核心之外的完整教学卡：选中时展示 T01 台账已知字段和说明，完整见各自 `sourceIds` 的依据弹层。来源链接指向外部官方或规范页面，离线时无法打开。

## 参考

- [执行约定](AGENTS.md) · [T02 任务书与设计稿](docs/T02.md) · [T02 实现验证记录](docs/T02-verification.md)
- [项目进度](docs/PROGRESS.md) · [T03 前期技术调研](docs/T03-RESEARCH.md) · [T03 详细设计提案](docs/T03-DESIGN.md) · [T03 实现验证记录](docs/T03-verification.md) · [T03A 实现验证记录](docs/T03A-verification.md) · [零基础学习路线](docs/BEGINNER.md) · [开源项目实现调研](docs/OPEN-SOURCE-RESEARCH.md) · [第一次看板：从大件到小件](docs/BOARD-READING.md) · [GitHub Pages 部署说明](docs/DEPLOYMENT.md)
- [交互设计](docs/EXPERIENCE.md) · [多板架构](docs/ARCHITECTURE.md) · [交付计划](docs/ROADMAP.md)

首个教学参考版暂选 ZERO 3W V1.11。用户实板版本尚未确认。MicroDuck 作为后续应用案例，单独加载。
