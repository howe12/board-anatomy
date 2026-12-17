# T01 · Radxa ZERO 3W V1.11 取证结论

> 任务：[docs/T01.md](../../../docs/T01.md)　取证日期：2026-12-17（Asia/Hong_Kong）　范围：**Radxa ZERO 3W V1.11**，不采 ZERO 3E 资料。
> 本轮只交资料台账、定位依据与教学样例；没有安装前端依赖，没有做前端或 3D 模型。
>
> 评审修订 r1（2026-12-17）：按 PR #1 的两轮评审，修正 §6/§7 的 R1、FIFO 与复位表述，修订 J6 连接/卡检测/去耦说明，明确几何边界和 B 面板“投影而非从背面观看”，并增加 `validate.mjs` 的核心断言与 `negative-cases.mjs` 回归测试；定位图同步移除易误认的 Pin 1 标记。

产物：[sources.json](sources.json) · [inventory.json](inventory.json) · 自绘示意图 [locator-map.svg](locator-map.svg) / [locator-map.png](locator-map.png) · 自检 [validate.mjs](validate.mjs) / [negative-cases.mjs](negative-cases.mjs)

## 1. 结论

- 基准版本选 **ZERO 3W V1.11**。官方[资源下载汇总](https://docs.radxa.com/zero/zero3/download)的“Radxa ZERO 3W V1.11 量产版本”区同时列出 2D DXF、3D STEP、V1.11 原理图和 V1.11 位号图；只用这一组文件定本台账的 V1.11 几何与器件。
- 三处核心器件的位号、面和坐标已交叉核实：**U1 = RK3566（top）；U10 = LPDDR4 系列（top）；J6 = microSD 卡槽（bottom）**。U1、U10 的 Pin 1 有图面标记；J6 的 Pin 1 朝向仍是 unknown（见 §3.3）。
- 正背面以位号图命名：含 U1/U10/排母的 **top 面叫正面**，含 J6/U24/J7/Y3 的 **bottom 面叫背面**。bottom SMB 是从底面观看的镜像图，本台账已把它**镜像回正面坐标系**（§3）。
- **不要把 V1.12 或 ZERO 3E 混进来**：V1.12 原理图 p.19 把 U19 改为 BL-M8800DS2（AIC8800 版）并把 Y3 等标为 NC；V1.11 p.19 是 AP6212 + 26 MHz Y3。产品简介是文档修订 1.12（2026-09-20），不是 PCB 版次。
- 主要缺口：LPDDR4 与晶振的具体料号 unknown；官方没有给制造公差；STEP 未声明再分发许可且零部件没有按位号拆分；V1.12 原理图 p.4 的 strap 值与版本变更页冲突（§2.3）；J6 的 Pin 1 无法从可读图面直接核实。

## 2. 来源、标题栏与版本

所有来源的 id、最终 URL、访问日期、定位（页码/段落）、版本与权利说明在 [sources.json](sources.json)。主文件的 SHA-256 也在对应 source 中（网页除外）。

### 2.1 文件标题栏 / 元数据核对

| 文件 | 能看到的版本证据 | 采用情况 |
| --- | --- | --- |
| V1.11 原理图 `radxa_zero_3w_v1110_schematic.pdf` | 22 页；右下标题栏 `REV V1.11`、`Date: Thursday, September 21, 2023`、`Sheet n of 22`；PDF 元数据标题 `[rs107]zero 3w_v1.11_20230921` | 作为 V1.11 原理图唯一主依据（`sch-v111-pNN`） |
| V1.12 原理图 `radxa_zero_3w_v1.12_schematic.pdf` | 22 页；标题栏 `REV V1.12`、`Date: Monday, November 25, 2024`；元数据标题 `[rs107]zero 3w_v1.12_20241125`；下载页称“v1.12 原理图 pdf（AIC8800 版本）” | 只用于核对无线差异与 §2.3 的冲突，不进入 V1.11 inventory |
| v1.11 位号图 zip 内 `..._top_smb.pdf` / `..._bottom_smb.pdf` | 各 1 页，**PDF 内没有 Rev 标题栏**；文件名 `v1110`，层名 `ART FILM - adt`（top） / `ART FILM - adb`（bottom）；PDF 创建于 2023-08-22，Creator 为 Allegro Design Publisher。官方下载页把它列在 V1.11 区 | 位置与正背面部件的直接定位依据；版本判定来自下载页 + 文件名，没有图内 Rev 可再确认 |
| v1.11 2D DXF zip 内 top / bottom DXF | `BOARD_GEOMETRY_OUTLINE` 两个文件相同：8 顶点倒角轮廓、bbox **65.001648 × 30.005528 mm**；top DXF 有丝印 TEXT `ZER0 3W_V1.11`；bottom DXF 有 `TF`、`CSI`、`HDMI`、`5V IN`、`USB3.0`、`USB_OTG`、`Maskrom` | 核对尺寸、孔位、接口边缘方向；DXF 未写 `$INSUNITS`，单位由 65×30 mm 外形与简介一致推定为 mm |
| v1.11 3D STEP zip 内 `radxa_zero_3w_3d.stp` | `FILE_NAME('ZREO_3W', 2024-04-25…)`；1 个 `PRODUCT`（`ZREO_3W`）、21 个 `MANIFOLD_SOLID_BREP`；**没有** `NEXT_ASSEMBLY_USAGE_OCCURRENCE`、没有逐位号零件名；**没有 LICENSE 字段** | 只引用来源。不是按位号拆分的装配，不能用来给 U1/U10/J6 定位；许可未确认前不分发原件，后续几何应自建（§7） |
| `radxa_zero_3w_product_brief.pdf` | 封面：`Revision 1.12 · 2026-09-20`；RAD-DOC-0084；修订表同名。PDF 第 6 页（印刷 p.5）§4 机械图给出公称外形与 `4×Ø2.8` | **文档修订，不是 PCB 版次**。只取其公称尺寸、机械/接口的通用描述与 SKU 选项（明确标注来自 Rev 1.12），不把其 Wi‑Fi 6 等现售配置套到 V1.11 |
| 文档页面（版本变更、下载页、硬件接口、FAQ） | 页面没有版本号；以 accessed = 2026-12-17 记录 | 只用其文字/引脚表；页面内容以后可能变化，原始文件 SHA-256 可复核 |

### 2.2 文件指纹（下载后本地计算）

| 文件 | SHA-256 |
| --- | --- |
| `radxa_zero_3w_v1110_schematic.pdf` | `a3e1334c231e9fb1c85a730dd27e573d734fa048dc440a8beab009a9692b64ed` |
| `radxa_zero_3w_v1.12_schematic.pdf` | `50f0ca8af531c2c91813fb050bdaf339d37123f7d035d59ca65785df829d28bc` |
| `radxa_zero_3w_v1110_smb.zip` | `14bb025436f49ab002f26c3f48d97a4369cbb2143c04a04248ffbcd310310dd5` |
| `radxa_zero_3w_2d_dxf.zip` | `e26f664cf8000f1297f2ad9fe992c62c2ab06ac238c5290dcc90d356c48483db` |
| `radxa_zero_3w_3d_stp.zip` | `0dfc39db5f52665ef92bcab34781132aba399a4061dc2c869f757a00f446d2cf` |
| `radxa_zero_3w_product_brief.pdf` | `f01495a08f9616b3d2d655337ca45c8b7b1328ff75393fe59f2192bfc25c456a` |

### 2.3 版本冲突与处理（不猜测）

1. **V1.12 strap 值与版本变更页冲突。** 官方[版本变更记录](https://docs.radxa.com/zero/zero3/hardware-design/revision)说 V1.12（2023-11）把 R27 51K→100K、R29 51K→20K、R28 10K→18K、R30 不贴→36K、R90728 不贴→0R（2023-12 再把精度统一 ±1%）。但官方 `radxa_zero_3w_v1.12_schematic.pdf` 的 p.04（标题栏 V1.12 / 2024-11-25）仍是 **R27=51K、R28=10K、R29=51K、R30=NC、R90728=NC**，与 V1.11 相同。无法用这份 V1.12 原理图核实上述改动；已作为未决问题上报，**不拿它改 V1.11 的数值**（V1.11 p.04 本身是 51K/10K/51K/NC/NC）。
2. **无线方案不同。** V1.11 p.19：U19=AP6212、Y3=26MHz_12PF、1U1=OM8751D；V1.12 p.19：U19=**BL-M8800DS2**，Y3/R144/C250/C244/C245/L13 等为 NC/替代值。官方 FAQ Q9 说早期 AP6212 版只支持 2.4 GHz 802.11 b/g/n、Bluetooth 4.0，当前 V1.12I 用 Wi‑Fi 6 双频 / BT 5.4。**V1.11 inventory 只用 AP6212。**
3. **频段文字冲突。** V1.11 p.3 框图把 Wi‑Fi 泛写成 `2.4/5GHz`，与 FAQ 对 AP6212 早期版的 2.4 GHz 说明不一致；本台账按 FAQ 的 AP6212 说明记录，并把 5 GHz 视为未核实/不支持，不把 3E 或 V1.12 的无线参数混入。
4. **内存代际文字冲突。** V1.11 p.14 页名是 `LPDDR4X_1X32bit`，同一页符号是 `LPDDR4_200P`（U10A/U10B），p.3 框图与产品简介写 `LPDDR4`。只能确定 **LPDDR4 系列、1×32bit**；是 LPDDR4 还是 LPDDR4X、具体颗粒型号均 unknown。
5. **V1.111。** 版本页说 V1.111（2023-10）只是给 1U1 增加一个已批准的 RF 开关替代料，封装与引脚定义不变。本台账固定 V1.11，1U1 的图面值是 OM8751D；替代料的实际贴装未知。
6. **Product Brief 的适用性。** 它是 2026 年的文档修订 1.12，晚于 V1.11 原理图（2023-09-21）。因此其 Wi‑Fi 6 / BT 5.4、eMMC 16–64 GB 等现状描述不能直接当作 V1.11 的板级事实；只把与机械尺寸、通用接口、SKU 族相关的信息作为旁证并标注。

## 3. 坐标基准、正背面与 Pin 1

### 3.1 原点与公式（这是本台账的唯一坐标约定）

- 正面基准图 = **top 位号图 p.1 的未旋转 MediaBox 画布**（横版，板框约 65 mm 宽 × 30 mm 高，排母在上缘）。原点是板框外接矩形的左上角；**x 向右，y 向下，单位 mm**。不用 PDF 默认竖着显示时的坐标。
- 从 top SMB 的 PDF 点坐标 `(x_pt, y_pt)` 到本坐标系：
  `x_mm = (x_pt − 36.0021019) × 25.4 / 72`；`y_mm = (y_pt − 36.0001984) × 25.4 / 72`。
- **背面换算**：先在 bottom SMB 用同一公式得到“从底面看”的 `(x_bottom, y_bottom)`，再
  `x_front = 65.0144761 − x_bottom`，`y_front = y_bottom`。
  例如 J6 标签文字中心在 bottom SMB 上为 `(64.54, 78.45) pt → (10.06, 14.98) mm`，镜像后得 **54.95, 14.98**，与 bottom SMB 的 J6 外形框中心 (55.08, 15.01) 自洽。
- PDF 的 `/Rotate` 是 270：在普通查看器里会转成竖版。若按那个竖版读，`x_竖 = y_本`、`y_竖 = 65.0145 − x_本`；本台账所有数都按上面横版约定，**不要直接混用**。
- `inventory.json` 的 `positionMm` 是**位号文字的包围盒中心**（教学锚点，不是制造坐标）；核心件的封装框中心在最接近的 0.2 mm 内（U1: 28.21,17.31；U10: 42.94,14.39；J6: 55.08,15.01；U24: 16.40,14.77）。没有单一锚点的去耦组、以及外接卡，`positionMm = null`。`status` 判断的是“器件存在/位号/面/位置/连接链是否已交叉核实”，不把 MPN unknown 当成整行 unknown；局部推断在 `note` 里明写。

### 3.2 正背面如何判定；bottom 为什么必须镜像

- top 位号图只有 U1、U10、CON1、U19、U9、J2、J9、J10、Y1、Y6 等；bottom 位号图只有 J6、U24、J7、Y3 等（底部还有去耦电容）。U1/U10 与 CON1 在 top 的同一面；J6/U24 只在 bottom。两图通过板框外接矩形、四个安装孔和同一套坐标对齐。
- **bottom SMB 是“从底面看”的镜像视图**。证据：bottom DXF 与 top DXF 的 `BOARD_GEOMETRY_OUTLINE` 完全相同（都是 0..65.001648 × 0..30.005528，说明 DXF 用同一设计坐标）；bottom DXF 的 eMMC 焊盘群位于设计坐标 x≈16–23 mm，而 bottom SMB 的 U24 标签若**不镜像**在 x≈48.66 mm、镜像后为 **16.36 mm** 才落在焊盘群上；bottom DXF 的 `TF` 丝印在 x≈58.93 mm，也和镜像后的 J6 中心 55.08 mm 相邻。若直接拿 bottom SMB 的左右读数当正面坐标，就会把 U24 与 J6 放到相反的半区。
- 官方[硬件接口说明](https://docs.radxa.com/zero/zero3/hardware-design/hardware-interface)的“接口总览”图也用“正面有 SoC/RAM、背面有 eMMC/microSD、40-pin 排母在正面”的命名，与上述正面/背面一致（该图不作精确坐标依据）。

### 3.3 Pin 1 与器件朝向

| 位号 | 图面证据（本坐标系） | 判断 |
| --- | --- | --- |
| U1 | top SMB 文字 `1`（文字框中心约 **35.25, 9.52**）+ 空心三角形 + 封装右上切角 | **verified**：Pin 1 在封装右上角 |
| U10 | top SMB 文字 `1`（文字框中心约 **35.91, 6.51**）+ 圆点 + 封装左上切角 | **verified**：Pin 1 在封装左上角 |
| U3 | top SMB 有 `1` / `4` 两个短标记（约 30.91,29.11 与 30.96,28.10） | 有标记，未用于核心结论 |
| CON1 | 没有文字 `1`。top DXF 的丝印三角箭头 (8.25–9.05, 6.23–7.03) 指向左端下排焊盘 **(8.32, 4.60)**；原理图 p.20 的 pin1=VCC3V3_SYS、pin2=+5V_INPUT，与官方 40 PIN 表 Pin1=+3.3 V / Pin2=+5.0 V 相符 | **inferred**（三角 + 网络交叉，不是直接 `1`） |
| J6 | 可读的 bottom SMB / bottom DXF 中没有找到明确的 `1` 文字或可交叉核证的 pin 标记 | **unknown**；不猜 |

### 3.4 尺寸、孔位、接口朝向的互查

| 量 | 宽 × 高（mm） | 与公称差（mm） |
| --- | --- | --- |
| Product Brief 印刷 p.5（PDF p.6）标称 | 30.0 × 65.0（竖放） | — |
| 2D DXF `BOARD_GEOMETRY_OUTLINE` bbox（横放） | 65.001648 × 30.005528 | +0.0016 / +0.0055 |
| top SMB 板框外接 bbox（横放） | 65.014476 × 30.005514 | +0.0145 / +0.0055 |

三个来源的公称尺寸一致；最大差 **0.0145 mm**（位号图曲线外框 vs DXF 倒角外框，两者形状一个是圆角折线、一个是 8 顶点倒角）。官方没有给制造公差，**只能称为绘图取整差，不能称为实测制造公差**；公差 = unknown。DXF 的安装孔圆半径 1.41 mm（直径 2.82 mm）有 4 个，中心约为 **(3.60, 3.56)、(61.40, 3.51)、(3.55, 26.41)、(61.40, 26.41) mm**，与简介的 `4×Ø2.8` 一致（差约 0.02 mm，同样没有公差）。孔位左右/上下镜像对称，后续可用来验正面/背面叠图。

接口朝向（由 top SMB 外形与 DXF 丝印共同核对）：

- 上缘（y≈0.8–5.9 mm）是 **CON1 40-pin 排针**（丝印框 50.8×5.08 mm，x 7.05–57.85；2×20 孔，列距 2.54 mm，两排 y=2.06 / 4.60）。
- 下缘（y≈26–30 mm）从**左到右**是 **J10 Micro HDMI**（x≈12.45） → **J9 USB-C 2 Host**（x≈41.47） → **J2 USB-C 1 供电+OTG**（x≈54.01）；接口口部朝下缘。
- U19 无线模块靠左（x≈13.35, y≈13.79），U1 在中央，U10 在 U1 的右上；U19 的天线 1U1/ANT2/J8 在左缘附近。
- 背面（已镜像到正面系）：**J6** 约 x 51.93–58.24、y 9.88–20.14（靠近右缘）；**U24** 约 x 9.90–22.90、y 9.02–20.51；**J7 摄像头 FPC** 在左缘（x≈3.22, y≈14.97）；**Y3** 在左下（7.99,22.17）。J6 的插卡方向尚未核实：官方接口总览图把 microSD 开口画在背面顶部，换算到正面系是“朝右缘”的候选（只算 inferred）；但该总览属于文档修订 1.12 的现售内容，不能当作 V1.11 的机械证据。**T03 前按 inferred/unknown 保留；若未确认，首版只抬起卡槽、用逻辑示意讲卡，不做确定性插拔动画。**

**几何层次边界。** 位号文字中心（`positionMm`）、位号图中的封装/丝印框、真实器件的壳体尺寸是三回事：前者只作教学锚点；J6 的位号图框约 **6.31×10.26 mm**，只是图面框线，不能当作真实 microSD 卡槽的外壳尺寸；U1/U10 的框也只是位号图外框。STEP 的单体整体包围盒 **96.342×69.925×19.528 mm** 含连接器伸出，也不能当作 PCB 尺寸（PCB 尺寸一律取 §3.4 的 DXF OUTLINE）。未核实的真实壳体尺寸、型号与制造公差保留 unknown，不渲染成真实事实。

## 4. 三处核心器件：定位图页、原理图页、交叉核验

| 核心 | 定位图（位号图） | 原理图页 | 交叉核验结果 |
| --- | --- | --- | --- |
| **U1 RK3566** | top SMB p.1：U1 标签中心 **(28.25,17.30)**；封装框 21.01–35.41 × 9.56–25.06，框中心 28.21,17.31；Pin1 文字中心约 35.25,9.52（右上） | V1.11 **p.8** DDR PHY、**p.13** SDMMC0/eMMC、**p.14** LPDDR4、**p.16** microSD；p.17/18/19/20/21 分别是 USB/HDMI/WiFi/GPIO/电源 | 通过：U1 只出现在 top 位号图；p.3 框图把它们都连向 RK3566；p.13/14/16 的 U1 子符号（U1I/J、U1F 等）携带同名网络；封装框中心与标签锚点 <0.1 mm |
| **U10 LPDDR4** | top SMB p.1：U10 标签中心 **(42.94,14.43)**；封装框 37.94–47.94 × 6.88–21.89，框中心 42.94,14.39；Pin1 文字中心约 35.91,6.51（左上） | V1.11 **p.14**（LPDDR4X_1X32bit / LPDDR4_200P，U10A/U10B）；**p.8** 是 U1F DDR PHY；p.3 框图写 LPDDR4 | 通过：U10 只出现在 top 位号图；p.8 与 p.14 的 LPDDR4_* 网络同名对应；与 U1 的 DDR PHY 相接。**具体颗粒/容量 unknown**；p.14 页名与符号的代际措辞冲突（§2.3） |
| **J6 microSD 卡槽** | bottom SMB p.1：从底面看标签中心 (64.54,78.45) pt → 镜像到正面系 **(54.95,14.98)**；图面外形框（已镜像）x 51.93–58.24、y 9.88–20.14（约 6.31×10.26 mm，**仅图框**），中心 55.08,15.01 | V1.11 **p.16**（MicroSD Card：J6=TFP09-2-12B）；SoC 侧 **p.13**（SDMMC0 的 DAT0–D3、CMD、CLK）；**p.6**（SDMMC0_DET_L 网络 / SDMMC0_DET 引脚功能）；p.3 框图写 SDMMC0 x 4bit → Micro TF Card | 通过：只有 bottom 位号图有 J6；p.13 与 p.16 的 DAT0–D3、CMD、CLK 六条总线信号同名相接；VDD/VSS 是供电与地，卡检测走独立的 Q3 电路 → SDMMC0_DET_L。**J6 Pin1 朝向 unknown** |

J6 在 p.16 的静态引脚映射（**无向连接表**；不把原理图箭头当信号方向）：

| J6 pin | 元件脚名 | 板级连接 |
| --- | --- | --- |
| 1 | DATA2 | SDMMC0_D2 |
| 2 | CD/DATA3 | SDMMC0_D3 |
| 3 | CMD | SDMMC0_CMD |
| 4 | VDD | VCC3V3_SYS（经 R90723 0R；C227 100nF 并联在该节点到 GND 作去耦，**不在供电串联路径**） |
| 5 | CLK | SDMMC0_CLK |
| 6 | VSS | GND |
| 7 | DAT0 | SDMMC0_D0 |
| 8 | DAT1 | SDMMC0_D1 |
| 9 | CD | 卡检测电路（R137/R138 等、Q3 MMBT3904M）→ 板级网络 **SDMMC0_DET_L** |

p.13/16 对应的是 **DAT0–D3、CMD、CLK 共 6 条总线信号**；VDD/VSS 是供电与地；卡检测由另一路电路完成。板级网络名是 **SDMMC0_DET_L**（p.16、p.6），p.6 上的 **SDMMC0_DET** 是 U1 的引脚功能名，两者要区分。静态连接表只写“相连”；方向只在 §7 的读取示例里标注（主控驱动 CLK 与 CMD，卡经 CMD 回响应，读数据时卡经 DAT 返回）。分辨率有限的位号图不改变这些连接判断——连接由原理图网络给出，位置由位号图给出。

## 5. 逐项核对摘要（细节与逐条出处见 inventory.json）

| 类别 | 位号 / 部件 | 结论 |
| --- | --- | --- |
| SoC | U1 = RK3566（top） | fitted；核心定位通过；MPN 只到 RK3566 |
| 内存 | U10 LPDDR4 系列，1×32bit（top） | fitted；核心定位通过；MPN unknown |
| microSD 卡槽 | J6 = TFP09-2-12B（bottom） | fitted；核心定位通过；Pin1 unknown |
| microSD 卡 | 用户自备、可移除介质 | external；不是板载器件，positionMm=null；数据在卡里，不在卡槽 |
| 可选 eMMC | U24 = KLM8G1GEAC-B031（8 GB，bottom） | **optional（按 SKU）**；V1.11 图只给出这一料号，其他容量 unknown |
| 电源管理 | U9 = RK817-5（top，PMIC+Codec，4×BUCK+LDO） | fitted；配 Y6 32.768 kHz；另有 U3 = RK860-0 做 VDD_CPU BUCK |
| USB-C 1 | J2 = USB_TYPEC_115H0（top 下缘偏右） | 5 V 供电入口 + USB 2.0 OTG；CC1/CC2 5.1 k 下拉；VBUS→+5V_INPUT→VCC_SYS |
| USB-C 2 | J9 = USB_TYPEC_115H0（top 下缘中） | USB 3.0 HOST；USB3 超高速经 U12 CH482d；U6 ET7301B 做 CC 控制；U11 SY6280AAC 供 VBUS |
| 显示 | J10 = HDMI_MICRO（top 左下） | HDMI 2.0 / CEC，最高 1080p60（brief 印刷 p.4 / p.7） |
| 无线 | U19 = AP6212（top 左侧） | V1.11 专用：SDMMC1 + UART1 + I2S2；Y3=26 MHz；**不是** V1.12 的 BL-M8800DS2 |
| 天线 | 1U1 = OM8751D RF 开关；ANT2 板载天线；J8=CON6 外接座 | 两条路径二选一；V1.111 只是 1U1 的替代料 |
| 摄像头接口 | J7 = FPC-22P-0D5MM（bottom 左缘） | 22-pin、0.5 mm、4-lane MIPI CSI；走 U1P/U1M |
| 扩展排针 | CON1 = 2X20-F-2MM（top 上缘） | 40-pin；Pin1 +3.3 V / Pin2 +5.0 V（docs 表）；物理 Pin1 为 inferred |
| 时钟 | Y1=24 MHz（top）；Y6=32.768 kHz（top）；Y3=26 MHz（bottom） | 均有位号图位置与原理图页；厂家料号 unknown |
| 去耦 | RK3566 组（C1…C14，bottom）；LPDDR4 组（C160…C201，bottom） | 原理图 p.7 / p.14；组无唯一坐标，positionMm=null |
| 片内功能 | U1 内 SDMMC0 主机控制器（4-bit） | on-chip；不是独立位号；position 借 U1 锚点 |
| 未贴装 | R45 / R46（top，NC）；R32/R39 为 0Ω 默认贴装 | R45/R46 = not-fitted；要改 GPIO27/28 为 USB2_HOST2 需移除 R32/R39、焊 R45/R46（硬件接口页） |

补充：V1.11 p.15 同时有 `J4 Maskrom`（页内标 Maskrom，2 脚）——它是 Maskrom 短接点，不是 eMMC，不要把它当作 U24。产品简介的 eMMC 容量 8/16/32/64 GB 属于文档修订 1.12 的现售 SKU 说明；V1.11 原理图只有 KLM8G1GEAC-B031（8 GB）。

## 6. 内存教学卡（U10 / RAM）

> 这张卡讲的是“运行时的内存”，不是存程序的 microSD/eMMC。U10 的具体颗粒 MPN 是 unknown；下面是可由原理图与通用 DRAM 原理支持的教学内容，不引用实测性能。

| 项目 | 教学表述 | 依据 / 限定 |
| --- | --- | --- |
| 是什么、在哪里 | 板载 **LPDDR4 系列 1×32bit 内存**，位号 U10，在正面（top），教学锚点 **(42.94,14.43) mm**。它不是“存储卡”：没有文件系统，也不需要插拔。 | V1.11 p.14、p.8；top SMB p.1；Pin1 文字在 (35.91,6.51) 附近 |
| 用途 | 作为 CPU 的**主存**：正在运行的内核/程序、栈与堆、页缓存、图形缓冲等装在这里；CPU 要执行代码，通常先把代码从 microSD/eMMC 读进内存。 | p.8 U1F DDR PHY 与 p.14 的 LPDDR4_* 网络；p.3 框图 LPDDR4 与 RK3566 双向箭头；这是通用计算机结构说明，不是实测 |
| 读写对象 | **RK3566（CPU/DMA/GPU 等）通过 DDR 控制器 + PHY 读写 U10**；不是“CPU 直接读 microSD”。U10 只挂在这条内存总线上。 | p.8 是 U1F DDR PHY；p.14 是 U10A/U10B 及 LPDDR4_* 引脚；未获取布线证据，不描述实际 PCB 走线形状 |
| 缺失影响 | 无法启动或运行：SoC 没有可寻址主存，固件/OS 无处加载。microSD 或 U24 eMMC 是块存储，**不能替代 RAM**。这是由“唯一内存 = U10”的结构做的推断。 | p.3、p.8、p.14、p.16；没有官方句子直接说“拔掉 U10 会怎样”，故标为 inferred |
| 断电后果 | **易失**：断电后普通 DRAM 的内容丢失（DRAM 需持续刷新）；**复位不保证物理清零**，不能把复位当作安全擦除。microSD 卡与 eMMC 内的非易失内容仍在；只有已经写回存储介质的内容才可预期持久保存，下次启动要重新从它们加载。 | 通用 DRAM 原理（本题未从 Radxa 文档取得“断电内容”原文）；系统和 `free -h` 的查看方法见 Radxa FAQ Q10 |
| 资料出处 | V1.11：p.3 框图、p.8 U1F DDR PHY、p.14 U10A/U10B；top SMB p.1；产品简介印刷 p.3（PDF p.4）§3.1 写 LPDDR4 1/2/4/8GB 选项；FAQ Q10 的 `free -h` 只说明如何查看系统内存，不提供型号 | sources：`sch-v111-p03`, `sch-v111-p08`, `sch-v111-p14`, `top-smb-v111`, `brief-1.12`, `docs-faq` |

一句话回答“为什么卡里已经有系统，还需要 RAM”：**microSD/eMMC 负责把字节长期放在那里；RAM 是 CPU 把要用的一小段搬到身边、以随机访问方式运行的地方。前者断电还在，后者断电就空。**

## 7. 一次 microSD 读取：请求与数据返回（教学示意，不是实测日志）

> 本任务**没有连接实板、没有插卡**；下面是一次 Linux/协议层读取的**示意轨迹**。设备节点名不固定，`mmcblkX` 只是占位；任何字节内容都应以真卡实际读到的为准，这里不伪填。

### 7.1 基础视图：程序请求 → 卡返回数据

1. **先定位卡**：官方 FAQ Q10 建议用 `lsblk` 查看存储设备；Q3 说 microSD 是 ZERO 3 的主要启动方式（eMMC 需要额外模块、USB 存储也可启动）。设备名会因是否带 eMMC、启动顺序而变，不能只看名字猜（**卡槽 / 卡 / 节点是三件事**）。
2. **程序发出逻辑读请求**（下面是演示命令，不照抄节点，也不保证实际驱动走这条精确路径）：

   ```sh
   sudo dd if=/dev/mmcblkX bs=512 count=1 iflag=direct status=none | od -An -tx1 -N16
   ```

   请求含义：从用户指定的 microSD 块设备读 **LBA 0 起 1 个 512 字节块**（`bs=512 count=1`；`iflag=direct` 表示绕过页缓存，直接把这次读取交给块层/设备）。
3. **卡把数据送回来**：主控在 CLK 上给时钟、在 CMD 上发命令；卡在 CMD 上回响应，读数据时在 DAT 线上返回数据块。请求由主控发起，**数据由插在 J6 里的那张卡返回**。

   ```text
   请求：读 microSD 的 LBA 0 起 1 个 512 字节块
   返回：卡状态响应 → DATA[0..511]（内容由卡决定）＋ CRC/尾部
   ```

   `od -An -tx1 -N16` 只是让教学样例能看到返回块的前 16 字节；它来自**卡**的 LBA 0，不是卡槽，也不是从 U10 里“读卡”。读到的 512 B 经控制器进入 U1/RAM 的缓冲，再由内核/程序使用；这正是内存与存储分工的连接点。

### 7.2 进阶视图：CMD17、R1 与假设

- **协议假设**：SDHC/SDXC 卡、已初始化并处于可传输状态、请求的是单个 512 字节块。SDHC/SDXC 的块长固定为 512 字节；SDSC 的块长可由 CMD16 设定，不在本示例的默认范围内。
- 按 SD Physical Layer Simplified Specification v9.00（版本见 `sd-spec-archive`），协议层把单块读命令叫 `CMD17 (READ_SINGLE_BLOCK)`（`sd-spec-9.00`）。主机发 `CMD17` + 块地址（如 LBA 0 → 32 位地址 `0x00000000`），卡回 **R1 卡状态响应**，再返回数据块。
- **R1 不能写成“0x00 = 就绪”**。按 Linux `include/linux/mmc/mmc.h`（`linux-mmc-r1`；其注释说明 native mode 与 SPI 的 R1 位不同）：`R1_READY_FOR_DATA = 1 << 8`（bit 8），`R1_CURRENT_STATE(x) = ((x & 0x1E00) >> 9)`（bits 12:9，`R1_STATE_TRAN = 4` 等）；判断状态要结合 CURRENT_STATE 与 READY_FOR_DATA。本台账不填任何虚构的 R1 位值。
- `dd` 只是用户态演示，**不保证实际驱动发出 CMD17**（Linux 可能因多块/合并 IO 等使用 CMD18 或走别的路径）。这里只说明一次单块读在概念上的请求与返回。

```text
请求： READ_SINGLE_BLOCK，LBA 0，512 B（SDHC/SDXC、已初始化、单块假设）
返回： R1 卡状态响应（此处不伪填位值）
       DATA[0..511] ← 由插入 J6 的那张卡的实际内容决定；本任务不伪造
       CRC/状态尾  ← 由卡与协议给出
```

### 7.3 谁是谁：卡槽 ≠ 卡 ≠ 控制器

| 对象 | 在板上？ | 这次读取中的角色 | 存储/保存的边界 |
| --- | --- | --- | --- |
| **U1 内 SDMMC0 主机控制器** | 是，**片内**功能（U1，top） | 发起读请求；在 CLK 上给时钟；在 CMD 上发命令并读响应；读数据时采样 DAT。传输中可有暂存 FIFO/缓冲 | **不负责持久保存**：FIFO/缓冲只是暂存，不是存储介质 |
| **J6 卡槽（TFP09-2-12B）** | 是，**板载 bottom**，位号 J6；fitted | 机械与电气连接：把 CLK、CMD、DAT0–3 接到卡；pin9 CD 走独立检测电路（Q3 等）→ 板级网络 SDMMC0_DET_L | **不存数据**；没有卡时没有 DATA 返回（卡检测电路报告未插卡） |
| **microSD 卡** | 否，**外接、可移除**；没有固定位置 | 真正的存储介质；接收寻址到它的单块读命令后，在 CMD 上回响应，读数据时在 DAT 上返回 LBA 0 的 512 B | **数据在卡上**；断电后仍保留 |
| U24 eMMC（可选） | 是，bottom；optional | 另一块板载存储，不是这次“microSD 读取”的对象 | 不能与卡槽/卡混淆 |
| U10 LPDDR4 | 是，top | 运行时数据/缓冲所在（经 SoC 的内存接口访问），不是这次读取的“源设备” | 断电丢失；与卡的持久内容不同 |

出处：J6 与 SDMMC0 的连接见 V1.11 p.16 + p.13 + p.6 + p.3；启动/设备查看见 FAQ Q3/Q10；`CMD17`、R1 与 512 字节数据块见 `sd-spec-9.00` 与 `sd-spec-archive`；native SD 的 R1 状态位定义见 `linux-mmc-r1`。本示例不填 R1 位值或数据字节，未做实测。

## 8. 简化定位示意

自绘图见 [locator-map.svg](locator-map.svg)（同图 PNG：[locator-map.png](locator-map.png)）：

![自绘的 ZERO 3W V1.11 正/背面简化定位示意](locator-map.png)

图中 A 面板是正面（top SMB）。**B 面板不是从背面观看的视图**：它把 bottom SMB 的背面器件按 §3.1 的 x 镜像**一次性**投影到正面坐标系的俯视图；两面板共用左上原点、x→右、y→下。B 面板不能再重复镜像；若要直接从背面看，应使用 `x_背 = 65.0145 − x_正` 还原。只画了关键器件的封装框/锚点，完整 24 条在 [inventory.json](inventory.json)。核心锚点：**U1 (28.25,17.30) · U10 (42.94,14.43) · J6 (54.95,14.98) · U24 (16.36,14.79)**。图中也复述了尺寸差、版本冲突与未决项；为避免与 CON1 边框混淆，示意图不再画 Pin 1 标记，Pin 1 证据见 §3.3 与 inventory 的 note。

## 9. 未解决问题 / 缺证（不阻塞本轮，但不能假装已核）

1. **V1.12 strap 冲突（只记录，不阻塞 V1.11）**：版本变更页说 V1.12 改了 R27/R28/R29/R30/R90728，但官方 V1.12 原理图 p.04 仍显示旧值。评审已决定到支持 V1.12 时再核实，本阶段不联系厂商、不拿它改 V1.11。
2. **J6 物理 Pin 1 朝向 unknown（评审已接受）**；CON1 的 Pin 1 只有 DXF 箭头 + 网络交叉的 **inferred**（没有文字 `1`）。U1/U10 的 Pin 1 为 verified。首版不展示引脚级方向，也不提供接线操作指导。**J6 插卡方向仍按 inferred/unknown 保留，待 T03 对照同版机械资料或实物；确认前首版仅抬起卡槽、用逻辑示意讲卡，不做确定性插拔动画。**
3. **RAM 具体料号/容量** unknown：p.14 只有 LPDDR4_200P 符号；LPDDR4 vs LPDDR4X 有文字冲突；产品简介只给 1/2/4/8GB 的 SKU 范围。
4. **时钟/晶振的具体厂家料号** unknown（只知 Y1=24 MHz、Y6=32.768 kHz、Y3=26 MHz_12PF）；eMMC 8GB 以外的 V1.11 容量料号 unknown。
5. **制造公差**（外形、孔直径、位置）未给；只能报告 CAD 间 0.0145 mm / 0.02 mm 的差，不能当规格。
6. **STEP 许可未确认**，且是单 `PRODUCT`、21 个无名实体、无逐位号拆分 → 不分发 STEP 原件，不给它当定位依据；未来如需要 3D，按 [ARCHITECTURE](../../../docs/ARCHITECTURE.md) 用自建几何，先查许可。
7. **无实板验证**：本次未接实物，也未用真实 microSD 读取日志；microSD 读取是协议级教学示意，不是实测。用户实板 PCB 版次仍未确认——本台账只代表 V1.11 文档，不代表任意在售板。
8. 官方接口总览图和 Product Brief 是文档修订 1.12 的现售内容；本台账只把它们用于正背面/公称尺寸/通用接口说明，精确位置与功能以 V1.11 文件为准。
9. **后续阶段（本轮未执行）**：T02 的数据层需提供结构化 `boardFrame`（公称尺寸、坐标基准、来源、正背变换、坐标精度；未知保留 null/unknown），不要把板名或 24 个 ID 固化成引擎分支；J6 的插卡方向和真实外壳尺寸等未核实项留到 T03 或后续补证。本 T01 目录只保留板专用校验器，不承担 T02 的通用 schema/引擎。

## 10. 自测（执行记录）

在仓库根目录、Node v24.16.0 下运行：

```sh
node boards/radxa-zero-3w/v1.11/validate.mjs
node boards/radxa-zero-3w/v1.11/negative-cases.mjs
```

正向校验（退出码 0）实际输出：

```text
PASS json: sources.json (31 items) and inventory.json (24 items) parsed
PASS source ids: 31 unique, required fields present
PASS module ids: 24 unique, required fields present
PASS source references: 99 refs, all resolve to sources.json
PASS positions: 21 inside 0..65.001648 x 0..30.005528 mm; 3 null (external/decoupling groups)
PASS core positions + identity: rk3566=U1/top, lpddr4=U10/top, microsd-slot=J6/bottom (non-null, matching placement + V1.11 schematic)
PASS coverage: 24/24 required ids present
T01 validation: PASS (0 errors)
```

负向回归（退出码 0 表示 7 个被故意改坏的数据副本全部被校验器拒绝；每个副本的校验器退出码为 1）实际输出：

```text
PASS baseline validator: exit 0
PASS negative duplicate-sourceIds: exit 1; expected nonzero with "duplicate sourceId"
  FAIL item microsd-slot: duplicate sourceId sch-v111-p16
PASS negative core-wrong-side: exit 1; expected nonzero with "side must be top"
  FAIL core rk3566: side must be top (got bottom)
PASS negative core-wrong-refdes: exit 1; expected nonzero with "refdes must be U10"
  FAIL core lpddr4: refdes must be U10 (got J6)
PASS negative position-out-of-board: exit 1; expected nonzero with "is outside"
  FAIL item lpddr4: position (100, 30) is outside 65.001648 x 30.005528 mm
PASS negative missing-source-reference: exit 1; expected nonzero with "unknown sourceId sch-v111-does-not-exist"
  FAIL item microsd-slot: unknown sourceId sch-v111-does-not-exist
PASS negative core-missing-placement-source: exit 1; expected nonzero with "missing bottom-side placement source bottom-smb-v111"
  FAIL core microsd-slot: missing bottom-side placement source bottom-smb-v111
PASS negative core-missing-v111-schematic-source: exit 1; expected nonzero with "missing a V1.11 schematic source"
  FAIL core microsd-slot: missing a V1.11 schematic source
T01 negative cases: PASS (7/7 rejected; baseline exit 0)
```

自检内容包括：JSON 可解析；每个 source 的必需字段和 ID 唯一；每个 inventory 的必需字段、ID 唯一；`sourceIds` 非空且**同一模块内不可重复同一来源**；每个引用可解析；非空坐标在 DXF 板框内；三处核心项满足 refdes/side（U1/top、U10/top、J6/bottom）、包含对应板面的定位图来源与 V1.11 原理图来源、非空坐标且 `verified`；24 类要求的覆盖 id 均在。负例脚本在系统临时目录为每个用例创建独立副本（原始数据不被修改），分别复现重复 sourceId、核心换面、核心错位号、越界坐标、未知来源、缺板面定位图、缺 V1.11 原理图七种错误。通用 schema/validator 与 boardFrame 留 T02，本目录的校验器是 V1.11 板专用。未运行前端构建/浏览器测试：本轮没有前端产物可测，也不应装前端依赖。
