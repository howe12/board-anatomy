# T03 前期技术调研：Three.js 开发板

**状态**：调研完成；调研结论与 [T03 详细设计](T03-DESIGN.md) 已用于本次 T03 实现（分支 `dsh/t03-pre-research`，待评审）。实现仍没有提交任何官方 CAD 文件；调研日期：2026-12-18，实现与验证见 [T03 验证记录](T03-verification.md)。

**结论先行**：T03 第一版建议用 **原生 Three.js + TypeScript + Vite**，按现有 `inventory.id` 用**自建低面数程序化几何**建整板与 U1/U10/J6 三处可拆几何；官方 STEP、DXF、产品简介只作为核对参照，除非维护者确认许可与位号映射。二维仍是由同一数据生成的 SVG 和课程回退；三维复用同一个 `AppState` 的 `selection`、`side`、`variant`、`mode`，不另做一套 board-name 分支。当前最需要先定的是：CAD 许可边界、竖向尺寸/厚度来源、T02 的 `t` 语义与画布持久化方式。

## 1. 读过的约束与现状

- [架构](ARCHITECTURE.md)：首版 Vite、TypeScript、Three.js、HTML + SVG。`inventory.id` 是目录/模型/卡片/测试的稳定键；场景绑定 id、几何、锚点、尺寸、旋转、拆解向量、组、精度与出处；用毫米，正视图原点见 T01，转换到居中右手坐标只做一次，背面沿负法线抬起。
- [交互](EXPERIENCE.md)：三维整板斜俯视；三个入口“带我看一遍 / 自由拆解 / 跟踪数据”；选中后翻到相应板面、沿面法线抬起、原位置保留轮廓与跟随引线；总拆解按组错开；拖转不能误触；无 WebGL 时回退同一数据生成的二维图和课程。焊接器件抬起只是教学示意，不配虚构卡扣。
- [交付计划](ROADMAP.md)：T03 只做整板及三处可拆几何、正背对照、转动/翻面/选中/回装/复位、桌面与手机截图、标注不漂移；T04 才做完整读取首课与可逆时间轴。本报告不扩大实现范围。
- [T02 验证](T02-verification.md) 与当前代码：`src/render.ts` 每次状态变更重建 `appRoot.innerHTML`；`src/state.ts` 的 `AppState.t` 在 T02 是离散步骤索引（0–4）；`src/boardSvg.ts` 只消费二维 `scene.json`；`boards/index.json` 的 `boardFrame` 只有二维宽高、原点、轴向、精度与出处的约定。

## 2. 官方资料与可公开使用模型调查

以下页面与文件均在 2026-12-18 访问、下载到临时目录用于核验；除本报告文字外，没有提交下载包或任何官方 CAD 原件。仓库的 T01 台账已列出 31 个证据来源，本报告不重复全部原理图页码。

### 2.1 官方发布内容

[ZERO 3 资源下载页（中文）](https://docs.radxa.com/zero/zero3/download) 与 [英文页](https://docs.radxa.com/en/zero/zero3/download) 在“ZERO 3W V1.11 量产版本”下列出：

| 官方资料 | 链接 | 能提供什么 | 边界 |
|---|---|---|---|
| V1.11 2D DXF | [zip](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_2d_dxf.zip) | top/bottom DXF；板框、安装孔、接口/丝印位置 | 无浏览器直接可用的 3D；DXF 无 `$INSUNITS`，单位由 65×30 外形反推（T01 已记录） |
| V1.11 3D STEP | [zip](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_3d_stp.zip) | 整板/零件曲面实体，外形核对 | 无逐位号零件映射；包内没有许可声明；29.7 MB 未压缩文本，不能直接进首屏 |
| V1.11 原理图 | [pdf](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_v1110_schematic.pdf) | 位号、网络、连接关系、部分料号 | 无封装 3D 几何 |
| V1.11 位号图（SMB） | [zip](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_v1110_smb.zip) | top/bottom 位号与装配文字锚点 | 无 z 高度/真正壳体尺寸；与 2D DXF 一起用于核对 |
| 产品简介 Product Brief | [pdf](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_product_brief.pdf) | 机械与接口概览；2026-09-20 Revision 1.12 | 只有外形/尺寸等静态信息，不含零件 3D |
| V1.12 原理图（AIC8800 版本） | [pdf](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_v1.12_schematic.pdf) | 确认版本差异；V1.11 U19 仍按 AP6212 | 不当作 V1.11 器件模型 |

补充观察：

- [英文 ZERO 3 产品页](https://docs.radxa.com/en/zero/zero3) 的 Features 写外形的公称尺寸是 **65 mm × 30 mm**；[Revision History](https://docs.radxa.com/en/zero/zero3/hardware-design/revision) 记录 V1.11、V1.111、V1.12 的改动，并明确“Component supplier and part-number details are intentionally omitted”。因此不能从文档 BOM 自动得到所有 CSP/QFN/连接器的精确厂商封装。
- [产品简介 PDF](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_product_brief.pdf) 核验：共 9 页，封面 `Revision 1.12` / `2026-09-20`，文件 SHA-256 `f01495a08f9616b3d2d655337ca45c8b7b1328ff75393fe59f2192bfc25c456a`。PDF 第 6 页（印刷页码 5）的“4 Mechanical Specification”确实给出 30.0 / 65.0、4×Ø2.8 等标注（与 [T01 来源](../boards/radxa-zero-3w/v1.11/sources.json) `brief-1.12` 一致）。注意该页把板子竖着画成 30 宽 × 65 高，与 T01 `boardFrame` 的横版 65 宽 × 30 高方向不同，**不能直接把页面像素坐标叠加到 `positionMm`**。
- [官方硬件目录索引](https://dl.radxa.com/zero3/docs/hw/3w/) 在访问时另有文档下载页未列出的 `0_zero_3w_pcba_20250213.x_t.zip`（详见下表）；官方资料不是只有下载页那六项，但额外文件的用途/许可需另行核实。

### 2.2 我实际核验的文件（临时目录，不进仓库）

| 文件 | 实际大小/SHA-256 | 实际内容与发现 |
|---|---|---|
| `radxa_zero_3w_3d_stp.zip` → `radxa_zero_3w_3d.stp` | zip 4,803,731 bytes；zip SHA-256 `0dfc39db5f52665ef92bcab34781132aba399a4061dc2c869f757a00f446d2cf`；STP 29,709,402 bytes，成员 SHA-256 `1eac96aa8804f7270e08610ebd99bf0eccfd26d39d859fae76d119406694ded3` | STEP AP214 类文本；头部 `FILE_NAME('ZREO_3W','2024-04-25T14:23:02',...)`（产品名原文就是 `ZREO_3W`）；1 个 `PRODUCT`、21 个 `MANIFOLD_SOLID_BREP`；`NEXT_ASSEMBLY_USAGE_OCCURRENCE` 为 0；没有 `LICENSE`/`License` 字段 |
| `0_zero_3w_pcba_20250213.x_t.zip` → `0_zero_3w_pcba_20250213.x_t` | zip 22,865,282 bytes；zip SHA-256 `00a83e19afb6737029719d7cd66e838e2b1f34580fdff67b1d000151a5550fec`；X_T 106,791,584 bytes，成员 SHA-256 `8533b2db408bf5bc40acd1b6cfc132eb7e4f908bfd0bb615d640dd604b06fb27` | 官方目录索引里出现、下载文档页未列出的 Parasolid 文本；头部 `KEY=0_ZERO_3W_PCBA`、`DATE=02-13-2025`、Pro/Engineer 导出；检索到部分部件名（如 `XNT06-HDMID19-00481` 与 HDMI），但未发现可稳定对应 `RK3566`/`U1`/`U10`/`J6` 的位号或可直接消费的命名装配结构。体积更大、格式在浏览器不能直接加载，**不建议作为首版输入** |
| `radxa_zero_3w_2d_dxf.zip` | zip 2,485,217 bytes；zip SHA-256 `e26f664cf8000f1297f2ad9fe992c62c2ab06ac238c5290dcc90d356c48483db`；top DXF 752,492 bytes，bottom DXF 40,201,470 bytes；另有 macOS 资源叉文件 | 用于外形、孔位、丝印核对；bottom DXF 未压缩约 40 MB，不应作为首屏数据；T01 已核实 BOARD_GEOMETRY_OUTLINE 8 顶点、65.001648×30.005528 mm、4 个 Ø2.82 安装孔 |
| `radxa_zero_3w_product_brief.pdf` | 1,175,105 bytes；SHA-256 `f01495a08f9616b3d2d655337ca45c8b7b1328ff75393fe59f2192bfc25c456a` | Revision 1.12 / 2026-09-20；9 页；机械图为竖版示意，尺寸 30×65、4×Ø2.8 |

T01 还对官方 STEP 做过几何边界检查：整体坐标包围盒约 96.342 × 69.925 × 19.528 mm（**包含连接器伸出**，不能当 PCB 外形）。这说明在没有命名装配映射的情况下，不能只用“整个 STEP 包围盒”决定板框或拆解基准。

### 2.3 许可与再分发边界

- Radxa 文档站自己的 [Documentation License Notice](https://docs.radxa.com/en/license) 说明**文档文字**默认 CC BY 4.0，并明确商标、链接资源等不等同于覆盖；它不能自动等同于 `dl.radxa.com` 的 CAD zip 许可。
- 我下载的 STEP、X_T、DXF、PDF 包内没有找到随附的 LICENSE/许可授予文字；官方下载页也未在链接旁给出 CAD 资产许可。**“公开可下载”不等于“可以再分发/改造模型文件”**。
- [KiCad 官方库](https://www.kicad.org/libraries/license/) 的 3D 模型等库数据采用 CC BY-SA 4.0（带“使用库数据完成的电子设计不构成 Adapted Material”例外），如从中摘取封装模型再分发，需要核对精确封装、署名、相同方式共享与随附许可。它可用于通用连接器/晶振等形状的候选对照，**不能自动证明某个具体料号/引脚方向/尺寸与 V1.11 一致**。
- [GrabCAD 上的 Radxa Zero 3W 社区条目](https://grabcad.com/library/radxa-zero-3w-2) 在检索索引中有条目，但直接访问返回 403；作者、修改来源、许可均未核实。本次不下载、不采用、不把它列为可再分发资源。
- 因此，**公开构建的默认资源是项目作者自建的教学简化几何**，官方文件只在本地作为尺寸、孔位、轮廓对照，原始下载包不提交、不放入发布产物。如果维护者希望直接使用/再分发官方 CAD，需先取得明确许可（或确认站点条款），作为任务书的待决项。

### 2.4 “元器件封装”调研结果

- 原理图与 T01 台账能给出部分封装/料号线索：U1 = RK3566；U10 = LPDDR4 系列、具体颗粒型号 unknown；J6 = TFP09-2-12B；U24 = KLM8G1GEAC-B031；J2/J9 = USB_TYPEC_115H0；J10 = HDMI_MICRO；J7 = FPC-22P-0D5MM；CON1 = 2X20-F-2MM；U19 = AP6212；U9 = RK817-5。CAD 文件没有证明这些每个料号的精确封装三维体。
- 官方下载页和目录没有单独发布按位号命名的元器件 3D 模型、封装库或 CAD 位号↔实体表；ZERO 3 的 Revision History 还明确省略供应商与料号。T03 的三处核心几何应先用自建简化体，模型尺寸字段允许 `unknown`，不要为缺少证据的引脚/卡口方向补细节。
- 若后续要在视觉上更接近官方模型，可采用“自建稳定 ID 的简化几何 + 本地对照官方 STEP”的混合路线；从官方 STEP 自动切出 U1/U10/J6 需要 CAD 里的人工分段和验证，不能仅靠当前文件完成。

## 3. 二维与三维共享数据

### 3.1 不新增第二套身份

建议 T03 的形式（**是拟议，不在此 PR 写入数据/代码**）：

- `inventory.id` 继续是唯一键：目录按钮、2D `<g data-node-id>`、3D `<group>`/mesh 的 `userData.inventoryId`、课程 `focusId`、边 `from/to`、测试断言全部引用同一个字符串。
- 现有 `scene.nodes` 保留二维 `geometry`/`callout`；在同一个节点增加可选的 `model3d`（或在同一 `scene.json` 的 `models` 中按 `id` 索引）：

```json
{
  "id": "lpddr4",
  "geometry": { "kind": "chip", "x": 37.939, "y": 6.884, "width": 10.0, "height": 15.001 },
  "model3d": {
    "nodeName": "lpddr4",
    "footprintSource": "scene.geometry",
    "heightMm": null,
    "heightStatus": "unknown",
    "liftMm": "<T03 任务书决定的教学偏移>",
    "liftStatus": "teaching",
    "group": "memory",
    "sourceIds": ["top-smb-v111", "stp-v111-3d"]
  }
}
```

- `model3d.heightMm` 在没有可核对高度前必须保持 `null`/unknown；二维矩形可以给 x/y 教学尺寸，不能自动当作真实器件高度。需要新增 `boardFrame` 三维扩展（z 基准/板厚/单位/精度/来源）时，沿用“数据字段 + 校验 + 出处”方式，不把尺寸写死在组件里。
- `edges` 不复制一套三维边；`edgeIds`、方向、kind、protocol、逻辑示意标志仍来自 `edges.json`。渲染时只从节点/边 id 取几何；没有三维坐标的外接卡/功能节点继续只显示目录说明或共享父节点。
- `lessons`、`variantConfig`、`coreIdentity`、`knowledge` 不按三维/二维分裂；功能节点如 `sdmmc0-host` 的 `parentId: rk3566` 在三维里仍映射到 U1，不另造假芯片。

### 3.2 坐标约定：二维只在显示层做一次翻转，三维只做一次坐标变换

设 `p₂ = (x_mm, y_mm)` 是 T01 顶部坐标；`W = boardFrame.width`、`H = boardFrame.height`（当前 V1.11：W=65.014476，H=30.005514 mm）。拟议三维右手坐标系：

```text
X = x_mm − W/2
Y = H/2 − y_mm
Z = z_mm                    (正值在正面法线方向；z 基准/板厚需数据化)
```

- 二维背面显示采用 `x′ = W − x`（T02 已实现并回归）；**三维不要对这个坐标再做 x 镜像**。背面器件在 T01 `positionMm` 中已换算到正面系，它在三维中通过绕竖轴的真正旋转显示，不能用“镜面 x”代替 3D 翻面。
- 背面沿负法线抬起：`side === "bottom"` 时沿 `−Z`、正面 `side === "top"` 沿 `+Z`。这保证“翻板”和“抬起”分别只作用于根部旋转与局部平移。
- 外部微 SD 卡没有板载坐标，仍遵守 T02 的规则：不把它硬放到 `positionMm`，不因 J6 未确认的插卡方向做确定动画。
- 正面/背面规则、J6/U24 的非对称测试应同时覆盖 2D `x′=W−x` 和 3D `rotateY(π)` 的等价投影关系，避免双重镜像。

### 3.3 状态与渲染器

- 继续共用 T02 的 `AppState`：`selection`、`side`、`variant`、`mode`、`lesson` 仍是唯一来源；3D 的点击/目录选中/步骤切换都应调用同一个 state setter，2D 与 3D 只读取这一份状态。
- 在进入 T03 前需要把 `AppState.t` 的**当前 T02 含义（离散步骤索引）**和 T04 将使用的连续时间分开（例如改成 `stepIndex` 与将来的 `timeMs`，或新增独立动画标量）。否则 T03 轻率的 `t` 会与可逆时间轴冲突。这是任务书应先定的数据兼容点；本报告不改代码。
- **当前 `main.ts` 的 `appRoot.innerHTML = renderApp(...)` 会在每次选择/切换时重建 DOM**。WebGL canvas/context 不能直接放进这段会被替换的 HTML，否则每次点击都会丢 context；T03 需要一个在 `#app` 重渲染之外保持的 stage/canvas host（或把阶段渲染改为保留节点），3D 模块收到 state 增量后只更新场景，不重新创建 renderer。3D 的 raycast 结果再调用现有 setter，避免循环重渲染。

## 4. Three.js 实现方案

### 4.1 版本与技术选型

- 调研日 `npm view three version`：**0.187.0**，MIT，包目录约 21 MB（这是开发包体积，不等于首屏下载量）。调研时仓库没有加入该依赖；T03 实现已按项目做法锁定精确版本 `0.187.0` 并提交 lockfile，3D 代码只在需要时动态加载。
- 选 **原生 Three.js**（`three` + `three/addons/controls/OrbitControls.js` 等）而不是 React Three Fiber：仓库是 vanilla TS + Vite，没有 React；为了 T03 的一整块三维舞台引入 React 双运行时没有必要。R3F 只作为备选，不先改 UI 栈。
- 首屏仍走当前二维（体积小、无 WebGL 也能完成学习）。3D 入口/选中后**动态 `import('three')`**；只有 WebGL2 可用时才加载 3D 模块。WebGLRenderer 文档说明 WebGL2 是当前渲染器；r163 起不支持 WebGL1。检测 `canvas.getContext('webgl2')`，失败就留在 2D 并显示相同的选择/课程，不出现空黑画布。

参考 API：

- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html)：`setAnimationLoop`、`setPixelRatio`、`info.memory/render`、`dispose`。
- [OrbitControls](https://threejs.org/docs/pages/OrbitControls.html)：左键/单指旋转、滚轮/双指缩放、右键平移，`enableDamping` 需要循环里 `update()`，`min/maxDistance`、`saveState/reset`。
- [Raycaster](https://threejs.org/docs/pages/Raycaster.html)：`setFromCamera`、`intersectObjects`。
- [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) / [DRACOLoader](https://threejs.org/docs/pages/DRACOLoader.html)：如选 GLB/Draco 资产，url 加载或 `loadAsync`、`setDRACOLoader`、选择合适 decoder path/worker。本报告的默认路线不需要先引入 GLTF。

### 4.2 最小整板与三处可拆几何（至少 T03 所需）

1. **板体**：由 `boardFrame`/DXF 的 65×30 及圆角/孔位近似生成一个薄板；安装孔可做视觉孔洞（`ExtrudeGeometry` 的 `Shape.holes` 或深色圆柱），不提供布线和真实层叠。材质用低复杂度 PBR/Lambert，保持浅水绿-深青-珊瑚的 UI 配色；标签用 HTML/SVG 叠层而不是贴图烘焙在模型上。
2. **U1、U10、J6 三个可拆件**：以 T01 的 `side`/`positionMm` 与 `scene.geometry` x/y 尺寸为起点，生成带倒角的简化矩形体/槽形轮廓；3D 厚度、离板高度先为 `unknown`，由任务书决定是用“明确的 teaching 值”还是从已核的机械模型提取。**不得把教学抬升值当作测量值。** U1 里面只做选中轮廓，不把 CPU/GPU 等逻辑功能强行塞进芯片几何。
3. **其余可见器件**：T03 先用轻量占位/简单块体或保留平面板面，不提前完成 T05 的全部功能组。未建模项必须可辨认为省略，而不是假装配。
4. **卡槽与外接卡**：J6 可以抬起；卡身如要出现，必须继续标为外接介质，不占 `positionMm`，没有已核插卡方向前不做确定滑入/滑出方向动画（EXPERIENCE 要求焊接件不配虚构卡扣）。

### 4.3 转动、翻转、缩放、拾取

- `OrbitControls` 负责相机 orbit / dolly / pan，并设置合理的 `minDistance`、`maxDistance` 和 `target` 为中心；不要用逐帧累加的 `mesh.rotation +=` 存业务状态。翻面是**根节点**绕竖轴的四元数/角度（`side=top/bottom`），相机拖动是 `cameraOverride`，两件事独立。
- 滚轮和拖动不能在 pointerup 时误触选中：记录 pointerdown 的屏幕位置/按钮；移动超过阈值或长按拖动就不当作 click，`OrbitControls` 的 `start` 可用于暂停导览/抬起动画；真正的 click 才 `Raycaster.setFromCamera`，从交点 `object.userData.inventoryId` 取 id。只对已安装、当前 variant 可见的网格 raycast；helper/gizmo 放独立 layer 并排除。`selection` 仍只有一份。
- 选中后：按照 EXPERIENCE 的“沿该面法线抬起、原位置保留细轮廓与跟随引线”。根节点上抬向量由节点数据给出（顶部 +Z、背面 -Z），抬升量是教学偏移；2D 的 `renderBoardSvg` 仍可显示低干扰轮廓。选中功能节点（如 `sdmmc0-host`）或只有二维锚点的条目时，统一走现有 `selectedDisplayNodeId`/`parentId` 的映射到 U1，不创建假 mesh。
- 相机复位：`OrbitControls.reset()`/`saveState()` + 默认 target/distance；主动拖转后不抢回镜头。T04 时间轴接管时才清除 `cameraOverride`（当前架构约束）；T03 先保持自由相机与选择动画互不覆盖。

### 4.4 抬升、回装与纯函数采样

- 建议把位姿函数做成纯函数（T04 才能直接为可逆时间轴复用），输入是数据 + 归一化状态，输出每个可见节点的位置/四元数、相机、标签锚点。概念上：

```text
lift = ease(clamp(u, 0, 1))
worldPosition = basePosition + liftUnitNormal × liftMm × lift
worldQuaternion = slerp(baseQuat, targetQuat, ease(flip))
```

- T03 允许离散按钮切换/短过渡，但目标仍只用一颗进度标量 `u` 计算；每帧根据 `u` 重算，不能用上一帧矩阵叠加。正向/反向/中途改选可从当前采样状态重新开始；复位后矩阵应与初始值在浮点容差内一致。`prefers-reduced-motion` 直接跳静态关键帧；动画时长不是硬件耗时。
- 回装：同一条路径的反向（不是另一套位置数据），回到基部后清掉选中高亮；后续若切板/切 variant，释放隐藏节点并重校验课程。

### 4.5 标签、锚点与层

- 保留 DOM/SVG 标签与真实按钮，三维不是“只有 canvas”：目录、模块卡、查看依据、步骤与焦点仍由 HTML 驱动并可键盘操作。标签文字取 `catalogLabel`/节点名，不另写一份 board-specific label。
- 三维锚点从 `model3d` 中的锚点（或从 mesh 包围盒的已知安装基准推导，但必须记录来源）用 `Vector3.project(camera)` 转到屏幕，再写 SVG overlay；每帧在相机/抬升变化后同步，拖转后不能残留上一位置。背向视图隐藏背面非焦点标签、前面层用遮挡检查；若做 raycast 遮挡成本高，可先限定只显示选中/邻接的焦点引线并明确规则。
- 旋转/缩放的坐标变换由对象矩阵计算，标签不能在不同 Angular 状态下用硬编码像素偏移。2D 的 `callout.anchor` 仅是二维教学图坐标，不应直接当三维世界锚点。

### 4.6 若采用 GLB/STEP 路线

- STEP 不是 Three.js/浏览器原生格式。需离线 CAD 导出/细分 → 互操作 glTF 2.0；可用 GLTFLoader（及可选的 Draco）；`gltf.scene` 节点按 `extras.inventoryId` 或节点名映射到现有 id。没有映射的 mesh 不能直接生成稳定选中关系。转换、减面、法线/焊接、尺寸单位、三角形/绘制调用预算都要在任务书里定义并在构建前校验。
- 现有官方 STEP 是 21 个无名实体、没有装配引用，不满足“每个 id 一个可选中实体”的前提；二次切分需要 CAD 人工工作，不能承诺自动完成。本阶段建议不把它作为 T03 的运行时阻塞项。
- 加载方式参考 GLTFLoader `loadAsync` + `DRACOLoader.setDecoderPath`；`GLTFLoader` 文档特别提醒贴图不会自动 GC，卸载时要逐几何/材质/贴图 `dispose`，并调用 renderer.dispose；切换板型时取消未完成加载、停掉 `setAnimationLoop` 并释放 WebGL 监听。

### 4.7 性能、回退与可访问性

- 目标建议（待 T03/T06 任务书确认，不是实测结论）：2D 首屏不下载 3D 包；3D 首次进入才动态加载；静态板面尽量合并几何，40 针/同类小件用 `InstancedMesh`；DPR 封顶 2；不在不可见 tab 或弹层遮住舞台时持续全速渲染；所有动态 sized/DPR 用 ResizeObserver。`renderer.info.memory/triangles/calls` 可做本地诊断。
- 手机仍保留 HTML 按钮；3D 舞台的翻转/回正/缩放/复位有可聚焦的真实按钮（触区 ≥44px），不把键盘用户困在 canvas。`prefers-reduced-motion` 使用静态帧。WebGL2 不可用/context lost 时保留或切回 T02 二维 SVG + 课程，显示说明，不丢 `selection`/`lesson`。
- 画布重渲染（见 3.3）是 T03 的前置工程点：持久 `stage-host` 与 `canvas` 需要架构层面处理，避免每次点击 DOM 更新后 context 丢失或泄漏。

### 4.8 T03 回归测试建议（未来任务书范围）

- 单位测试：同一 id 在 inventory/scene/model 映射；`to3D` 与原二维坐标往返精度；背视 2D 镜像与 3D 绕 Y 的投影一致；variant 关闭隐藏 U24；功能节点映射 U1；选中/步骤/回退不产生多余选中。
- 纯函数：同一个 `u` 正播倒拖结果相同；重复复位 20 次矩阵无漂移；flip 不重复施加；sample at 0/1 等于定义基准。用两节点 fixture 验证渲染器没有板名分支。
- 浏览器：1280×720/390×844 正背截图、目录选中→翻面→返回、拖转不误触、抬升/回装/复位、标签跟随；WebGL2 关闭时回退 2D；切换板型 `renderer.dispose()` 后 geometries/textures 回到预期、无 RAF/事件残留；键盘与 44px 触区。性能计数器是诊断，不在工具环境里假报真机帧率；真机/其他浏览器继续列未测。

## 5. 建议的 T03 落地顺序（等待任务书，不在此执行）

1. 先定许可与几何数据契约：是否允许使用官方 CAD、z 基准/板厚/教学抬升量的出处、`t`/`stepIndex` 状态命名和持久 canvas host。
2. 在 `scene.json` 加可选三维字段与校验；扩展现有两节点测试板；做一次坐标/背视/变体/功能节点的纯函数回归。
3. 加动态 Three.js 舞台（2D 为首屏与回退）：整板 + U1/U10/J6 简化体，选中/高亮/翻面和 OrbitControls。
4. 加纯函数抬升/回装/复位；标签投影与可见性；键盘/移动触区/减动效。
5. 截图与验证记录；无 WebGL2 验证；不扩到 T05 其它功能组，不提前做 T04 时间轴/断电练习。

## 6. 阻塞与待主控决定

1. **官方 CAD 许可**：STEP/DXF/产品简介下载包没有明确的 CAD 再分发许可；docs 的 CC BY 4.0 仅明确覆盖文档文字。默认不将官方模型文件放进仓库/发布。如要直接使用或发布 GLB，需要维护者确认许可或提交站点授权依据。
2. **竖向尺寸来源**：T01 的 `positionMm` 只有二维锚点，官方 STEP 也没有位号命名装配。板厚、芯片/连接器高度、抬升量是 `unknown`/教学值还是从 STEP 人工提取，必须先给出来源规则，不能假装测量值。
3. **T02 `t` 与渲染持久化**：`AppState.t` 现在是离散步骤索引，T04 要连续时间；`appRoot.innerHTML` 全量重渲染会破坏 WebGL context。T03 需在任务书/架构中确认 state 扩展和 stage host 方案。
4. **J6 插卡方向与外壳**：T01 仍为 inferred/unknown；不拟定确定滑卡方向；产品简介机械图是竖版，不能与横版 T01 混用坐标。真实壳体/厚度需要同版机械资料或实物确认。
5. **设备覆盖**：目前无 WebGL 真机/移动性能测量；WebGL2 回退、减动效、手机渲染成本和跨浏览器结果需在 T03/T06 实际测试，现阶段不宣称通过。

## 7. 参考链接（2026-12-18 访问）

- Radxa：[ZERO 3 硬件概览](https://docs.radxa.com/en/zero/zero3)、[资源下载（英）](https://docs.radxa.com/en/zero/zero3/download)、[资源下载（中）](https://docs.radxa.com/zero/zero3/download)、[版本变更](https://docs.radxa.com/en/zero/zero3/hardware-design/revision)、[文档许可说明](https://docs.radxa.com/en/license)、[3W 硬件文件目录索引](https://dl.radxa.com/zero3/docs/hw/3w/)。
- 官方文件：[V1.11 3D STEP](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_3d_stp.zip)、[V1.11 2D DXF](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_2d_dxf.zip)、[产品简介](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_product_brief.pdf)、[目录中未列于下载页的 X_T PCBA](https://dl.radxa.com/zero3/docs/hw/3w/0_zero_3w_pcba_20250213.x_t.zip)、[V1.11 原理图](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_v1110_schematic.pdf)、[V1.11 位号图](https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_v1110_smb.zip)。
- Three.js：[WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html)、[OrbitControls](https://threejs.org/docs/pages/OrbitControls.html)、[Raycaster](https://threejs.org/docs/pages/Raycaster.html)、[GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html)、[DRACOLoader](https://threejs.org/docs/pages/DRACOLoader.html)；npm 包元数据：`three` 0.187.0（MIT，2026-12-18 查询）。
- 其他：[KiCad Libraries License](https://www.kicad.org/libraries/license/)；[GrabCAD 社区条目（访问返回 403，未采用）](https://grabcad.com/library/radxa-zero-3w-2)。
- 仓库证据：[T01 台账与 findings](../boards/radxa-zero-3w/v1.11/findings.md)、[T01 sources](../boards/radxa-zero-3w/v1.11/sources.json)、[T02 验证记录](T02-verification.md)、[架构](ARCHITECTURE.md)、[交互规范](EXPERIENCE.md)。
