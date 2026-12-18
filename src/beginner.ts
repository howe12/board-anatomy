import type {
  BeginnerGuideFile,
  BeginnerQuizPrompt,
  BeginnerRoleFact,
  BeginnerStepId,
} from "./types";

export const BEGINNER_STEP_IDS: readonly BeginnerStepId[] = [
  "scene",
  "card-slot",
  "requester",
  "runtime",
  "small-parts",
  "quiz",
] as const;

export const BEGINNER_STEPS: Record<
  BeginnerStepId,
  { navLabel: string; shortLabel: string }
> = {
  scene: { navLabel: "先看照片从哪来", shortLabel: "照片" },
  "card-slot": { navLabel: "卡和卡槽", shortLabel: "卡槽" },
  requester: { navLabel: "谁在读", shortLabel: "主控" },
  runtime: { navLabel: "先放内存", shortLabel: "内存" },
  "small-parts": { navLabel: "小件 C/R", shortLabel: "小件" },
  quiz: { navLabel: "认一认", shortLabel: "练习" },
};

export interface BeginnerSession {
  /** 0..5, matching BEGINNER_STEP_IDS. */
  stepIndex: number;
  /** -1 = the "打开照片" button has not been pressed yet. */
  roleIndex: number;
  cardSlotSeen: boolean;
  requesterCorrect: boolean;
  runtimeCorrect: boolean;
  requesterAttempt: string | null;
  runtimeAttempt: string | null;
  smallPicks: { capacitor: string | null; resistor: string | null };
  quizIndex: number;
  quizSelected: string | null;
  quizStarted: boolean;
  quizSkipped: boolean;
  showRefdes: boolean;
  termId: string | null;
}

export function createBeginnerSession(): BeginnerSession {
  return {
    stepIndex: 0,
    roleIndex: -1,
    cardSlotSeen: false,
    requesterCorrect: false,
    runtimeCorrect: false,
    requesterAttempt: null,
    runtimeAttempt: null,
    smallPicks: { capacitor: null, resistor: null },
    quizIndex: 0,
    quizSelected: null,
    quizStarted: false,
    quizSkipped: false,
    showRefdes: false,
    termId: null,
  };
}

export function beginnerStepId(session: BeginnerSession): BeginnerStepId {
  return BEGINNER_STEP_IDS[Math.max(0, Math.min(session.stepIndex, 5))];
}

export function guideRoleAt(
  session: BeginnerSession,
  guide: BeginnerGuideFile,
): BeginnerRoleFact | null {
  return session.roleIndex >= 0 ? guide.roles[session.roleIndex] ?? null : null;
}

export function guideQuizPrompt(
  session: BeginnerSession,
  guide: BeginnerGuideFile,
): BeginnerQuizPrompt | null {
  return guide.quiz.prompts[session.quizIndex] ?? null;
}

/**
 * During the quiz no earlier selection should look like an answer until a
 * wrong option definitely points at a physical part. A "card" (external
 * medium) has no board-local highlight; the card glyph in the guide is the
 * highlighted object instead.
 */
export function guideSuppressesSelection(
  session: BeginnerSession,
  guide: BeginnerGuideFile,
): boolean {
  if (beginnerStepId(session) !== "quiz") return false;
  const selected = session.quizSelected
    ? guide.quiz.targets.find((target) => target.id === session.quizSelected)
    : null;
  return !selected || selected.focusId === null;
}

export function isBeginnerQuizComplete(
  session: BeginnerSession,
  guide: BeginnerGuideFile,
): boolean {
  return session.quizIndex >= guide.quiz.prompts.length;
}

export function isBeginnerStepComplete(
  session: BeginnerSession,
  guide: BeginnerGuideFile,
): boolean {
  switch (beginnerStepId(session)) {
    case "scene":
      return session.roleIndex >= guide.roles.length - 1;
    case "card-slot":
      return session.cardSlotSeen;
    case "requester":
      return session.requesterCorrect;
    case "runtime":
      return session.runtimeCorrect;
    case "small-parts":
      return Boolean(session.smallPicks.capacitor && session.smallPicks.resistor);
    case "quiz":
      return isBeginnerQuizComplete(session, guide);
  }
}

export function canBeginnerAdvance(
  session: BeginnerSession,
  guide: BeginnerGuideFile,
): boolean {
  const step = beginnerStepId(session);
  if (step === "scene") {
    // Within the overview this moves to the next role first. Only the last
    // role is also "the step is complete".
    return session.roleIndex >= 0;
  }
  if (step === "quiz") {
    return (
      !isBeginnerQuizComplete(session, guide) &&
      session.quizSelected === guideQuizPrompt(session, guide)?.answerId
    );
  }
  return isBeginnerStepComplete(session, guide);
}

function enterStep(
  session: BeginnerSession,
  guide: BeginnerGuideFile,
  stepIndex: number,
): BeginnerSession {
  let next = { ...session, stepIndex, termId: null };
  if (stepIndex === 5 && !next.quizStarted) {
    next = {
      ...next,
      quizStarted: true,
      quizIndex: 0,
      quizSelected: null,
      quizSkipped: false,
    };
  }
  void guide;
  return next;
}

export function advanceBeginnerSession(
  session: BeginnerSession,
  guide: BeginnerGuideFile,
): BeginnerSession {
  const step = beginnerStepId(session);
  if (step === "scene") {
    if (session.roleIndex < 0) return session;
    if (session.roleIndex < guide.roles.length - 1) {
      return { ...session, roleIndex: session.roleIndex + 1, termId: null };
    }
    return enterStep(session, guide, 1);
  }
  if (step === "quiz") {
    if (!canBeginnerAdvance(session, guide)) return session;
    return { ...session, quizIndex: session.quizIndex + 1, quizSelected: null };
  }
  if (!isBeginnerStepComplete(session, guide)) return session;
  return enterStep(session, guide, session.stepIndex + 1);
}

export function previousBeginnerSession(
  session: BeginnerSession,
  guide: BeginnerGuideFile,
): BeginnerSession {
  const step = beginnerStepId(session);
  if (step === "scene") {
    if (session.roleIndex > 0) {
      return { ...session, roleIndex: session.roleIndex - 1, termId: null };
    }
    if (session.roleIndex === 0) {
      return { ...session, roleIndex: -1, termId: null };
    }
    return session;
  }
  if (step === "quiz") {
    if (session.quizIndex > 0) {
      return {
        ...session,
        quizIndex: Math.min(session.quizIndex - 1, guide.quiz.prompts.length - 1),
        quizSelected: null,
        quizSkipped: false,
        termId: null,
      };
    }
    return enterStep(session, guide, 4);
  }
  return enterStep(session, guide, session.stepIndex - 1);
}

export function skipBeginnerStep(
  session: BeginnerSession,
  guide: BeginnerGuideFile,
): BeginnerSession {
  const step = beginnerStepId(session);
  if (step === "quiz") {
    return {
      ...session,
      quizIndex: guide.quiz.prompts.length,
      quizSelected: null,
      quizSkipped: true,
      quizStarted: true,
      termId: null,
    };
  }
  if (step === "scene") return enterStep(session, guide, 1);
  return enterStep(session, guide, session.stepIndex + 1);
}

export function normalizeLookupQuery(value: string): string {
  return value.toLocaleLowerCase().replace(/\s+/g, " ").trim();
}

export interface GlossaryTerm {
  id: string;
  label: string;
  chinese: string;
  aliases: string[];
  plain: string;
  example: string;
  confused: string;
}

/**
 * Generic teaching vocabulary. Actual board facts never live here: examples
 * use deliberately made-up components such as R1 / 1 kΩ / 0603.
 */
export const BEGINNER_TERMS: readonly GlossaryTerm[] = [
  {
    id: "prefix-u",
    label: "U",
    chinese: "芯片 / 模组位号前缀",
    aliases: ["芯片", "模组"],
    plain: "U 开头的编号通常用于芯片、集成电路或模组。",
    example: "示例：U1 可以是某工程里的第一颗芯片，U2 可以是另一颗。",
    confused: "U 只提示类别；是不是主控、存储或电源，要看它的角色和资料。",
  },
  {
    id: "prefix-j",
    label: "J / CON",
    chinese: "连接器 / 接口位号前缀",
    aliases: ["J", "CON", "连接器", "接口"],
    plain: "J 或 CON 开头通常表示连接器、插座、排针这类接口。",
    example: "示例：J6 可以是某个卡槽的位号，CON1 可以是排针的位号。",
    confused: "连接器负责接通信号或供电；它通常不是存储介质，也不负责计算。",
  },
  {
    id: "prefix-r",
    label: "R",
    chinese: "电阻位号前缀",
    aliases: ["电阻", "电阻器"],
    plain: "R 开头通常表示电阻。电阻可以限流、分压，或把信号保持在一个确定状态。",
    example: "示例：R1 是一个电阻的位号；1 不是它的阻值。",
    confused: "位号的数字只是编号，不是欧姆数。用途要看两端接到哪里。",
  },
  {
    id: "prefix-c",
    label: "C",
    chinese: "电容位号前缀",
    aliases: ["电容", "电容器"],
    plain: "C 开头通常表示电容。常见用途有去耦、滤波、储能和信号耦合。",
    example: "示例：C1 是一个电容的位号；1 不是它的容值。",
    confused: "“电容”是类别，不等于任意一颗都在同一个电路里起同样作用。",
  },
  {
    id: "prefix-l",
    label: "L",
    chinese: "电感位号前缀",
    aliases: ["电感", "电感器"],
    plain: "L 开头通常表示电感。电感利用磁场储能，常见于滤波和开关电源。",
    example: "示例：L1 是一个电感位号，具体感值要另查资料。",
    confused: "L 不是 LED，也不是“线”的通用缩写；要结合后缀与图纸判断。",
  },
  {
    id: "prefix-q",
    label: "Q",
    chinese: "晶体管位号前缀",
    aliases: ["晶体管", "三极管", "MOS管"],
    plain: "Q 开头常用来标记晶体管（如三极管或场效应管），可作开关或放大。",
    example: "示例：Q1 可以是一颗晶体管，三个引脚接在不同网络上。",
    confused: "Q 表示类别，不是具体型号；仅凭位号不能判断开关用途。",
  },
  {
    id: "prefix-d",
    label: "D",
    chinese: "二极管位号前缀",
    aliases: ["二极管"],
    plain: "D 开头通常表示二极管。二极管让电流主要朝一个方向通过。",
    example: "示例：D1 是一颗二极管位号，型号与极性要看封装和图纸。",
    confused: "发光二极管常用 LED 标记；有极性的器件不要把方向猜反。",
  },
  {
    id: "led",
    label: "LED",
    chinese: "发光二极管",
    aliases: ["发光二极管"],
    plain: "LED 是能发光的二极管，常用来指示电源或状态。",
    example: "示例：LED1 可以是指示灯位号，串联电阻决定它的电流。",
    confused: "LED 不是存储或主控；它的亮不代表程序已经运行成功。",
  },
  {
    id: "prefix-y",
    label: "Y",
    chinese: "时钟器件位号前缀",
    aliases: ["晶振", "时钟器件", "振荡器"],
    plain: "Y 常用来标记晶振/时钟器件，为芯片提供基准频率。",
    example: "示例：Y1 可以是 24 MHz 的晶振位号（这里只是通用示例）。",
    confused: "晶振的频率是参数，不是位号数字；一颗芯片也可能需要多个时钟。",
  },
  {
    id: "prefix-fb",
    label: "FB",
    chinese: "磁珠位号前缀",
    aliases: ["磁珠", "铁氧体磁珠"],
    plain: "FB 常表示铁氧体磁珠，用来抑制高频噪声或隔离电源/信号。",
    example: "示例：FB1 可以是某个电源入口的磁珠位号。",
    confused: "磁珠不是保险丝，也不是普通电阻；具体用途要看电路。",
  },
  {
    id: "refdes",
    label: "位号",
    chinese: "位号（图纸编号）",
    aliases: ["designator", "reference", "编号"],
    plain: "这张图给一个零件起的编号，用来在图纸、实物和物料表之间找到同一个对象。",
    example: "示例：U1 是主控在这张图上的位号；换一张图，同一型号可能叫 U3。",
    confused: "位号不是型号，也不是参数。R137 不表示 137 Ω。",
  },
  {
    id: "model",
    label: "型号",
    chinese: "器件型号 / 料号",
    aliases: ["part number", "器件型号", "料号"],
    plain: "厂家给器件起的型号或料号，用来确定具体规格与数据表。",
    example: "示例：RK3566 是型号；U1 是它在这张图上的位号。",
    confused: "型号不是角色；同型号芯片可以在不同产品里做不同工作。",
  },
  {
    id: "role",
    label: "角色",
    chinese: "在这张板里负责什么",
    aliases: ["作用", "功能定位"],
    plain: "用一句白话说明这个器件在这块板上承担的任务。",
    example: "示例：U1 的型号是 RK3566，它的角色是主控。",
    confused: "角色、型号、位号是三回事；不要用角色替代另外两者。",
  },
  {
    id: "soc",
    label: "SoC",
    chinese: "片上系统",
    aliases: ["片上系统", "系统级芯片"],
    plain: "把多个功能（例如处理器和控制器）集成在一颗芯片里。",
    example: "示例：主控 U1 是一颗 SoC，内部包含 CPU 和读卡控制器等。",
    confused: "SoC 描述集成方式，不是某个具体型号；RK3566 才是型号。",
  },
  {
    id: "cpu",
    label: "CPU",
    chinese: "中央处理器",
    aliases: ["中央处理器", "处理器"],
    plain: "执行指令、处理数据的单元。",
    example: "示例：U1 主控里包含 CPU，CPU 不是板上的另一颗独立小芯片。",
    confused: "CPU 是功能单元的称呼，不等同于整个主控 SoC。",
  },
  {
    id: "ram",
    label: "RAM",
    chinese: "运行内存",
    aliases: ["运行内存", "内存"],
    plain: "系统运行时临时存放正在用的数据；普通 RAM 断电后内容会丢失。",
    example: "示例：U10 是运行内存（LPDDR4），工作时的数据暂存在这里。",
    confused: "RAM 不是长期存储，也不是 microSD 卡或 eMMC。",
  },
  {
    id: "lddr",
    label: "LPDDR4",
    chinese: "低功耗内存技术规格",
    aliases: ["LPDDR4X"],
    plain: "一种内存技术规格；它说明内存类型，不等于具体厂家料号。",
    example: "示例：U10 是 LPDDR4 运行内存，具体颗粒型号可能未知。",
    confused: "LPDDR4 是规格，RAM 是类别，U10 是位号；三者不能混着说。",
  },
  {
    id: "microsd",
    label: "microSD",
    chinese: "可插拔的小型存储卡",
    aliases: ["TF", "TF卡", "TF 卡", "microSD卡", "存储卡"],
    plain: "一种可插拔的存储卡，把文件保存在卡里的闪存中。",
    example: "示例：把一张 microSD 卡插进卡槽后，系统才可能读到卡里的文件。",
    confused: "卡是外接存储介质；卡槽是板上的连接器，两者都不等于内存。",
  },
  {
    id: "emmc",
    label: "eMMC",
    chinese: "板载嵌入式存储",
    aliases: ["板载存储", "嵌入式存储"],
    plain: "直接焊在板上的存储器件，不需要插卡。",
    example: "示例：示例板可能用一颗 eMMC 存启动镜像；它是存储，不是运行内存。",
    confused: "eMMC 和 microSD 都是存储，但封装、接口与是否可拆不同。",
  },
  {
    id: "pcb",
    label: "PCB",
    chinese: "印制电路板",
    aliases: ["印制电路板", "电路板"],
    plain: "承载元器件、焊盘和导电铜线的板子，本身不运行程序。",
    example: "示例：ZERO 3W 的 PCB 有黑色芯片、绿色阻焊和金属接口。",
    confused: "PCB 是板，不是芯片；板上的装饰走线也不等于可制造布线证据。",
  },
  {
    id: "gnd",
    label: "GND",
    chinese: "地 / 参考零电位",
    aliases: ["地", "接地", "地线"],
    plain: "电路的参考电位，通常也是电流回路回到的地方。",
    example: "示例：电容的一端可以接 GND，另一端接电源或信号。",
    confused: "GND 不是“没有电”；它只是电路选定的参考点。",
  },
  {
    id: "pin",
    label: "引脚",
    chinese: "器件露出的电气接点",
    aliases: ["管脚", "pin"],
    plain: "器件上用于连接电路的一个接点，常编号为 Pin 1、Pin 2……",
    example: "示例：一颗芯片的多个引脚分别接电源、地、时钟或信号。",
    confused: "引脚编号不是位号；同一网络的多个引脚可以连在一起。",
  },
  {
    id: "net",
    label: "网络",
    chinese: "电气连接的网络名",
    aliases: ["net", "网络名"],
    plain: "同一网络名表示这些引脚在电气上应连在一起。",
    example: "示例：两个器件上同样的 GND 网络名通常表示它们都接地。",
    confused: "网络名是电路连接名，不是 Wi-Fi 或互联网。",
  },
  {
    id: "pad",
    label: "焊盘",
    chinese: "PCB 上供焊接的金属区域",
    aliases: ["pad"],
    plain: "PCB 上露铜、镀层或开窗的焊接位置，与器件引脚一一对应。",
    example: "示例：一个电阻的两端各有一个焊盘，通过铜线接到电路。",
    confused: "焊盘不是引脚本身；焊盘在板上，引脚在器件上。",
  },
  {
    id: "package",
    label: "封装",
    chinese: "器件外形、焊盘与安装尺寸",
    aliases: ["package", "footprint"],
    plain: "器件的外形和安装尺寸；在 PCB 上也指对应焊盘的图形。",
    example: "示例：同一个功能可以用不同封装；焊接前要核对引脚与极性。",
    confused: "封装不是位号也不是型号；同型号可能有不同封装。",
  },
  {
    id: "decoupling",
    label: "去耦",
    chinese: "就近稳住电源的常见做法",
    aliases: ["去耦电容", "旁路电容"],
    plain: "在芯片供电脚附近放电容，短时间补电流并减小电压波动。",
    example: "示例：去耦电容常紧靠芯片的电源引脚放置，多颗分散在不同位置。",
    confused: "去耦电容不串在电源主路径中；缺一颗的实际影响要看具体电路。",
  },
  {
    id: "resistance",
    label: "阻值",
    chinese: "电阻的大小",
    aliases: ["电阻值"],
    plain: "电阻对电流阻碍的大小，单位是欧姆（Ω）。",
    example: "示例：R1 是位号，1 kΩ 是阻值，0603 是封装——三者要分开读。",
    confused: "位号中的数字不是阻值；R137 不表示 137 Ω。",
  },
  {
    id: "schematic",
    label: "原理图",
    chinese: "用符号表示电气连接的图纸",
    aliases: ["schematic", "电路图"],
    plain: "原理图用符号和网络名说明器件引脚怎样相连；它不直接表示板上的距离。",
    example: "示例：原理图上的线表示同一网络连接，PCB 上还要看实际走线。",
    confused: "原理图不是 PCB 外形图，也不是元器件的 3D 外观。",
  },
  {
    id: "smd",
    label: "贴片",
    chinese: "表面贴装器件",
    aliases: ["SMD", "表面贴装"],
    plain: "直接焊在 PCB 表面的小器件，不需要引脚穿过板子的孔。",
    example: "示例：许多 R/C 小件都是贴片封装，体积小、靠焊盘固定。",
    confused: "贴片不是一种功能；它只说明安装方式。",
  },
];

export const BEGINNER_TERM_BY_ID = new Map(
  BEGINNER_TERMS.map((term) => [term.id, term]),
);

export interface NamingExample {
  id: string;
  label: string;
  title: string;
  explanation: string;
}

export const BEGINNER_NAMING_EXAMPLES: readonly NamingExample[] = [
  {
    id: "refdes",
    label: "R1",
    title: "位号",
    explanation: "这张设计里的编号，用来找到同一个零件；数字通常只是编号。",
  },
  {
    id: "value",
    label: "1 kΩ",
    title: "阻值",
    explanation: "电阻的大小；1 kΩ = 1000 Ω。它要和位号分开读。",
  },
  {
    id: "package",
    label: "0603（英制）",
    title: "封装",
    explanation: "焊盘与器件外形的尺寸代号；办物料时还要核对厂家规格。",
  },
] as const;

export interface RoutePreview {
  id: string;
  code: string;
  title: string;
  summary: string;
}

export const BEGINNER_ROUTE_PREVIEWS: readonly RoutePreview[] = [
  {
    id: "t04",
    code: "T04 · 下一步",
    title: "整板如何协作",
    summary: "从通电到看到照片：供电、时钟、启动、运行与读取。还要会画可逆时间轴和断电对照（未上线）。",
  },
  {
    id: "t04a",
    code: "T04A · 之后",
    title: "同一器件在图纸和板上",
    summary: "用 J6 把板上位置、原理图符号、PCB 封装和物料清单联系起来，读懂检测与数据两条路（未上线）。",
  },
  {
    id: "t04b",
    code: "T04B · 实作",
    title: "嘉立创 EDA 第一块指示灯板",
    summary: "跟着步骤画一块独立的低压 LED 练习板，核对选型、封装、DRC 与制板文件（未上线）。",
  },
] as const;

/** IDs used by inline “点词” buttons in the guide renderer. */
export const GUIDE_INLINE_TERM_IDS: readonly string[] = [
  "refdes",
  "model",
  "role",
  "soc",
  "cpu",
  "ram",
  "lddr",
  "microsd",
  "decoupling",
  "package",
  "resistance",
];

/** Local “what each assistant line answers” copy for the active beginner session. */
export function guideFocusHelp(
  session: BeginnerSession,
  guide: BeginnerGuideFile,
): { label: string; text: string } {
  const step = beginnerStepId(session);
  if (step === "scene") {
    return {
      label: "总览",
      text:
        session.roleIndex < 0
          ? "先打开卡里的一张照片。之后一次只看一个角色。"
          : "一次只看一个角色；总览会一直留在这里。",
    };
  }
  if (step === "requester" && session.requesterCorrect) {
    return { label: "主控内部", text: guide.socInternal.map((part) => part.label).join(" + ") };
  }
  if (step === "runtime" && session.runtimeCorrect) {
    return {
      label: "断电对照",
      text: guide.steps.runtime.powerOff ?? "断电后运行内存的临时副本丢失，卡上的文件仍在。",
    };
  }
  return { label: "当前", text: guide.steps[step].lead };
}
