import type {
  AppState,
  BoardEntry,
  InventoryItem,
  KnowledgeCard,
  Lesson,
  RevisionData,
  SourceRecord,
  VariantOption,
} from "./types";
import {
  canGoNext,
  canGoPrevious,
  getActiveStep,
  getLesson,
  getListedItems,
  getPrimaryItems,
  getSelectedItem,
  getSelectedNode,
  getVariantOption,
} from "./state";
import { escapeXml as esc, renderBoardSvg } from "./boardSvg";
import { isItemListed } from "./validate";
import {
  guideSuppressesSelection,
  type BeginnerSession,
} from "./beginner";
import {
  renderBeginnerDock,
  renderBeginnerOverlay,
  renderBeginnerPanel,
  guideStageHeading,
  renderSearchOverlay,
  renderWelcomeOverlay,
} from "./beginnerRender";

export type Overlay =
  | { type: "sources"; id: string }
  | { type: "all" }
  | { type: "catalog" }
  | { type: "detail" }
  | { type: "welcome"; screen?: "home" | "future" }
  | { type: "beginner" }
  | { type: "search" };

export interface RenderContext {
  board: BoardEntry;
  data: RevisionData;
  state: AppState;
  webglAvailable?: boolean;
  threeError?: string | null;
  beginner?: BeginnerSession | null;
}

const KIND_LABELS: Record<string, string> = {
  soc: "主控 SoC",
  memory: "板载内存",
  "storage-slot": "存储卡槽",
  "storage-media": "外接介质",
  "storage-chip": "板载存储",
  pmic: "电源管理",
  "buck-regulator": "电源管理",
  "usb-c-port": "USB-C 接口",
  "display-port": "显示接口",
  "wireless-module": "无线模块",
  antenna: "天线",
  "antenna-connector": "天线座",
  "rf-switch": "射频开关",
  "camera-connector": "摄像头接口",
  "gpio-header": "扩展排针",
  clock: "时钟",
  decoupling: "去耦电容",
  "on-chip-controller": "片内功能",
  "resistor-footprint": "预留配置电阻",
};

const POPULATION_LABELS: Record<string, string> = {
  fitted: "已装配",
  optional: "按配置选装",
  "not-fitted": "未贴装（NC）",
  external: "外接介质",
  "on-chip": "片内功能",
  unknown: "装联未知",
};

const STATUS_LABELS: Record<string, string> = {
  verified: "已核",
  inferred: "推断",
  unknown: "未知",
};

const SIDE_LABELS: Record<string, string> = {
  top: "正面",
  bottom: "背面",
  external: "外接",
  unknown: "面未知",
};

function sideLabel(side: string): string {
  return SIDE_LABELS[side] ?? "面未知";
}

function kindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

function partLabel(part: string): string {
  return part === "unknown" ? "unknown（文档未给出具体料号）" : part;
}

function sourcePageSummary(item: InventoryItem, sources: SourceRecord[]): string {
  const byId = new Map(sources.map((source) => [source.id, source]));
  const pages = item.sourceIds
    .map((id) => byId.get(id))
    .filter((source): source is SourceRecord => Boolean(source))
    .filter((source) => source.id.startsWith("sch-v111-p"))
    .map((source) => source.locator.match(/p\.(\d+)/)?.[1])
    .filter((page): page is string => Boolean(page));
  const unique = [...new Set(pages)];
  return unique.length > 0
    ? `原理图 p.${unique.join("/")}`
    : `${item.sourceIds.length} 条来源`;
}

function renderBrandMark(): string {
  return `<span class="brand-mark" aria-hidden="true">
    <svg viewBox="0 0 40 40" width="44" height="44" role="presentation">
      <defs><linearGradient id="brand-gradient" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff7454"/><stop offset="1" stop-color="#f24a30"/></linearGradient></defs>
      <rect x="1" y="1" width="38" height="38" rx="10" fill="url(#brand-gradient)"/>
      <path d="M10 15.5 20 10l10 5.5L20 21z M10 20.5 20 26l10-5.5 M10 25.5 20 31l10-5.5" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
    </svg>
  </span>`;
}

function renderCatalogList(ctx: RenderContext): string {
  const { board, data, state } = ctx;
  const primary = getPrimaryItems(data, state);
  return `<ul class="catalog-list" role="list">
    ${primary
      .map((item) => {
        const node = data.scene.nodes.find((entry) => entry.id === item.id);
        const active = state.selection === item.id;
        return `<li><button class="catalog-item${active ? " is-active" : ""}" type="button" data-action="select" data-id="${esc(item.id)}" aria-pressed="${active}"${active ? ' aria-current="true"' : ""}>
          <span class="catalog-ref">${esc(item.refdes ?? "·")}</span>
          <span class="catalog-name">${esc(node?.catalogLabel ?? item.name)}</span>
        </button></li>`;
      })
      .join("")}
  </ul>`;
}

function renderVariantToggle(ctx: RenderContext): string {
  const { data, state } = ctx;
  const config = data.revision.variantConfig;
  const option = getVariantOption(data, state.variant);
  return `<label class="variant-toggle">
    <input type="checkbox" data-action="toggle-variant" aria-label="${esc(config.label)}：${esc(option.label)}" ${option.enabled ? "checked" : ""}>
    <span class="toggle-track" aria-hidden="true"><span class="toggle-knob"></span></span>
    <span class="variant-copy"><span class="variant-title">${esc(config.label)}</span><span class="variant-value">${esc(option.label)}</span></span>
  </label>`;
}

function renderCatalogPanel(ctx: RenderContext): string {
  const { data, state } = ctx;
  const listed = getListedItems(data, state);
  return `<aside class="catalog-panel card" aria-label="模块目录">
    <div class="catalog-head">
      <h2>模块目录</h2>
    </div>
    ${renderCatalogList(ctx)}
    <div class="catalog-foot">
      <p class="catalog-foot-label">其他器件与功能组</p>
      <button class="all-modules-link" type="button" data-action="open-all">查看全部 <strong>${listed.length}</strong> 项 <span aria-hidden="true">→</span></button>
      <div class="config-divider"></div>
      ${renderVariantToggle(ctx)}
    </div>
  </aside>`;
}

function renderRoles(card: KnowledgeCard): string {
  if (!card.roles || card.roles.length === 0) return "";
  return `<div class="role-strip" aria-label="角色边界">
    <p class="role-heading">角色边界</p>
    <div class="role-pills">${card.roles
      .map(
        (role) =>
          `<span class="role-pill"><strong>${esc(role.label)}</strong><span>${esc(role.note)}</span></span>`,
      )
      .join("")}</div>
  </div>`;
}

function renderKnowledgeDetails(card: KnowledgeCard): string {
  const blocks = card.blocks
    .map(
      (block) => `<section class="knowledge-block" data-block="${esc(block.key)}">
        <h4>${esc(block.label)}</h4>
        <p class="kb-plain">${esc(block.plain)}</p>
        <p class="kb-tech"><span class="kb-tag">工程细节</span>${esc(block.technical)}</p>
      </section>`,
    )
    .join("");
  return `<details class="engineering">
    <summary><span>工程细节</span><span class="summary-hint">用途 · 缺失影响 · 输入输出 · 协作对象</span></summary>
    <div class="engineering-body">
      ${renderRoles(card)}
      ${blocks}
      <p class="evidence-inline"><strong>证据</strong>${esc(card.evidence)}</p>
    </div>
  </details>`;
}

function renderKnownItem(item: InventoryItem): string {
  return `<div class="known-flags" aria-label="台账状态">
      <span class="flag">${esc(STATUS_LABELS[item.status] ?? item.status)}</span>
      <span class="flag">${esc(POPULATION_LABELS[item.population] ?? item.population)}</span>
      <span class="flag flag-quiet">${esc(kindLabel(item.kind))}</span>
    </div>
    <div class="known-facts">
      <div><span>位号</span><strong>${esc(item.refdes ?? "外接介质")}</strong></div>
      <div><span>型号</span><strong>${esc(partLabel(item.part))}</strong></div>
      <div><span>板面</span><strong>${esc(sideLabel(item.side))}</strong></div>
      <div><span>教学锚点</span><strong>${item.positionMm ? `${item.positionMm.x.toFixed(2)}, ${item.positionMm.y.toFixed(2)} mm` : "无板载坐标"}</strong></div>
    </div>
    <p class="known-note-label">已知内容</p>
    <p class="known-note">${esc(item.note)}</p>
    ${item.positionMm === null ? `<p class="known-limit">没有固定板载锚点：只在目录中作说明，不在地图上渲染位置。教学内容仍按已核来源展示。</p>` : ""}`;
}

function renderActionRow(ctx: RenderContext): string {
  const { data, state } = ctx;
  const lesson = getLesson(data, state.lesson);
  const prevDisabled = !canGoPrevious(state, data);
  const prev = `<button class="btn btn-prev" type="button" data-action="prev-step" ${prevDisabled ? "disabled" : ""} aria-label="上一步（回看）"><span aria-hidden="true">←</span> 上一步</button>`;
  let next = "";
  if (state.mode === "lesson") {
    if (canGoNext(state, data)) {
      const nextLabel = lesson.steps[state.t + 1].label;
      next = `<button class="btn btn-next" type="button" data-action="next-step">下一步 ${esc(nextLabel)} <span aria-hidden="true">→</span></button>`;
    } else {
      next = `<button class="btn btn-next" type="button" disabled>已到最后一步</button>`;
    }
  } else {
    next = `<button class="btn btn-next" type="button" data-action="start-lesson">从首课开始 <span aria-hidden="true">→</span></button>`;
  }
  return `<div class="action-row">${prev}${next}</div>`;
}

function renderDetail(ctx: RenderContext): string {
  const { data, state } = ctx;
  const item = getSelectedItem(data, state);
  const card = data.cards.find((entry) => entry.id === item.id) ?? null;
  const family = card?.family ?? kindLabel(item.kind);
  const badge = item.refdes ?? "外接";
  const title = card?.title ?? item.name;
  const lead = card?.lead ?? "";
  const showQuestion = Boolean(card?.question);
  const question = card?.question ?? "";

  return `<div class="detail-scroll">
      <div class="detail-top">
        <div class="detail-meta">
          <span class="ref-badge">${esc(badge)}</span>
          <span class="detail-family">${esc(sideLabel(item.side))} / ${esc(family)}</span>
          ${item.part === "unknown" ? '<span class="unknown-chip" title="来源未给出具体料号">型号未知</span>' : ""}
        </div>
      </div>
      <h2 class="detail-title">${esc(title)}</h2>
      ${showQuestion ? `<p class="detail-question">${esc(question)}</p>` : ""}
      ${lead ? `<p class="detail-lead">${esc(lead)}</p>` : ""}
      ${card ? `<div class="poweroff-block">
        <h3>${esc(card.powerOffTitle)}</h3>
        <p>${esc(card.powerOff)}</p>
      </div>${renderKnowledgeDetails(card)}` : renderKnownItem(item)}
    </div>
    <div class="detail-footer">
      <button class="evidence-button" type="button" data-action="open-sources" aria-label="查看依据：${esc(title)}">
        <span class="evidence-label"><span class="evidence-glyph" aria-hidden="true">▤</span>查看依据</span>
        <span class="evidence-meta">${esc(sourcePageSummary(item, data.sources))} <span aria-hidden="true">→</span></span>
      </button>
      ${renderActionRow(ctx)}
    </div>`;
}

function renderDetailPanel(ctx: RenderContext): string {
  return `<aside class="detail-panel card" aria-label="器件讲解">${renderDetail(ctx)}</aside>`;
}

function renderStage(ctx: RenderContext): string {
  const { data, state } = ctx;
  const rev = data.revision;
  const sideText = state.side === "top" ? "正面" : "背面";
  const smallCount = data.scene.smallParts?.length ?? 0;
  const can3d = ctx.webglAvailable !== false && !ctx.threeError;
  const show3d = state.view === "3d" && can3d;
  const suppressSelection = Boolean(
    ctx.beginner && data.beginner && guideSuppressesSelection(ctx.beginner, data.beginner),
  );
  const beginnerHideLabels = Boolean(
    !show3d && ctx.beginner && !ctx.beginner.showRefdes,
  );
  const guideHeading = ctx.beginner ? guideStageHeading(ctx) : "";
  const guideStageNote = guideHeading
    ? `当前中文角色：${guideHeading}`
    : ctx.beginner &&
        data.beginner &&
        ctx.beginner.quizIndex >= data.beginner.quiz.prompts.length
      ? "导览完成，可回看或继续读卡"
      : suppressSelection
        ? "先读题；选中器件后才会高亮"
        : "看这一站的文字";
  const viewButton = (view: "3d" | "2d", label: string) =>
    `<button type="button" data-action="set-view" data-view="${view}" aria-pressed="${state.view === view}"${view === "3d" && !can3d ? " disabled" : ""}>${label}</button>`;
  const board =
    show3d
      ? `<div class="board-wrap stage-3d-slot" data-stage3d-slot><div class="stage3d-loading" role="status">正在准备三维视图…</div></div>`
      : `<div class="board-wrap ${state.side === "bottom" ? "is-back-view" : "is-front-view"}${suppressSelection ? " guide-suppress-selection" : ""}${beginnerHideLabels ? " beginner-hide-labels" : ""}">${renderBoardSvg(data, state).svg}</div>`;
  const fallbackNote = !can3d
    ? `<p class="stage-fallback-note" role="status">${esc(ctx.threeError ?? "当前浏览器不支持 WebGL2，已显示二维图解。")}</p>`
    : "";
  return `<section class="stage" aria-label="板卡定位图">
    <div class="stage-toolbar">
      <div class="view-toggle" role="group" aria-label="视图模式">
        ${viewButton("3d", "三维视图")}${viewButton("2d", "二维图解")}
      </div>
      <div class="side-toggle" role="group" aria-label="选择板面">
        <button type="button" data-action="set-side" data-side="top" aria-pressed="${state.side === "top"}">正面</button>
        <button type="button" data-action="set-side" data-side="bottom" aria-pressed="${state.side === "bottom"}">背面</button>
      </div>
    </div>
    ${board}
    ${show3d ? `<div class="stage3d-meta">
      <p class="stage3d-hint">拖动旋转 · 滚轮 / 双指缩放 · 点大件拆开 · 悬停小件看位号</p>
      <div class="stage3d-actions">
        <button type="button" class="stage3d-action" data-action="reset-view">复位视角</button>
        <button type="button" class="stage3d-action stage3d-return" data-action="return-lift" ${state.liftedId ? "" : "disabled"}>回装</button>
      </div>
    </div>` : ""}
    ${ctx.beginner ? `<div class="stage-guide-options">
      <span class="stage-guide-current"><span aria-hidden="true">●</span> ${esc(guideStageNote)}</span>
      <button type="button" class="stage3d-action guide-refdes-toggle" data-action="toggle-refdes" aria-pressed="${ctx.beginner.showRefdes}">${ctx.beginner.showRefdes ? "隐藏位号" : "显示位号"}</button>
    </div>` : ""}
    ${data.beginner && !ctx.beginner ? `<button class="stage-guide-entry" type="button" data-action="open-welcome">
      <span class="stage-guide-entry-mark" aria-hidden="true">?</span>
      <span class="stage-guide-entry-copy"><strong>第一次看板？</strong><span>先认大件，再看小件 · 零基础导览</span></span>
      <span class="stage-guide-entry-arrow" aria-hidden="true">→</span>
    </button>` : ""}
    ${fallbackNote}
    <p class="stage-caption">${show3d ? `器件位号与小件锚点来自 ${esc(rev.label)} 位号图；三维外形、材质、高度与走线纹理为教学示意` : `二维图解只标主要模块；三维视图还显示位号图中 ${smallCount > 0 ? `${smallCount} 个 R/C/L 等小件` : "R/C/L 等小件"}`}</p>
    <p class="sr-only" aria-live="polite">当前显示：${sideText} · ${show3d ? "三维视图" : "二维图解"}${state.mode === "lesson" ? ` · 读取过程第 ${state.t + 1} 步` : " · 自由探索"}</p>
  </section>`;
}

function renderLessonDock(ctx: RenderContext): string {
  const { data, state } = ctx;
  const lesson = getLesson(data, state.lesson);
  const activeIndex = state.mode === "lesson" ? state.t : -1;
  const activeStep = getActiveStep(data, state);
  const caption =
    state.mode === "lesson" && activeStep
      ? activeStep.body
      : "自由探索：点击板上器件或目录继续阅读；点击任一读取环节回到首课。";
  const progress =
    state.mode === "lesson"
      ? `简化读取 / 第 ${state.t + 1} 步 · 共 ${lesson.steps.length} 步`
      : "自由探索 / 点击任一环节回到首课";
  const progressFraction =
    state.mode === "lesson" && lesson.steps.length > 1
      ? `${((state.t / (lesson.steps.length - 1)) * 100).toFixed(1)}%`
      : "0%";
  const steps = lesson.steps
    .map((step, index) => {
      const isCurrent = index === activeIndex;
      const isDone = activeIndex >= 0 && index < activeIndex;
      return `<li class="step${isCurrent ? " is-current" : ""}${isDone ? " is-done" : ""}">
        <button type="button" class="step-button" data-action="goto-step" data-step="${index}" aria-current="${isCurrent ? "step" : "false"}" aria-label="第 ${index + 1} 步：${esc(step.label)}">
          <span class="step-dot" aria-hidden="true">${index + 1}</span>
          <span class="step-label">${esc(step.label)}</span>
        </button>
      </li>`;
    })
    .join("");
  const prevDisabled = !canGoPrevious(state, data);
  const nextDisabled = !canGoNext(state, data);
  return `<section class="lesson-dock card" aria-labelledby="lesson-title">
    <div class="lesson-summary">
      <h2 id="lesson-title">${esc(lesson.title)}</h2>
      <p class="lesson-progress">${esc(progress)}</p>
      <p class="lesson-premise">前提：${esc(lesson.assumptions.join(" · "))}</p>
    </div>
    <div class="lesson-main">
      <div class="lesson-steps-row">
        <ol class="stepper" aria-label="读取过程步骤" style="--stepper-progress:${progressFraction}">${steps}</ol>
        <div class="dock-nav" aria-label="步骤导航">
          <button type="button" class="dock-nav-button" data-action="prev-step" aria-label="上一步（回看）" ${prevDisabled ? "disabled" : ""}>←</button>
          <button type="button" class="dock-nav-button" data-action="next-step" aria-label="下一步" ${nextDisabled ? "disabled" : ""}>→</button>
        </div>
      </div>
      <p class="lesson-caption" aria-live="polite">${esc(caption)}<span class="logic-chip">逻辑示意</span></p>
    </div>
  </section>`;
}

export function renderApp(ctx: RenderContext): string {
  const { board, data, state } = ctx;
  const rev = data.revision;
  const listed = getListedItems(data, state);
  const beginner = ctx.beginner ?? null;
  return `<div class="app-shell" data-mode="${esc(state.mode)}" data-side="${esc(state.side)}" data-view="${esc(state.view)}"${beginner ? ' data-guide="true"' : ""}>
    <header class="topbar">
      <div class="brand">
        ${renderBrandMark()}
        <div class="brand-copy"><span class="brand-name">BOARD ANATOMY</span><span class="brand-sub">开发板拆解实验室</span></div>
      </div>
      <span class="topbar-rule" aria-hidden="true"></span>
      <div class="board-heading">
        <h1 class="board-title">${esc(board.name)}</h1>
        <span class="version-pill">${esc(rev.label)}</span>
      </div>
      <div class="topbar-end">
        <span class="doc-label">${esc(rev.displayLabel)} · ${esc(rev.notice)}</span>
        <button class="lookup-button" type="button" data-action="open-search" title="按位号、型号、中文或别名查器件和术语"><span aria-hidden="true">⌕</span> 查位号 / 术语</button>
        <button class="reset-button" type="button" data-action="reset" title="复位到首次打开状态">复位</button>
      </div>
    </header>
    <main class="workspace">
      ${renderCatalogPanel(ctx)}
      ${renderStage(ctx)}
      ${beginner ? renderBeginnerPanel(ctx) : renderDetailPanel(ctx)}
    </main>
    <div class="mobile-actions" aria-label="移动端面板">
      <button class="mobile-action-button" type="button" data-action="open-catalog"><span aria-hidden="true">☰</span> 模块目录 <span class="mobile-count">${getPrimaryItemsCount(ctx)}</span></button>
      <button class="mobile-action-button is-primary" type="button" data-action="open-detail">查看讲解 <span aria-hidden="true">→</span></button>
    </div>
    ${beginner ? renderBeginnerDock(ctx) : renderLessonDock(ctx)}
    <p class="sr-only" id="app-status" aria-live="polite"></p>
    <span class="sr-only" data-derived-count>${listed.length}</span>
  </div>`;
}

function getPrimaryItemsCount(ctx: RenderContext): number {
  return getPrimaryItems(ctx.data, ctx.state).length;
}

function renderOverlayHeader(kicker: string, title: string): string {
  return `<header class="overlay-header">
    <p class="kicker">${esc(kicker)}</p>
    <h2 id="overlay-title">${esc(title)}</h2>
    <button class="dialog-close" type="button" data-action="close-overlay" aria-label="关闭面板（Esc）"><span aria-hidden="true">×</span></button>
  </header>`;
}

function renderSourcesOverlay(ctx: RenderContext, id: string): string {
  const { data } = ctx;
  const item = data.inventory.find((entry) => entry.id === id) ?? getSelectedItem(data, ctx.state);
  const byId = new Map(data.sources.map((source) => [source.id, source]));
  const sources = item.sourceIds
    .map((sourceId) => byId.get(sourceId))
    .filter((source): source is SourceRecord => Boolean(source));
  return `<div class="overlay-sheet sources-sheet" role="document">
    ${renderOverlayHeader("查看依据 / 证据台账", `${item.name}`)}
    <div class="overlay-body">
      <div class="evidence-summary">
        <div><span>位号 / 介质</span><strong>${esc(item.refdes ?? "外接介质")}</strong></div>
        <div><span>型号</span><strong>${esc(partLabel(item.part))}</strong></div>
        <div><span>状态</span><strong>${esc(STATUS_LABELS[item.status] ?? item.status)}</strong></div>
        <div><span>装联</span><strong>${esc(POPULATION_LABELS[item.population] ?? item.population)}</strong></div>
      </div>
      <p class="overlay-note">以下为 <code>sources.json</code> 里的来源，按台账引用顺序列出；链接均为外部官方或规范页面，新标签打开。未知项保持 unknown。</p>
      <ol class="sources-list">${sources
        .map(
          (source, index) => `<li class="source-item">
            <div class="source-index" aria-hidden="true">${String(index + 1).padStart(2, "0")}</div>
            <div class="source-copy">
              <h3>${esc(source.title)} <span class="external-mark" aria-hidden="true">↗</span></h3>
              <p class="source-revision">${esc(source.revision)}</p>
              <p class="source-locator">${esc(source.locator)}</p>
              <p class="source-rights">${esc(source.rights)}</p>
              <a class="source-link" href="${esc(source.url)}" target="_blank" rel="noopener noreferrer" aria-label="打开来源：${esc(source.title)}">打开来源</a>
            </div>
          </li>`,
        )
        .join("")}</ol>
    </div>
  </div>`;
}

function renderAllModulesOverlay(ctx: RenderContext): string {
  const { data, state } = ctx;
  const listed = getListedItems(data, state);
  const option = getVariantOption(data, state.variant);
  const rows = listed
    .map((item) => {
      const pos = item.positionMm
        ? `${item.positionMm.x.toFixed(2)}, ${item.positionMm.y.toFixed(2)} mm`
        : "无板载坐标";
      const base = `<span class="module-main"><strong>${esc(item.name)}</strong><span>${esc(item.refdes ?? "外接")} · ${esc(sideLabel(item.side))} · ${esc(POPULATION_LABELS[item.population] ?? item.population)} · ${esc(pos)}</span></span>`;
      if (item.positionMm === null) {
        return `<li class="module-row is-list-only" data-module-id="${esc(item.id)}">
          ${base}
          <p class="module-note">${esc(item.note)}</p>
        </li>`;
      }
      const active = state.selection === item.id;
      return `<li><button class="module-row${active ? " is-active" : ""}" type="button" data-action="select" data-id="${esc(item.id)}" aria-pressed="${active}">
        ${base}
        <span class="module-row-arrow" aria-hidden="true">→</span>
      </button></li>`;
    })
    .join("");
  return `<div class="overlay-sheet all-sheet" role="document">
    ${renderOverlayHeader("全部模块 / 由当前清单派生", `全部模块 · ${listed.length} 项`)}
    <div class="overlay-body">
      <p class="overlay-note">当前配置：${esc(data.revision.variantConfig.label)} · ${esc(option.label)}。数量从当前配置下的 inventory 派生，不写死；无坐标项只列说明，不渲染地图位置。关闭选装配置时，对应器件不显示。</p>
      <ul class="module-list">${rows}</ul>
    </div>
  </div>`;
}

function renderCatalogOverlay(ctx: RenderContext): string {
  const { data, state } = ctx;
  const listed = getListedItems(data, state);
  return `<div class="overlay-sheet catalog-sheet" role="document">
    ${renderOverlayHeader("模块目录 / 移动抽屉", "选择要了解的模块")}
    <div class="overlay-body">
      ${renderCatalogList(ctx)}
      <div class="catalog-foot overlay-catalog-foot">
        <button class="all-modules-link" type="button" data-action="open-all">查看全部 <strong>${listed.length}</strong> 项 <span aria-hidden="true">→</span></button>
        <div class="config-divider"></div>
        ${renderVariantToggle(ctx)}
      </div>
    </div>
  </div>`;
}

function renderDetailOverlay(ctx: RenderContext): string {
  const { data, state } = ctx;
  const step = getActiveStep(data, state);
  const lesson = getLesson(data, state.lesson);
  const stepBanner = step
    ? `<section class="drawer-step" data-step-id="${esc(step.id)}" aria-label="当前读取步骤">
        <div class="drawer-step-kicker">
          <span>读取过程 · 第 ${step.index} 步 / 共 ${lesson.steps.length} 步</span>
          <span class="logic-chip">简化 · 逻辑示意</span>
        </div>
        <h3 class="drawer-step-title">${esc(step.title)}</h3>
        <p class="drawer-step-body">${esc(step.body)}</p>
      </section>`
    : "";
  return `<div class="overlay-sheet detail-sheet" role="document">
    <div class="sheet-handle" aria-hidden="true"></div>
    <button class="dialog-close" type="button" data-action="close-overlay" aria-label="关闭讲解（Esc）"><span aria-hidden="true">×</span></button>
    <div class="detail-drawer-body detail-panel">${stepBanner}${renderDetail(ctx)}</div>
  </div>`;
}

export function renderOverlay(overlay: Overlay, ctx: RenderContext): string {
  switch (overlay.type) {
    case "sources":
      return renderSourcesOverlay(ctx, overlay.id);
    case "all":
      return renderAllModulesOverlay(ctx);
    case "catalog":
      return renderCatalogOverlay(ctx);
    case "detail":
      return renderDetailOverlay(ctx);
    case "welcome":
      return renderWelcomeOverlay(ctx, overlay.screen ?? "home");
    case "beginner":
      return renderBeginnerOverlay(ctx);
    case "search":
      return renderSearchOverlay(ctx);
  }
}

export function overlayLabel(overlay: Overlay, ctx: RenderContext): string {
  switch (overlay.type) {
    case "sources": {
      const item = ctx.data.inventory.find((entry) => entry.id === overlay.id);
      return `${item?.name ?? "器件"} · 查看依据`;
    }
    case "all":
      return `全部模块 · ${getListedItems(ctx.data, ctx.state).length} 项`;
    case "catalog":
      return "模块目录";
    case "detail":
      return "器件讲解";
    case "welcome":
      return overlay.screen === "future" ? "学画一块板 · 路线预览" : "第一次看板 · 入门入口";
    case "beginner":
      return "第一次看板 · 零基础导览";
    case "search":
      return "查位号与术语";
  }
}

export function itemsAvailable(
  item: InventoryItem,
  data: RevisionData,
  state: AppState,
): boolean {
  return isItemListed(item, data.revision.variantConfig, state.variant);
}
