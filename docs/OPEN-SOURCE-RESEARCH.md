# 开源项目实现方式调研（T03A 参考）

核对日期：2026-12-18。范围是公开仓库的 README、许可证和包清单；下列事实以这些一手文件为准，不把项目宣传页当作性能实测。T03A 没有复制这些项目的源代码、模型或素材，只借鉴交互与数据结构思路。

## 1. KiCanvas：浏览器里的只读 KiCad 查看器

- 仓库：<https://github.com/theacodes/kicanvas> · [README](https://github.com/theacodes/kicanvas/blob/main/README.md) · [许可文件](https://github.com/theacodes/kicanvas/blob/main/LICENSE.md)
- README 写明它是 KiCad 原理图和板的交互式浏览器查看器，使用现代原生 TypeScript、Canvas 和 WebGL，对外提供嵌入 API。README 同时标注项目仍是 early alpha，只支持 KiCad 6 及之后的部分格式；嵌入接口是它作为可复用组件的入口。
- 值得借鉴：**解析数据与呈现分开、用稳定对象标识做选择、查看器可以嵌入已有教学页面**。T03A 沿用本仓库自己的 JSON 台账与稳定 ID，没有为了导览引入 KiCad 文件解析或新渲染框架。
- 没有照搬：通用 EDA 查看器的目标是读尽可能多的原生图纸；本项目只教一块 V1.11 板，优先保证证据出处与中文解释正确，不宣称可解析 KiCad/Altium 工程。
- 许可：LICENSE.md 自述 MIT，并列出随项目分发内容的额外版权/许可声明；本次只阅读了声明，未复制代码。

## 2. ECAD-Viewer：在 KiCanvas 上扩展 2D/3D 跨视图

- 仓库：<https://github.com/Huaqiu-Electronics/ecad-viewer> · [README](https://github.com/Huaqiu-Electronics/ecad-viewer/blob/main/README.md) · [License](https://github.com/Huaqiu-Electronics/ecad-viewer/blob/main/LICENSE.md)
- README 说明它基于 KiCanvas 做二次开发，支持 ZIP 工程、Altium 导入和 KiCad 文件。PCB 上选中网络或封装后其他区域变灰；选择优先级是 Track → Pad/Drill → Footprint → Zone，重叠时弹菜单；BOM 从原理图生成（无原理图时从 PCB 取数据）。
- 3D 路径在 README 里写得很具体：服务端用 `kicad-cli-docker` 从 `kicad_pcb` 生成模型，优先采用工程根目录模型，用 `gltfpack` 压缩带宽，前端用 Three.js 展示 `.glb`。它用容器和 CLI 处理格式转换，而不是在浏览器里猜几何。
- 值得借鉴：**选中一个对象时让相关区域保持清晰，其余退后；2D 选型/3D 展示分两条管线；跨视图用同一位号/实体 ID 对齐**。T03A 的“只标当前中文角色”、答错时只高亮对应器件、普通零件与片内控制器的区别，都是同一思路：先确定强调对象，再叠加文字。
- 没有照搬：我们的 3D 模型和 `model3d` 数据来自已有 T03，继续使用现有 Three.js 几何，不引入 Docker、`kicad-cli`、GLB 资产或厂商数据库；转换误差和授权风险不适合 T03A，也不能把教学示意当作真实尺寸。
- 许可：仓库许可证 API 识别为 MIT。

## 3. InteractiveHtmlBom：离线 BOM 与板图的双向定位

- 仓库：<https://github.com/openscopeproject/InteractiveHtmlBom> · [README](https://github.com/openscopeproject/InteractiveHtmlBom/blob/master/README.md)
- README 说明它从 KiCad 的 Pcbnew Python API 读取 PCB，渲染丝印、装配层、焊盘、文字和图形，并生成可完全离线、自包含的 HTML 页面。BOM 可按配置分组、添加厂商料号等列；可选轨道/覆铜和网表，支持在板上动态高亮网络。点击表中的器件组可在板上定位，也能反向从板上 footprint 查回表格。
- 这个项目的核心不是“更漂亮的地图”，而是**表格、搜索和几何位置之间的双向关系**。读取端使用 EDA 插件 API 的原始数据，输出端把数据与页面打包；用户离线也能检查。
- 值得借鉴：搜索与画布选择共用稳定 ID；“从位号找对象”和“从板上的对象查说明”必须落到同一记录；离线可读。T03A 的位号/术语查询和“小件文字目录”正是按此原则实现，但数据仍只来自本仓库已验证的 V1.11 台账。
- 没有照搬：它服务焊接与检验，高亮网络/封装不解释“为什么这个零件在这里”；T03A 不读用户上传 PCB，不复制其 Python 导出器、HTML 模板或第三方打包库。
- 许可：MIT。

## 4. OpenBoardView：原生 .brd 板视线索

- 仓库：<https://github.com/OpenBoardView/OpenBoardView> · [README](https://github.com/OpenBoardView/OpenBoardView/blob/master/README.md) · [License](https://github.com/OpenBoardView/OpenBoardView/blob/master/LICENSE)
- README 将它定位为 Linux 上用 SDL/ImGui 的 `.brd` 查看器，目标是替代 Test_Link/Landrex；功能包括拖动打开、历史文件、可调 DPI、pin 大小与不规则连接器轮廓、零件/网络列表、搜索、高亮共同网络引脚，空格/中键翻面。它是面向维修/检测的桌面工具，不是浏览器或课程产品。
- 值得借鉴：**维修场景里的高频操作要短路径**（搜索、放大、翻面、列网络）；教学版不必模仿工业工具的复杂菜单，但应有清楚的当前选择、可返回的板和一致的搜索反馈。
- 没有照搬：不引入 C/SDL 桌面程序、板文件解析或引脚数据库；T03A 的“翻到背面找 J6”用的是已有翻转交互与证据台账，未把真实维修资料当作教学内容。
- 许可：LICENSE 文件写 MIT。

## 5. Ohmwork：把交互实验、题目和三维教具放在同一课程里

- 仓库：<https://github.com/linjiejim/ohmwork> · [README](https://github.com/linjiejim/ohmwork/blob/main/README.md) · [package.json](https://github.com/linjiejim/ohmwork/blob/main/package.json)
- README 把它描述为交互式电子电路课：57 节、五个阶段，从欧姆定律到 PCB 设计，再拆 Arduino Uno、Raspberry Pi Pico、ESP32-DevKitC；每课有可拖参数实验、动画、几道小题和术语/计算器/符号查询。包清单显示使用 Vite、React、TypeScript、MDX、Three.js、KaTeX，测试含 Vitest 与 Playwright；MIT 许可，并提示改绘厂家设计沿用各自许可。
- 值得借鉴：**概念 → 可操作实验 → 即时反馈 → 小题 → 再查词**的节奏；不要求注册、手机也能学；三维是解释手段而非装饰。T03A 没有做数值仿真（照片读取本来就是情景），但采用了六站小目标、可重试的即时解释、就地查词和手机优先的滚动抽屉。
- 没有照搬：不复制其课程、图形、仿真代码或 React 架构。本项目保持原生 Vite + TypeScript + 现有渲染器，新增内容用独立 `beginner.json` 和纯状态机，避免为了一个导览重写整个站点。

## 横向对照与对本任务的落地

| 项目 | 主要技术路径 | 最值得借鉴的一点 | T03A 的边界 |
|---|---|---|---|
| KiCanvas | 原生 TS + Canvas/WebGL，嵌入 API | 渲染与数据分离、可被教学页复用 | 不做通用 EDA 解析器 |
| ECAD-Viewer | KiCanvas 扩展；CLI 转 GLB + Three.js | 选择优先级与跨视图高亮 | 不引入 Docker/GLB 资产管线 |
| InteractiveHtmlBom | Python Pcbnew 取数，自包含 HTML | 表↔板双向定位、离线 | 不读取或上传设计文件 |
| OpenBoardView | C/SDL/ImGui 原生桌面 | 搜索/翻面/网络高亮的短路径 | 不做桌面客户端或引脚库 |
| Ohmwork | React/Vite/MDX/Three.js + 测试 | 教程、交互、测验、查词在同一节奏里 | 不复制课程与仿真，保持现有架构 |

**T03A 实际落地的四个借鉴点：**

1. **稳定 ID 跨越 UI**：`rk3566` 同时出现在目录、3D、术语查询与搜索；`u1`/`主控`/`RK3566` 的搜索优先返回同一 U1 主控，不用显示文本拼接当 ID。纯字母数字查询按词边界匹配，避免把 U10、U19、1U1 当 U1。
2. **先选择、再解释**：每一步只有一个中文角色或答错的器件被强调；练习开始时抑制旧高亮，只有选到确实存在的错误器件才指出它。这个状态是视图层投影，不写入板卡事实台账。
3. **双向查询和就地查词**：顶栏“查位号 / 术语”可从小件位号、型号、中文或别名进入；术语按钮弹卡片后把焦点还给原句。C160 只显示已有依据，R146 只有类别证据时不杜撰阻值。
4. **证据在小处落地**：新增内容与通用术语、通用 R1/1 kΩ/0603 示例分文件/分对象；eMMC 选装时单独说明当前配置，关闭时不把它当实装件；不把开源项目的实现细节当作本板的事实来源。

以上为方法比较，不是代码审计或性能基准。后续若要采用其中任何项目的代码，应先逐文件核对其许可、依赖与原始硬件资料授权；T03A 当前不采用。
