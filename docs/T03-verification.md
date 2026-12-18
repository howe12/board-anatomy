# T03 实现与验证记录

日期：2026-12-18。PR #4 已合入 `main`，并随 [GitHub Pages 部署](DEPLOYMENT.md) 发布到 <https://howe12.github.io/board-anatomy/>。本页记录三维学习页的实际实现、截图、命令结果和没有测得的内容。

## 1. 已实现范围

- **三维舞台**：Vite + TypeScript + Three.js 0.187.0（MIT，已锁版本和 lockfile）。`src/three3d.ts` 从 `scene.json`、`inventory.json`、`boardFrame`、`scene.artwork` 生成整板；不按板名分支。2D 仍是原来的数据生成 SVG。
- **整板**：圆角挤出 PCB、4 个通孔、40 针通孔环/暗孔、丝印、U1/U10/U19/U9/HDMI/USB 3/USB 2 与 U24/J6/J7 的简化三维几何。高度与板厚标记为 `teaching`，不是实测或壳体尺寸。10 个节点有可选 `model3d` 数据；只有 U1/U10/J6 有 `liftMm`，可被拆解；其余只做选中/标注。
- **材质/灯光/标注**：共享 `materialKey` 的 PCB、侧边、芯片环氧、连接器金属、金焊盘、暗腔；透明 WebGL 画布 + 中性环境反射 + 柔和阴影，保持 T02 深青/浅青白/珊瑚 token；HTML/SVG overlay 标签用投影锚点，选中对象有珊瑚外轮廓、原位置轮廓、跟随引线和唯一主标签；背面切换后前一面标签不残留。
- **交互**：默认（有 WebGL2）打开 3D，仍保持 T02 的 U10 选中、首问与第 4 步，但不预抬升。点击画布中的 U10（或目录选择）才会抬起（唯一 `liftedId`）；回装保留选中与讲解；拖动超过 6px 不算点击；OrbitControls 旋转/滚轮/双指缩放；键盘在聚焦画布后可用方向键、加减号、Home；有“复位视角”“回装”按钮；翻面绕居中坐标 Y 轴，Z 方向不做 2D 镜像。`return-lift` 会缓动回进入本次拆解前的相机快照；按钮“复位视角”恢复默认视角。
- **2D/3D 切换**：舞台顶部 `三维视图 | 二维图解` 真实分段按钮；切换保持 `selection/side/variant/lesson/t`（`t` 仍按 T02 是步骤索引）；`view` 写入 hash 并可在刷新后恢复；3D→2D 清空瞬时 `liftedId`，回到 3D 不自动抬起；画布放在持久 stage host，不被 `appRoot.innerHTML` 重建替换。
- **无 WebGL2 回退**：启动前探测 WebGL2；无能力则 `view` 解析为 2D，禁用“三维视图”并显示说明；仍用同一数据/五步课程。WebGL2 不可用时不请求动态 Three.js chunk。3D 懒加载 chunk 失败时也回退 2D。
- **数据与测试**：`scene.view3d`、`SceneNode.model3d`、`RevisionEntry.defaultView` 均为可选，`validateScene`/`validateIndex`/`validateState` 校验；两节点 fixture 已加 `model3d` 与 `view3d`，不进入公开目录。新增 `tests/t03.test.ts`。
- **真实风格与小件层（本轮追加）**：V1.11 top/bottom SMB 位号图解析出 **382** 个小件锚点（正面 135、背面 247；118 个电阻、213 个电容，其余为电感、二极管、晶体管、晶振、额外小芯片/连接器/LED/磁珠/印刷天线），与建模的大件和默认不贴的 R45/R46 去重。三维用 InstancedMesh 画小件本体/金属端头，带绿油渐变、焊盘、细纹、过孔与走线装饰；可悬停或点按小件显示 `R146 · 电阻` 这样的位号/类别 tooltip。新增可折叠初学导读（大件、丝印字母、382 个小件的来源与示意边界）；小件与数据边界见 [第一次看板：从大件到小件](BOARD-READING.md)。

## 2. 实际截图

全部是交付构建 `http://127.0.0.1:4173/board-anatomy/` 在无头 Edge 159 的实拍（1× DPR）。3D 图开启真实 WebGL2；不是设计稿裁切或背景贴图。

| 文件 | 视口 / 状态 |
|---|---|
| [t03-desktop-1280x720-u10-lifted.png](screenshots/t03-desktop-1280x720-u10-lifted.png) | 1280×720，3D 正面，U10 选中并抬升，珊瑚引线/标签 |
| [t03-desktop-1280x720-back-j6-lifted.png](screenshots/t03-desktop-1280x720-back-j6-lifted.png) | 1280×720，翻到背面，J6 选中并抬升，U24/J7 同屏可辨 |
| [t03-desktop-1600x960-u10-lifted.png](screenshots/t03-desktop-1600x960-u10-lifted.png) | 1600×960，正面 U10 抬升（大屏补充） |
| [t03-mobile-390x844-u10-lifted-detail.png](screenshots/t03-mobile-390x844-u10-lifted-detail.png) | 390×844，触摸上下文；选中 U10 后鼠标点击投影探针触发抬升并打开详情抽屉；选中点在抽屉上方 |

原来六张 T02 实拍仍在 `docs/screenshots/t02-*.png` 并已重拍（视角开关出现在舞台工具栏；`view=2d` 下保持原二维行为）：桌面 U10、桌面背 J6、1600 对照、手机详情、手机第 1、3 步。

## 3. 本地命令结果

以下为本次改动后实际执行结果（Windows，Node v24.16.0，npm 11.13.0，Edge 159.0.4402.55 无头）：

| 命令 | 结果 |
|---|---|
| `npm ci` | exit 0；added 52 packages / audited 53 packages，0 个已知漏洞（新增 `three@0.187.0`、`@types/three@0.187.0`） |
| `npm run check` | exit 0；`tsc --noEmit` 通过；数据校验 0 errors |
| `npm test` | exit 0；5 个文件、38 个测试通过（T01/T02/T02-R1/T03 合计） |
| `npm run build` | exit 0；Vite 8.4.4。入口 JS 58.51 kB（gzip 18.58 kB）、CSS 38.10 kB（gzip 9.34 kB）、3D 懒加载 chunk 628.18 kB（gzip 158.18 kB） |
| `node boards/radxa-zero-3w/v1.11/validate.mjs` | exit 0；T01 正向 PASS（`model3d` 可选字段不改变 T01 台账） |
| `node boards/radxa-zero-3w/v1.11/negative-cases.mjs` | exit 0；7/7 负例拒绝、baseline 通过 |
| `node scripts/smoke-e2e.mjs`（预览运行中） | exit 0；**85/85** 检查通过 |
| `node scripts/capture-screenshots.mjs`（预览运行中） | exit 0；10 张截图全部重拍 |

浏览器检查包括 T02 的全部 62 项回归（显式 `view=2d` 运行）与 T03 新增 23 项：

- 裸 URL 默认进入 3D；view toggle 的 `aria-pressed` 与 `.app-shell[data-view]` 一致；3D 只有 1 个 canvas 和 1 个 stage slot，不渲染 2D SVG。
- 真实 WebGL 渲染诊断（首帧）`triangles=43096`、`drawCalls=39`，`nodeCount=10`、`smallPartCount=382`。基础版曾测得 29,478 / 20；加入 382 个位号图小件后**超过基础版 30k/30 目标，仍在设计的硬上限 80k/60 内**（这是无头软件渲染的计数，不是帧率成绩）。小件层是本轮用户要求的保真度增强，验收目标改为 ≤50,000 / ≤45。
- 初学导读 `<details>` 可展开/收起，展开时内容为绝对浮层，不压缩 3D 板高；e2e 扫描投影小件后用真实鼠标悬停，确认 tooltip、位号/类别、选中与 lift 均不被小件点击改变。
- 初屏 U10 被选中但 `liftedId` 为空；点击 U10 投影探针的 pointerup 命中后 `liftedId=lpddr4`、模式转自由、回装按钮启用；`返回` 后保留选中/讲解。抬升时轨道拖转改变相机，回装后相机回到选择前的快照。
- 目录 J6：状态 `side=bottom`、`liftedId=microsd-slot`、仅 J6 显示选中标签（前侧 U10 标签消失）；拖转画布不改选择；切回正面后背面标签移除。
- 2D↔3D：切换保留选中/背/课程；`view` 开关状态正确；切回 3D 复用同一画布、不自动抬升；刷新可恢复 3D view/selection/side 且不恢复瞬时 lift。
- WebGL2 不可用（`HTMLCanvasElement.getContext('webgl2')` 返回 null）：仍渲染原 2D SVG、网页状态为 2D、3D 按钮禁用并显示说明，`three3d` chunk 未被请求；U10 讲解与选中保持。

`npm test` 新增的 T03 覆盖：

- `view` 默认/URL 往返、`liftedId` 在 2D 被清空、非法 view/2D liftedId 被拒绝；
- 三核心 `model3d` 的 `teaching` 状态、lift 目标映射（`sdmmc0-host` → `rk3566`，外接卡/无 lift 节点为 null）、非法高度/材质/厚度被拒绝；
- 两节点 fixture 的 3D 数据与 `renderApp` 3D slot / 2D fallback；`webglAvailable=false` 时回退得到同一数据驱动的 2D 图。

## 4. 实际 T03 交互序列（无头 Edge）

1. 打开 `/board-anatomy/`（无 hash）→ 有效视图 3D，正面斜俯视，U10 已选中但未抬升，讲解/第 4 步/目录都在。
2. 点击 U10 投影中心 → 选中且唯一 `liftedId=lpddr4`，0.26s 抬升，珊瑚轮廓 + 原位置轮廓 + 引线 + 标签；回装后选中/讲解保留，相机回进入拆解前视角（本次用页面轨道拖转验证）。
3. 目录选 J6 → 0.42s 绕竖轴翻到背面，J6 抬升并成为唯一主标签；U24/J7 仍在；切回正面后 J6 标签不再显示。
4. 2D 图解 → 同一 selection/side/课程仍显示，SVG 由同一 T02 数据生成；切回 3D → 不自动抬升、画布仍可用；刷新继续恢复。
5. WebGL2 不可用 → 自动以 `view=2d` 呈现，3D 按钮禁用，提示“当前浏览器不支持 WebGL2，已显示二维图解”，`three3d` 未加载。

## 5. 与详细设计的实际差异 / 限制

- 实现仍使用 T02 的 `AppState.t` 作为步骤索引（没有在 T03 做高风险重命名）。新增 `view`（持久）和 `liftedId`（瞬态，不入 hash）；相机快照/过渡存在 3D adapter 的瞬态字段里，而非 AppState 字段。T04 再按任务书统一连续时间语义。
- 只有三核心能抬升/回装；其他可见器件可被选中并显示标注，但不能抬升（符合 T03 范围，不做 T05 全部拆解）。没有真实弹层/卡扣/插拔方向动画。
- 小件不是逐个从 CAD 单件复刻：382 个 x/y 是 SMB 文字框中心（不是封装中心），大小、厚度和 0/90° 朝向是教学近似（朝向参考文字框方向）；错误/未识别位号不进显示层。走线、过孔、阻焊纹理是程序装饰，不是布线证据。
- 自建几何只用 2D 教学外形 + T01 锚点为 xy 依据；没有提交/使用官方 STEP/X_T/GLB 文件，也没有读取官方 CAD 的点云/壳体数据来验证高度。材质近似、镜像/背面用真实 3D 旋转，不做 2D `x′=W−x` 的二次镜像；这是教学简化，不是制造级 CAD。
- 2D 初始路径的入口 JS+CSS gzip 合计约 27.9 kB；3D 懒 chunk gzip 158.18 kB（远低于 500 kB 目标）。`renderer.info` 三角形/绘制调用已记录，但 3D chunk 原始大小使 Vite 的默认 500 kB 提示出现；把 `chunkSizeWarningLimit` 调到 750，依据是实测 gzip 和 lazy 加载。
- `three` 0.187.0 在本次构建中上的是运行时依赖；`@types/three` 0.187.0 为 dev 依赖。未使用 React/R3F，也未引入 GLTFLoader/Draco 到 runtime，因为当前全部是程序化几何。

## 6. 未经测试 / 未完成

- **没有实测真机帧率、发热/功耗、移动 GPU、高 DPR 或低端设备**。上面的 triangles/draw calls 和无头 Edge 截图不是这些指标。设计文档中的 55fps/30fps 是预算，不是本次结果。
- 没有在 iOS Safari、Android 真机浏览器、Firefox、屏幕阅读器、200% 文本缩放、键盘 3D 相机快捷键（方向键/加减号/Home）上做自动化或人工签收；小件悬停/点按 tooltip 已纳入 e2e，触摸点按的真机可用性尚未人手签收。
- 没有把两节点测试 fixture 实际当作可切换板加载到 Three.js 舞台（没有公开的切换入口）；它的数据通过校验且 `renderApp` 的 3D slot/2D fallback 通过，但多板 3D 运行时切换/释放仍属未来任务/架构验收。无 GLTF/STEP 资产路径也没有实测。
- 官方 CAD 许可尚未确认，原始下载包仍在仓库外；本次没有验证官方 STEP/X_T 的体素、壳体、组件高度或可再分发许可。`model3d` 的 `heightStatus/liftStatus` 为 teaching 的数值不能用于实物工程。
- T04 的连续可逆时间轴、断电练习、测验未实现；T05 全部功能组拆解、25 秒导览未做；T06 的完整性能/可访问性验收仍未做（本次只做了 GitHub Pages 的基础静态部署，说明见 [部署说明](DEPLOYMENT.md)）；不操作真机。
- 未逐一请求外部来源链接（沿用 T02/T01 的链接策略）；无跨浏览器截图。

## 7. 真实风格与小件层的实现边界

- 382 个小件是**显示层**，不是新增 382 个可讲解器件，也不是 T05 的全部拆解；目录仍只有 T01/T02 的 24 条 inventory。它们不改变 `selection`、`lesson`、`liftedId` 或教学卡内容。
- 小件来源：V1.11 top/bottom SMB 文字层的位号标签；正背面坐标换算与 T01 相同（bottom SMB 先 `x′=65.014476−x` 回正面系）。按前缀归类：R/C/L/D/Q/FB/LED/Y/U/J/ANT，其中额外 U（U3/U6/U11 等）与 J8/J4 只是**小型块状外观**，没有把未知具体封装画成声称的事实。
- 板面绿油与细小焊盘来自同一个程序化纹理：位置跟随小件数据，走线/过孔是确定性随机装饰，**没有**读取官方铜层或把官方 STEP/DXF 带入运行包。底部 `5V IN / Maskrom / USB3.0 / USB_OTG / HDMI / TF / CSI` 来自 bottom DXF 的 TEXT 图层，作为三维丝印显示。
- 读图说明中的“大件—小件—位号—依据”是面向零基础的阅读顺序；官方照片只作颜色/质感对照，未将照片嵌入站点。未测真实设备材质反光、不同 DPI、移动 GPU 性能；也不能据此模型声称制造尺寸、实物高度或布线。
