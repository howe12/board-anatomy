# T03A 第一次看板 · 实现与验证记录

状态：实现与本地验证完成（含评审前自检修订），**等待主控独立评审**。本记录和对应提交只交付 T03A；没有合并、部署或进入 T04。依据是 [BEGINNER.md](BEGINNER.md) 的 T03A 段，以及 [EXPERIENCE.md](EXPERIENCE.md)、[BOARD-READING.md](BOARD-READING.md) 和 V1.11 证据。

## 1. 交付范围

- **首次打开**：裸地址打开先显示“第一次看板，先读懂一个名字”欢迎层，包含「我第一次看板」「自由探索」「学画一块板」。“学画一块板”只看 T04/T04A/T04B 的规划文本，不放空课程按钮。已有任意状态深链接直接落在原视图/板面，不强制欢迎层。
- **六站导览**：照片情景 → 照片在卡里还是卡槽里 → 谁发出读取请求 → 读出来先放在哪 → 周围的小件 → 四角色配对。沿用现有右栏/手机抽屉，未增加第三栏；旧的折叠导读收成一个“第一次看板？”入口。
- **上一步、下一步、跳过、从头看、退出**：都走纯状态机；桌面关闭手机抽屉、桌面 Esc、手机关闭按钮都能退出。退出和“回看导览”恢复进入前的选择、板面、视图、配置和课程状态；“进入已有五步读卡”进入原有首课。
- **中文名称与查词**：先中文角色、白话解释和常见用途，再展示型号/参数/证据层级。术语可就地打开卡片，关闭后焦点和滚动位置回到原词；Escape 只关闭术语卡、不退出导览。通用示例 R1、1 kΩ、0603 与 V1.11 事实分开。词典包含 U、J/CON、R、C、L、Q、D、LED、Y、FB、CPU、RAM、microSD、eMMC、PCB、GND、引脚、网络、焊盘、封装等。
- **位号、型号、别名搜索**：顶栏“查位号 / 术语”与欢迎页均可进入；`u1`、`主控`、`RK3566` 都优先找到 U1 主控 `rk3566`。纯字母数字查询按词边界处理，避免把 U10、U19、1U1 当作 U1。小件说明、术语和来源在无 WebGL 时仍是可读文本。
- **小件两张证据卡**：C160 为有进一步证据的去耦电容（22uF 6.3V，VCC_DDR/VCC0V4_DDR 轨）；R146 只有类别证据，明确“本位号功能待核实”，不编造阻值或功能。演示“为什么很多颗”“少一颗会怎样”；投影点击真实电阻与文字目录选择都会进入同一已选槽位。
- **三维导览标注**：默认只显示一个当前中文角色；`显示位号` 开关显示/隐藏整板 SMB/refdes 标签。答题开始前抑制旧选择并同步清空舞台的旧“当前中文角色”提示，答错才强调对应器件。保留现有 382 小件、抬升/回装、翻面、轨道旋转和 2D/3D 切换。二维回退也有同样的中文角色 / 原始标注开关。
- **配置与可见性**：eMMC 单独说明当前是“已选装”还是“未选装”；未选装时明确它不是实装器件。沿用既有浅水绿 + 珊瑚色与减少动态效果偏好；手机可见控件均至少 44 px。

主要新增数据与代码：`boards/radxa-zero-3w/v1.11/beginner.json`（按配置独立的数据，板卡事实只引用已有来源）、[src/beginner.ts](../src/beginner.ts)（纯状态、通用术语与别名）、[src/beginnerRender.ts](../src/beginnerRender.ts)（欢迎、导览、搜索 HTML）。`render.ts`、`main.ts`、`three3d.ts`、`styles.css` 只做入口与视图层接入，没有改 T01 台账事实或 Three.js 模型/材质几何。

### 评审前自检修订

首版提交后，又针对“点词关闭回原句”、键盘边界和二维文案补了一轮仍属于 T03A 的小修：

- 关闭术语卡后把焦点和滚动位置带回原词；桌面无对话框和手机顶部对话框打开时，Escape 都只关闭术语卡，不会再误退出整段导览。Enter 关闭按钮也保持焦点与滚动返回。
- 进入 quiz 时舞台的“当前中文角色”提示同步变成“先读题；选中器件后才会高亮”，不再在旧高亮已被抑制时继续指向旧器件；完成后提示“导览完成，可回看或继续读卡”。
- 二维/无 WebGL 的小件站改为“当前是二维/文本模式，从文字目录选一个…”；隐藏的 2D 标注同时使用 `visibility:hidden`，避免只靠透明度隐藏而被辅助技术重复读出。
- 对应新增 1 项单元断言（二维文案与 quiz 提示）与 3 项浏览器断言；下表为修订后的最终结果。

## 2. 实际点击路径（桌面 1280×720）

1. 打开 `http://127.0.0.1:4173/board-anatomy/` 裸地址 → 欢迎层 → 「学画一块板」→ 只读规划预览 → 返回 → 「自由探索」验证正常板面与入口仍在 → 再从“第一次看板？”打开欢迎层。
2. 「我第一次看板」→ 屏幕问“这块小电脑能做什么？”→ 「打开卡里的一张照片」→ 右侧五角色“供电、保存、计算、临时存放、输出”依次高亮；每次只保留一个中文标签。
3. 下一站选「看 J6 卡槽，翻到背面」→ 三维板翻面、J6 被选中并显示中文角色；选中的是板载卡槽，外接 microSD 卡用图标单独画在右栏。
4. 下一站选错误选项“运行内存”会看到珊瑚反馈和其器件高亮，下一步禁用；改选「主控 U1」→ 看见 CPU 与 SDMMC0 读卡控制器示意。点 CPU 术语会就地展开中文解释；按 Escape 或 Enter 关闭后焦点与滚动位置回到原 CPU 句子。
5. 下一站选错误的主控后改选 U10 → 看见“临时副本会消失，卡上文件仍在”的断电对照。接着用文字目录点 C160（有 22uF 6.3V / VCC_DDR 证据），再点板上的一个真实电阻（只有类别证据）；之后可换看 R146 文字样本的“待核实”说明。
6. 下一站练习先点错“卡槽”配“保存” → J6 被高亮、显示错误原因、下一步仍禁用；改点“microSD 卡（外接）” → 反馈显示正确、旧错误高亮被抑制。依次完成连接→J6、计算→U1、暂存→U10，进入完成页。
7. 完成页的「回看导览」回到进导览前的板面并重置站点；「退出导览」回到原自由探索状态。随后用键盘重新进入：欢迎层的第一项已有焦点，Enter 开始导览，聚焦“打开卡里的一张照片”再 Enter 进入供电站，Esc 退出。
8. 顶栏搜索 `u1`、`主控`、`RK3566` 都先返回 U1 主控；搜索 `R146` 只有类别证据，搜索 `C160` 展开可见 22uF 6.3V，搜索 `焊盘` 有中文解释。
9. 另开链接 `#view=2d` → 不出现欢迎层；已有状态的分享链接直接定位到原板面。

这条路径与 `scripts/smoke-t03a.mjs` 的断言一致；截图由 `scripts/capture-t03a.mjs` 在同一最终构建上重拍。

## 3. 关键截图

全部位于 `docs/screenshots/`，本表文件名可点击。桌面截图为 1280×720，手机为 390×844，小屏为 320×568，横屏为 844×390；未对图片做后期修改。

| 文件 | 查看内容 |
|---|---|
| [t03a-desktop-1280x720-welcome.png](screenshots/t03a-desktop-1280x720-welcome.png) | 裸地址首次打开：三种入口，第一项为主操作和默认焦点 |
| [t03a-desktop-1280x720-future-preview.png](screenshots/t03a-desktop-1280x720-future-preview.png) | “学画一块板”规划预览，没有假课程按钮 |
| [t03a-desktop-1280x720-guide-start.png](screenshots/t03a-desktop-1280x720-guide-start.png) | 零基础导览第一站；没有新增第三栏，旧详情栏内切换 |
| [t03a-desktop-1280x720-guide-scene.png](screenshots/t03a-desktop-1280x720-guide-scene.png) | 照片情景 / 供电角色：单一中文标签、角色条和步骤 |
| [t03a-desktop-1280x720-guide-slot.png](screenshots/t03a-desktop-1280x720-guide-slot.png) | 选 J6 后自动翻面；卡与板载卡槽分别说明 |
| [t03a-desktop-1280x720-guide-soc.png](screenshots/t03a-desktop-1280x720-guide-soc.png) | 主控 U1 内部 CPU / SDMMC0 示意与“不能当独立芯片拆下”说明 |
| [t03a-desktop-1280x720-guide-runtime.png](screenshots/t03a-desktop-1280x720-guide-runtime.png) | 运行内存与断电对照；已选装 eMMC 的单独说明可滚动查看 |
| [t03a-desktop-1280x720-guide-small-c160.png](screenshots/t03a-desktop-1280x720-guide-small-c160.png) | C160 先类别、用途、证据，再位号；22uF 6.3V 证据 |
| [t03a-desktop-1280x720-guide-small-r146.png](screenshots/t03a-desktop-1280x720-guide-small-r146.png) | R146 类别 / 用途 / 证据，只有类别证据时明确写待核实 |
| [t03a-desktop-1280x720-guide-quiz-wrong.png](screenshots/t03a-desktop-1280x720-guide-quiz-wrong.png) | 保存配错卡槽：J6 高亮、完整错误原因、允许重试 |
| [t03a-desktop-1280x720-guide-complete.png](screenshots/t03a-desktop-1280x720-guide-complete.png) | 四个配对完成、回看与进入已有五步读卡 |
| [t03a-desktop-1280x720-search.png](screenshots/t03a-desktop-1280x720-search.png) | 顶栏 `RK3566` 查询；主控 U1 是首条，另有相关片内控制器说明 |
| [t03a-mobile-390x844-welcome.png](screenshots/t03a-mobile-390x844-welcome.png) | 手机欢迎层，入口可滚动、44px 触摸目标 |
| [t03a-mobile-390x844-guide-start.png](screenshots/t03a-mobile-390x844-guide-start.png) | 手机底部导览抽屉，正文滚动区在固定控制区上方 |
| [t03a-mobile-390x844-guide-role.png](screenshots/t03a-mobile-390x844-guide-role.png) | 供电角色；选中中文标签在抽屉上方仍可见 |
| [t03a-mobile-390x844-guide-slot.png](screenshots/t03a-mobile-390x844-guide-slot.png) | 手机上选 J6 后翻面；成功说明可滚动，步骤和返回按钮不被挤出 |
| [t03a-small-320x568-guide.png](screenshots/t03a-small-320x568-guide.png) | 320×568：抽屉按矮屏让出可滚动正文，无横向溢出、底部按钮可见 |
| [t03a-landscape-844x390-guide.png](screenshots/t03a-landscape-844x390-guide.png) | 844×390 横屏：抽屉正文、重试按钮和上一步/退出均可达 |
| [t03a-fallback-1280x720-guide.png](screenshots/t03a-fallback-1280x720-guide.png) | WebGL2 不可用：同一导览在原有数据驱动 2D 板面和无 WebGL 提示上工作 |

## 4. 执行过的命令与结果

环境：Windows，Node v24.16.0，npm 11.13.0；无头 Microsoft Edge 159.0.4402.55（`playwright-core`，本机已安装，不额外下载浏览器），预览地址 `http://127.0.0.1:4173/board-anatomy/`。

| 命令 | 实际结果 |
|---|---|
| `npm ci` | exit 0；added 52 packages，audited 53 packages，0 vulnerabilities |
| `npm run check` | exit 0；`Board data validation: PASS (1 revision(s), 0 errors)`；数据统计 24 inventory、31 sources、24 scene nodes、8 edges、1 lesson、3 knowledge cards |
| `npm test` | exit 0；6 个测试文件、50/50 通过（新增 `tests/t03a.test.ts` 12 项） |
| `npm run build` | exit 0；CSS 63.15 kB / gzip 14.17 kB，入口 JS 111.24 kB / gzip 35.34 kB，Three.js 懒 chunk 628.59 kB / gzip 158.32 kB |
| `node boards/radxa-zero-3w/v1.11/validate.mjs` | exit 0；`T01 validation: PASS (0 errors)` |
| `node boards/radxa-zero-3w/v1.11/negative-cases.mjs` | exit 0；7/7 负例被拒绝，baseline validator exit 0 |
| `npm run test:e2e`（预览运行中） | exit 0；既有 T02/T03/T02-R1 回归 **85/85**，T03A 新套件 **77/77**，合计 162 项通过 |
| `npm run screenshots:t03a`（预览运行中） | exit 0；产出以上 19 张最新 T03A 截图；之前 T03/T02 的截图未混称成新截图 |
| `git diff --check` | 通过（无空白错误，见提交前本地记录） |

日志仅保存在本机临时目录，不提交整份大日志。测试脚本可重复执行：`npm run test:e2e` 现在依次跑 `scripts/smoke-e2e.mjs` 和 `scripts/smoke-t03a.mjs`；截图命令是 `npm run screenshots:t03a`。

## 5. 自动回归覆盖

- **数据与术语**：有效 T03A 数据；必填前缀/缩写词；每个词有中文、白话、例子、易混点；重复别名冲突、缺少说明、缺失来源、坏 quiz/samples 引用会被拒绝；C160（verified）与 R146（category-only）在其真实类别中。`validateBeginnerData` / `validateBeginnerGlossary` / `validateRevision` 均进入 `npm run check` 的检查路径。
- **纯状态机**：五个角色必须依次推进；每个站点在答对前 `下一步` 为空；上一站、下一站、跳过、从头看、quiz 四题边界；quiz 开始到下一题时旧高亮抑制。错误选项的解释和可重试由浏览器回归再验。
- **1280×720**：三入口、规划预览无空按钮、自由探索、导览替换右栏（无第三栏）、只显示当前中文角色、显示位号开关、术语卡片、Enter 关闭和 Escape 只关术语卡、焦点/滚动回原词、quiz 无旧角色提示、错误/正确反馈与禁用边界、C160 证据、真实 3D 投影电阻点击与 R146 类别证据、完成/回看/退出、Enter/Escape 键盘、搜索和深链接无欢迎层。
- **390×844**：欢迎层与导览抽屉均不超出视口；导览内操作使用 `hasTouch` 上下文和 `tap()` 完成六站；有可滚动正文（`scrollHeight > clientHeight`）且控件区底边不超出抽屉；所有可见按钮/摘要/链接 ≥44 px；无横向溢出；选中的中文角色标签在抽屉上方（未遮住）。手机对话框打开时 Escape 也只关术语卡并回原词，不退出导览。完成后“进入已有五步读卡”打开原有手机详情抽屉。
- **320×568 与 844×390**：同样的抽屉正文滚动、控件可达、无横向溢出、44 px、触摸上下文；320 全流程完成并退出回板面；844×390 检查横屏首站与步骤控制。390/320 抽屉按高度规则保留可滚动正文，避免固定底部按钮把正文压到接近 0；390/320 还分别验证了对话框内 Escape 只关术语卡。
- **无 WebGL2**：用 `HTMLCanvasElement.getContext('webgl2') = null` 开裸地址；同一欢迎/导览入口仍可用，出现原数据驱动 SVG 和 WebGL 提示，不请求 Three.js；2D 下也默认隐藏原始标签、显示当前中文角色与 `显示位号`；六站和四题仍完成，退出后 `R146` 搜索仍可读。
- **配置切换**：`variant=not-installed` 深链接直接到 2D 板、界面显示“无 eMMC”；进导览并跳过三站到运行内存时，单独的可选 eMMC 说明写“本配置未选装……不把它当作实装器件”。已选装上下文则写“已选装……不是运行内存”。
- **用词与边界**：`u1` 不再命中 U10/U19/1U1 的部分字符串（U1 优先；`sdmmc0-host` 作为 U1 片内控制器仍单独有说明）；`主控`、`RK3566` 首条同为 U1 主控。`u1` 首条不是 U10/U19/1U1。搜索只改隐藏状态，不重绘输入框，不清空焦点。
- **减少动态效果**：`reducedMotion: reduce` 下欢迎选项的 transition/animation 计算时长均 <0.01 s；沿用既有的全局 `prefers-reduced-motion` 规则，导览文字状态为本点即更新，不依赖动画结束。

## 6. 未测项与已知边界

- **未做真实新手参与**：没有招募零基础用户做朗读、点击时长、误解率或可访问性访谈；“新手能完成”的依据是脚本走查、证据约束和截图人工检查，不能替代真实用户验证。
- **浏览器/设备范围**：只在 Windows 的无头 Microsoft Edge/Chromium 上执行，并模拟 390×844、320×568、844×390 的视口、触摸与无 WebGL2；没有在真实手机、Safari、Firefox 或屏幕阅读器上人工测试。验证了 Enter/Escape、焦点位置和 44 px，不等于完整的 TalkBack/VoiceOver 或逐项 Tab 顺序验收。
- **三维仍是教学示意**：没有改模型/材质/走线；没有新增真实测量、插卡方向、U10 料号、电阻阻值或故障概率。小件只有类别证据的文案保持“待核实”，没有从位号推断参数。
- **不是 T04**：没有连续时间轴、数值仿真、断电动画或完整硬件验证；导览“断电对照”是文字/状态对照，不是新仿真。也没有 T04A 原理图联动、T04B 画板练习或嘉立创工程。
- **单次 PR 的 CI/线上**：本记录是本地最终构建证据；没有以本分支推送/合并触发生产部署，也没有自动合并。远程 GitHub Actions/独立评审结果需以 PR 页面为准。

## 7. 复跑

```sh
npm ci
npm run check
npm test
npm run build
node boards/radxa-zero-3w/v1.11/validate.mjs
node boards/radxa-zero-3w/v1.11/negative-cases.mjs
# 另开终端，保持预览
npm run preview -- --host 127.0.0.1
npm run test:e2e
npm run screenshots:t03a
```

边界确认：避免把本记录当作新硬件证据；T01/T02 的原始来源和已知未知仍以 [BOARD-READING.md](BOARD-READING.md)、T01 台账与 [T03 验证记录](T03-verification.md) 为准。最终构建的浏览器测试与 19 张截图均在本机预览上重新执行。
