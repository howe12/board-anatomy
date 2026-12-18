import { escapeXml as esc } from "./boardSvg";
import type { RenderContext } from "./render";
import {
  BEGINNER_NAMING_EXAMPLES,
  BEGINNER_ROUTE_PREVIEWS,
  BEGINNER_STEPS,
  BEGINNER_STEP_IDS,
  BEGINNER_TERM_BY_ID,
  BEGINNER_TERMS,
  beginnerStepId,
  canBeginnerAdvance,
  guideQuizPrompt,
  guideRoleAt,
  guideSuppressesSelection,
  isBeginnerQuizComplete,
  isBeginnerStepComplete,
  normalizeLookupQuery,
  type BeginnerSession,
  type GlossaryTerm,
} from "./beginner";
import { getListedItems } from "./state";
import { isItemListed } from "./validate";
import type {
  BeginnerGuideFile,
  BeginnerRoleFact,
  BeginnerSmallPartSample,
  InventoryItem,
  SceneSmallPart,
  SmallPartKind,
} from "./types";

const SMALL_KIND_LABEL: Record<SmallPartKind, string> = {
  resistor: "电阻",
  capacitor: "电容",
  inductor: "电感",
  diode: "二极管",
  transistor: "晶体管",
  ferriteBead: "磁珠",
  led: "发光二极管",
  crystal: "晶振",
  ic: "小芯片",
  connector: "连接器",
  antenna: "印刷天线",
};

const SMALL_KIND_TERM: Record<SmallPartKind, string> = {
  resistor: "prefix-r",
  capacitor: "prefix-c",
  inductor: "prefix-l",
  diode: "prefix-d",
  transistor: "prefix-q",
  ferriteBead: "prefix-fb",
  led: "led",
  crystal: "prefix-y",
  ic: "prefix-u",
  connector: "prefix-j",
  antenna: "pcb",
};

function sideLabel(side: "top" | "bottom" | "external" | "unknown"): string {
  return side === "top" ? "正面" : side === "bottom" ? "背面" : side === "external" ? "外接" : "未知";
}

function renderTermCard(ctx: RenderContext): string {
  const termId = ctx.beginner?.termId;
  const term = termId ? BEGINNER_TERM_BY_ID.get(termId) : undefined;
  if (!term) return "";
  return `<aside class="term-card" role="note" aria-label="术语解释：${esc(term.label)}">
    <div class="term-card-head">
      <span class="term-card-kicker">点词解释</span>
      <button type="button" class="term-close" data-action="close-term">关闭，回到原句</button>
    </div>
    <h3>${esc(term.label)} <span>${esc(term.chinese)}</span></h3>
    <p>${esc(term.plain)}</p>
    <dl>
      <div><dt>例子</dt><dd>${esc(term.example)}</dd></div>
      <div><dt>别混淆</dt><dd>${esc(term.confused)}</dd></div>
    </dl>
  </aside>`;
}

function termLink(ctx: RenderContext, id: string, label?: string): string {
  const term = BEGINNER_TERM_BY_ID.get(id);
  if (!term) return esc(label ?? id);
  const expanded = ctx.beginner?.termId === id ? "true" : "false";
  return `<button type="button" class="term-link" data-action="open-term" data-term="${esc(id)}" aria-expanded="${expanded}">${esc(label ?? term.label)}</button>`;
}

function renderSourceEvidence(ctx: RenderContext, ids: string[]): string {
  const byId = new Map(ctx.data.sources.map((source) => [source.id, source]));
  const rows = ids
    .map((id) => byId.get(id))
    .filter((source): source is NonNullable<typeof source> => Boolean(source));
  if (rows.length === 0) return "";
  return `<details class="guide-evidence">
    <summary>这一站的依据 · ${rows.length} 条来源</summary>
    <ul>${rows
      .map(
        (source) =>
          `<li><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.title)}</a><span>${esc(source.locator)}</span></li>`,
      )
      .join("")}</ul>
  </details>`;
}

function renderDeepDive(step: { deep?: string }): string {
  if (!step.deep) return "";
  return `<details class="guide-more">
    <summary>再看深一点：工程信息</summary>
    <p>${esc(step.deep)}</p>
  </details>`;
}

function renderOptionalDeviceNote(ctx: RenderContext): string {
  const optional = ctx.data.inventory.filter((item) => item.population === "optional");
  if (optional.length === 0) return "";
  return optional
    .map((item) => {
      const listed = isItemListed(
        item,
        ctx.data.revision.variantConfig,
        ctx.state.variant,
      );
      const stateText = listed
        ? "本配置已选装：它是板载存储，不是运行内存。"
        : "本配置未选装：不把它当作实装器件，引导里也不会把它当成已装芯片。";
      return `<p class="guide-variant-note"><b>可选 eMMC · ${esc(item.refdes ?? "eMMC")}</b><span>${esc(stateText)}</span></p>`;
    })
    .join("");
}

function renderSuccess(title: string | undefined, text: string | undefined): string {
  if (!title && !text) return "";
  return `<section class="guide-success" aria-live="polite">
    ${title ? `<h3>${esc(title)}</h3>` : ""}
    ${text ? `<p>${esc(text)}</p>` : ""}
  </section>`;
}

function renderWordHints(ctx: RenderContext, stepId: ReturnType<typeof beginnerStepId>): string {
  if (stepId === "scene") {
    return `<p class="guide-word-hints"><span>点词解释：</span>${termLink(ctx, "refdes")} 是图纸编号，${termLink(ctx, "model")} 是具体型号，${termLink(ctx, "role")} 是它在这块板上的任务。</p>`;
  }
  if (stepId === "card-slot") {
    return `<p class="guide-word-hints"><span>点词解释：</span>${termLink(ctx, "microsd")} 是可插拔的存储卡；卡槽是连接器。</p>`;
  }
  if (stepId === "requester") {
    return `<p class="guide-word-hints"><span>点词解释：</span>${termLink(ctx, "soc")}、${termLink(ctx, "cpu")}、${termLink(ctx, "ram")} 各说的是什么？</p>`;
  }
  if (stepId === "runtime") {
    return `<p class="guide-word-hints"><span>点词解释：</span>${termLink(ctx, "ram")} 是运行内存；${termLink(ctx, "lddr")} 是内存技术规格。</p>`;
  }
  if (stepId === "small-parts") {
    return `<p class="guide-word-hints"><span>点词解释：</span>${termLink(ctx, "decoupling")}、${termLink(ctx, "resistance")}、${termLink(ctx, "package")} 怎么用手边的词理解？</p>`;
  }
  return "";
}

function renderNamingGuide(ctx: RenderContext): string {
  return `<details class="guide-naming">
    <summary>读名字：U1 · RK3566 · 主控；R1 / 1 kΩ / 0603</summary>
    <div class="guide-naming-body">
      <p>看见「主控 U1 · RK3566」时，可以从右往左读：${termLink(ctx, "role", "主控")}是职责，${termLink(ctx, "model", "RK3566")}是型号，${termLink(ctx, "refdes", "U1")}是这张图上的位号。换一张图，同一型号可能叫 U3。</p>
      <p>位号里的数字通常只是编号：<strong>R137 的 137 不是 137 Ω</strong>。阻值要查原理图、BOM 或数据表。</p>
      <div class="naming-examples" aria-label="独立的命名示例">
        ${BEGINNER_NAMING_EXAMPLES.map(
          (example) =>
            `<div class="naming-example"><span>${esc(example.title)}</span><strong>${esc(example.label)}</strong><p>${esc(example.explanation)}</p></div>`,
        ).join("")}
      </div>
      <p class="guide-small-note">R1、1 kΩ、0603 是通用例子，不是实板数值。</p>
    </div>
  </details>`;
}

function itemForRole(ctx: RenderContext, role: BeginnerRoleFact): InventoryItem | undefined {
  return ctx.data.inventory.find((item) => item.id === role.focusId);
}

function catalogLabelFor(ctx: RenderContext, item: InventoryItem): string {
  return (
    ctx.data.scene.nodes.find((node) => node.id === item.id)?.catalogLabel ?? item.name
  );
}

function roleChoiceLabel(ctx: RenderContext, role: BeginnerRoleFact): string {
  const item = itemForRole(ctx, role);
  return `${item?.refdes ?? role.focusId} ${item ? catalogLabelFor(ctx, item) : role.label}`.trim();
}

function renderSmallCardIcon(): string {
  return `<span class="small-card-icon" aria-hidden="true"><svg viewBox="0 0 76 100" role="img"><path d="M12 8h38l14 14v70H12z" fill="#eef7f2" stroke="currentColor" stroke-width="3"/><path d="M50 8v14h14" fill="none" stroke="currentColor" stroke-width="3"/><rect x="23" y="38" width="30" height="6" rx="3" fill="currentColor" opacity=".55"/><rect x="23" y="52" width="22" height="6" rx="3" fill="currentColor" opacity=".35"/><rect x="23" y="66" width="26" height="6" rx="3" fill="currentColor" opacity=".22"/></svg><span>外接存储卡<br>（图标示意）</span></span>`;
}

function renderRoleOptions(
  ctx: RenderContext,
  guide: BeginnerGuideFile,
  session: BeginnerSession,
  step: "requester" | "runtime",
): string {
  const attempt = step === "requester" ? session.requesterAttempt : session.runtimeAttempt;
  const answerId = guide.steps[step].answerFocusId;
  return `<div class="guide-answer-grid" role="group" aria-label="选择对应角色">
    ${guide.roles
      .map((role) => {
        const item = itemForRole(ctx, role);
        const classes = ["guide-answer-option"];
        if (attempt === role.focusId) classes.push("is-attempt");
        if (attempt === role.focusId && role.focusId !== answerId) classes.push("is-wrong");
        return `<button type="button" class="${classes.join(" ")}" data-action="guide-answer" data-id="${esc(role.focusId)}" aria-pressed="${attempt === role.focusId}">
          <span class="guide-option-ref">${esc(item?.refdes ?? role.focusId)}</span>
          <span><strong>${esc(item ? catalogLabelFor(ctx, item) : role.label)}</strong><small>${esc(item?.name ?? role.label)}</small></span>
        </button>`;
      })
      .join("")}
  </div>`;
}

function renderSocDiagram(ctx: RenderContext, guide: BeginnerGuideFile): string {
  return `<figure class="soc-diagram" aria-label="U1 主控内部功能示意">
    <div class="soc-chip-outline">
      <p class="soc-chip-label">U1 主控 <span>SoC · 片内功能逻辑示意</span></p>
      <div class="soc-chip-parts">${guide.socInternal
        .map((part) => {
          const label =
            part.id === "cpu" ? termLink(ctx, "cpu", part.label) : esc(part.label);
          return `<div class="soc-chip-part"><strong>${label}</strong><span>${esc(part.text)}</span></div>`;
        })
        .join("")}</div>
    </div>
    <figcaption>片内功能是逻辑示意，不能当作独立焊接的芯片拆下。</figcaption>
  </figure>`;
}

function renderSceneStep(
  ctx: RenderContext,
  guide: BeginnerGuideFile,
  session: BeginnerSession,
): string {
  const step = guide.steps.scene;
  if (session.roleIndex < 0) {
    return `<button class="btn btn-primary guide-main-action" type="button" data-action="guide-start-scene">${esc(step.actionLabel ?? "打开卡里的一张照片")} <span aria-hidden="true">→</span></button>
      <ol class="guide-role-roadmap" aria-label="接下来会依次看到的五个角色">
        ${guide.roles.map((role, index) => `<li><span>${String(index + 1).padStart(2, "0")}</span>${esc(role.label)}</li>`).join("")}
      </ol>
      <p class="guide-small-note">不需要先背缩写。一次只看一个角色；总览会一直留在下面。</p>
      <p class="guide-disclaimer">${esc(guide.disclaimer)}</p>`;
  }
  const role = guideRoleAt(session, guide);
  if (!role) return "";
  return `<ol class="guide-role-strip" aria-label="五个角色，一次只看一个">
      ${guide.roles
        .map(
          (entry, index) =>
            `<li><button type="button" class="guide-role-pill${index === session.roleIndex ? " is-current" : ""}" data-action="guide-role" data-role-index="${index}" aria-pressed="${index === session.roleIndex}">${esc(entry.label)}</button></li>`,
        )
        .join("")}
    </ol>
    <section class="guide-role-card" aria-live="polite">
      <p class="guide-role-count">第 ${session.roleIndex + 1} / ${guide.roles.length} 个角色</p>
      <h3>${esc(role.label)}</h3>
      <p>${esc(role.body)}</p>
      ${renderSourceEvidence(ctx, role.sourceIds)}
    </section>`;
}

function renderSmallPartFacts(
  ctx: RenderContext,
  guide: BeginnerGuideFile,
  part: SceneSmallPart,
): { category: string; purpose: string; evidence: string; sourceIds: string[]; level: string } {
  const sample = guide.smallPartSamples.find((entry) => entry.refdes === part.refdes);
  const kindLabel = SMALL_KIND_LABEL[part.kind];
  if (sample) {
    return {
      category: sample.categoryLabel,
      purpose: sample.commonPurpose,
      evidence: sample.evidence,
      sourceIds: sample.sourceIds,
      level: sample.evidenceLevel,
    };
  }
  const term = BEGINNER_TERM_BY_ID.get(SMALL_KIND_TERM[part.kind]);
  return {
    category: kindLabel,
    purpose: term?.plain ?? `${kindLabel}的常见用途要结合具体电路看。`,
    evidence: `${kindLabel}的常见用途，本位号功能待核实。位号图能确认 ${part.refdes} 的位置与类别；阻值/容值、连接和用途未在现有核实资料中确认。`,
    sourceIds: [`${part.side}-smb-v111`],
    level: "category-only",
  };
}

function renderSmallPick(
  ctx: RenderContext,
  guide: BeginnerGuideFile,
  kind: "capacitor" | "resistor",
  pickedRefdes: string | null,
): string {
  const kindLabel = kind === "capacitor" ? "C · 电容" : "R · 电阻";
  const sample = guide.smallPartSamples.find((entry) => entry.kind === kind);
  const parts = ctx.data.scene.smallParts ?? [];
  const part = pickedRefdes ? parts.find((entry) => entry.refdes === pickedRefdes) : undefined;
  const sampleLabel = sample ? `${sample.refdes} · ${sample.categoryLabel}` : null;
  const button = sample
    ? `<button type="button" class="guide-small-sample" data-action="guide-pick-small" data-kind="${kind}" data-refdes="${esc(sample.refdes)}">从文字选：${esc(sampleLabel ?? sample.refdes)}</button>`
    : "";
  if (!part) {
    const canClick3d =
      ctx.state.view === "3d" && ctx.webglAvailable !== false && !ctx.threeError;
    const emptyPrompt = canClick3d
      ? `点三维板上的一个 ${kind === "capacitor" ? "C 电容" : "R 电阻"}，或者从文字里选：`
      : `当前是二维/文本模式，从文字目录选一个 ${kind === "capacitor" ? "C 电容" : "R 电阻"}：`;
    return `<section class="small-pick" data-small-kind="${kind}" aria-label="${kindLabel}">
      <div class="small-pick-head"><span class="small-pick-kind">${kindLabel}</span><span class="small-pick-status">还没选</span></div>
      <p class="small-pick-empty">${emptyPrompt}</p>
      ${button}
    </section>`;
  }
  const facts = renderSmallPartFacts(ctx, guide, part);
  const evidenceTag =
    facts.level === "verified"
      ? "有进一步证据"
      : "只有类别证据 · 本位号功能待核实";
  return `<section class="small-pick is-picked" data-small-kind="${kind}" aria-label="${kindLabel}">
    <div class="small-pick-head"><span class="small-pick-kind">${kindLabel}</span><span class="small-pick-status">已找到</span></div>
    <article class="small-pick-card" data-small-refdes="${esc(part.refdes)}">
      <p class="small-pick-category"><span>先看类别</span><strong>${esc(facts.category)}</strong><em>${esc(evidenceTag)}</em></p>
      <dl>
        <div><dt>常见用途</dt><dd>${esc(facts.purpose)}</dd></div>
        <div><dt>证据</dt><dd>${esc(facts.evidence)}</dd></div>
      </dl>
      <p class="small-pick-refdes"><span>位号</span><strong>${esc(part.refdes)}</strong><span>${sideLabel(part.side)}</span><span>${esc(kindLabel)}</span></p>
      ${renderSourceEvidence(ctx, facts.sourceIds)}
    </article>
    ${button}
  </section>`;
}

function renderSmallPartsStep(
  ctx: RenderContext,
  guide: BeginnerGuideFile,
  session: BeginnerSession,
): string {
  const both = Boolean(session.smallPicks.capacitor && session.smallPicks.resistor);
  const need =
    both
      ? ""
      : `<p class="guide-small-note">还差：${[
          session.smallPicks.capacitor ? null : "一个电容 C",
          session.smallPicks.resistor ? null : "一个电阻 R",
        ]
          .filter(Boolean)
          .join("、")}。点错类别不会改变选择；再找一个就行。</p>`;
  return `<div class="small-pick-grid">
      ${renderSmallPick(ctx, guide, "capacitor", session.smallPicks.capacitor)}
      ${renderSmallPick(ctx, guide, "resistor", session.smallPicks.resistor)}
    </div>
    ${need}
    <div class="guide-small-lessons">
      <details class="guide-more"><summary>为什么需要很多颗这种小件？</summary><p>${esc(guide.smallPartCopy.whyMany)}</p></details>
      <details class="guide-more"><summary>少一颗会怎样？</summary><p>${esc(guide.smallPartCopy.missingOne)}</p></details>
    </div>`;
}

function renderQuizStep(
  ctx: RenderContext,
  guide: BeginnerGuideFile,
  session: BeginnerSession,
): string {
  if (isBeginnerQuizComplete(session, guide)) {
    const mapping = guide.quiz.prompts
      .map((prompt) => {
        const target = guide.quiz.targets.find((entry) => entry.id === prompt.answerId);
        return `<li><span>${esc(prompt.prompt)}</span><strong>${esc(target?.label ?? prompt.answerId)}</strong></li>`;
      })
      .join("");
    return `<section class="guide-complete" aria-live="polite">
      <p class="guide-complete-kicker">导览完成</p>
      <h3>${session.quizSkipped ? "你跳过了练习，可以回看再来一次" : "四个角色都配对成功了"}</h3>
      <ul class="guide-complete-mapping">${mapping}</ul>
      <p>记住：卡保存文件，卡槽负责连接，主控负责计算和读卡，运行内存临时存放。断电后运行内存里的临时副本会消失；已经保存在卡上的文件仍在。</p>
      <div class="guide-complete-actions">
        <button type="button" class="btn btn-primary" data-action="guide-continue-lesson">进入已有五步读卡 <span aria-hidden="true">→</span></button>
        <button type="button" class="btn btn-ghost" data-action="guide-restart">回看导览</button>
      </div>
    </section>`;
  }
  const prompt = guideQuizPrompt(session, guide);
  if (!prompt) return "";
  const selected = session.quizSelected;
  const wrong = selected !== null && selected !== prompt.answerId;
  const correct = selected === prompt.answerId;
  const wrongText = wrong ? prompt.wrong?.[selected] ?? "这不是它负责的角色，再试一次。" : "";
  const selectedTarget = guide.quiz.targets.find((target) => target.id === selected);
  const options = guide.quiz.targets
    .map((target) => {
      const classes = ["guide-quiz-option"];
      if (selected === target.id) classes.push(target.id === prompt.answerId ? "is-correct" : "is-wrong");
      return `<button type="button" class="${classes.join(" ")}" data-action="guide-quiz-answer" data-target="${esc(target.id)}" aria-pressed="${selected === target.id}">
        <span class="guide-quiz-target-short">${esc(target.short)}</span>
        <span>${esc(target.label)}</span>
      </button>`;
    })
    .join("");
  return `<p class="guide-quiz-progress">第 ${session.quizIndex + 1} / ${guide.quiz.prompts.length} 个配对</p>
    <div class="guide-quiz-prompt"><span>“${esc(prompt.prompt)}”</span> 应该配给谁？</div>
    ${wrong && selectedTarget?.id === "card" ? `<div class="quiz-card-highlight">${renderSmallCardIcon()}</div>` : ""}
    <div class="guide-quiz-options" role="group" aria-label="选择相匹配的角色">${options}</div>
    ${wrong ? `<p class="guide-feedback is-wrong" role="alert"><strong>再试一次。</strong> ${esc(wrongText)}</p>` : ""}
    ${correct ? `<p class="guide-feedback is-correct" role="status">${esc(prompt.success)}</p>` : ""}`;
}

function renderGuideBody(ctx: RenderContext): string {
  const session = ctx.beginner;
  const guide = ctx.data.beginner;
  if (!session || !guide) return "";
  const stepId = beginnerStepId(session);
  const step = guide.steps[stepId];

  if (stepId === "scene") return renderSceneStep(ctx, guide, session);
  if (stepId === "card-slot") {
    const compare = `<div class="guide-compare-grid" aria-label="卡和卡槽的对比">
      <article class="guide-compare-item"><div class="guide-card-object">${renderSmallCardIcon()}</div><div><span class="guide-compare-tag">外接存储</span><strong>microSD 卡</strong><p>照片文件保存在卡里；它是外接介质，不画在板内。</p></div></article>
      <article class="guide-compare-item"><div class="guide-slot-object" aria-hidden="true">J6</div><div><span class="guide-compare-tag">板载连接器</span><strong>microSD 卡槽</strong><p>只负责把卡接上电路，自己不保存文件。</p></div></article>
    </div>`;
    if (!session.cardSlotSeen) {
      return `${compare}
        <button class="btn btn-primary guide-main-action" type="button" data-action="guide-answer" data-id="${esc(step.answerFocusId ?? "microsd-slot")}">${esc(step.actionLabel ?? "看 J6 卡槽，翻到背面")} <span aria-hidden="true">→</span></button>`;
    }
    return `${renderSuccess(step.successTitle, step.success)}
      <p class="guide-small-note">这里不判断插卡方向。卡槽 J6 在三维里自动高亮；用“看 J6 卡槽”把板翻到背面。</p>
      ${compare}`;
  }
  if (stepId === "requester" || stepId === "runtime") {
    const correct = stepId === "requester" ? session.requesterCorrect : session.runtimeCorrect;
    const attempt = stepId === "requester" ? session.requesterAttempt : session.runtimeAttempt;
    if (!correct) {
      const wrong =
        attempt && attempt !== step.answerFocusId
          ? step.wrong?.[attempt] ?? "这还不是负责这一站的角色。再试一次。"
          : "";
      return `${renderRoleOptions(ctx, guide, session, stepId)}
        ${wrong ? `<p class="guide-feedback is-wrong" role="alert"><strong>再试一次。</strong> ${esc(wrong)}</p>` : ""}`;
    }
    if (stepId === "requester") {
      return `${renderSuccess(step.successTitle, step.success)}${renderSocDiagram(ctx, guide)}`;
    }
    return `${renderSuccess(step.successTitle, step.success)}
      <p class="guide-power-off" role="note"><span>断电对照</span>${esc(step.powerOff ?? "运行内存里的临时副本会消失；卡上已保存的文件仍在。")}</p>`;
  }
  if (stepId === "small-parts") return renderSmallPartsStep(ctx, guide, session);
  return renderQuizStep(ctx, guide, session);
}

export function renderGuideControls(ctx: RenderContext): string {
  const session = ctx.beginner;
  const guide = ctx.data.beginner;
  if (!session || !guide) return "";
  const stepId = beginnerStepId(session);
  const complete = isBeginnerQuizComplete(session, guide);
  const canNext = canBeginnerAdvance(session, guide) && !(stepId === "quiz" && complete);
  let nextLabel = "下一站";
  if (stepId === "scene") {
    nextLabel =
      session.roleIndex < 0
        ? "开始"
        : session.roleIndex < guide.roles.length - 1
          ? "下一角色"
          : "下一站";
  } else if (stepId === "quiz") {
    nextLabel =
      session.quizIndex >= guide.quiz.prompts.length - 1 ? "完成练习" : "下一题";
  }
  const prevDisabled = session.stepIndex === 0 && session.roleIndex <= 0;
  return `<div class="guide-controls" role="group" aria-label="导览导航">
    <button type="button" class="btn btn-ghost guide-prev" data-action="guide-prev" ${prevDisabled ? "disabled" : ""}><span aria-hidden="true">←</span> 上一步</button>
    ${!complete ? `<button type="button" class="btn btn-primary guide-next" data-action="guide-next" ${canNext ? "" : "disabled"}>${esc(nextLabel)} <span aria-hidden="true">→</span></button>` : ""}
    <div class="guide-control-links">
      ${!complete ? '<button type="button" class="guide-control-link" data-action="guide-skip">跳过本步</button>' : ""}
      <button type="button" class="guide-control-link" data-action="guide-restart">从头看</button>
      <button type="button" class="guide-control-link" data-action="guide-exit">退出导览</button>
    </div>
  </div>`;
}

function renderGuideHeader(ctx: RenderContext): string {
  const session = ctx.beginner!;
  const guide = ctx.data.beginner!;
  const stepId = beginnerStepId(session);
  const complete = stepId === "quiz" && isBeginnerQuizComplete(session, guide);
  const question = complete ? "你已经认得了" : guide.steps[stepId].question;
  return `<header class="beginner-head">
    <p class="kicker">${esc(guide.kicker)} · 第 ${session.stepIndex + 1} / ${BEGINNER_STEP_IDS.length} 站</p>
    <h2 class="beginner-question" tabindex="-1">${esc(question)}</h2>
    ${!complete ? `<p class="beginner-lead">${esc(guide.steps[stepId].lead)}</p>` : ""}
  </header>`;
}

function renderGuideScroll(ctx: RenderContext): string {
  const session = ctx.beginner!;
  const guide = ctx.data.beginner!;
  const stepId = beginnerStepId(session);
  const step = guide.steps[stepId];
  const optionalNote =
    stepId === "runtime" || (stepId === "quiz" && isBeginnerQuizComplete(session, guide))
      ? renderOptionalDeviceNote(ctx)
      : "";
  return `<div class="beginner-scroll detail-scroll">
    ${renderTermCard(ctx)}
    ${renderGuideBody(ctx)}
    ${optionalNote}
    ${renderWordHints(ctx, stepId)}
    ${stepId === "scene" || stepId === "small-parts" ? renderNamingGuide(ctx) : ""}
    ${renderDeepDive(step)}
    ${renderSourceEvidence(ctx, step.sourceIds)}
  </div>`;
}

export function renderBeginnerPanel(ctx: RenderContext): string {
  if (!ctx.beginner || !ctx.data.beginner) return "";
  return `<aside class="detail-panel beginner-panel" aria-label="零基础看板导览">
    ${renderGuideHeader(ctx)}
    ${renderGuideScroll(ctx)}
    ${renderGuideControls(ctx)}
  </aside>`;
}

export function renderBeginnerOverlay(ctx: RenderContext): string {
  if (!ctx.beginner || !ctx.data.beginner) return "";
  return `<div class="overlay-sheet detail-sheet beginner-sheet" role="document">
    <div class="sheet-handle" aria-hidden="true"></div>
    <button class="dialog-close" type="button" data-action="close-overlay" aria-label="关闭导览并恢复原板面（Esc）"><span aria-hidden="true">×</span></button>
    <div class="detail-drawer-body detail-panel beginner-panel">
      ${renderGuideHeader(ctx)}
      ${renderGuideScroll(ctx)}
      ${renderGuideControls(ctx)}
    </div>
  </div>`;
}

export function renderBeginnerDock(ctx: RenderContext): string {
  if (!ctx.beginner) return "";
  const session = ctx.beginner;
  const stepId = beginnerStepId(session);
  return `<section class="lesson-dock guide-dock card" aria-label="零基础导览进度">
    <div class="guide-dock-summary">
      <p class="kicker">第一次看板 · 零基础</p>
      <h2 class="guide-dock-title">${esc(BEGINNER_STEPS[stepId].navLabel)}</h2>
      <p class="lesson-progress">第 ${session.stepIndex + 1} / ${BEGINNER_STEP_IDS.length} 站</p>
    </div>
    <div class="guide-dock-main">
      <ol class="guide-dock-steps" aria-label="六个导览站点">
        ${BEGINNER_STEP_IDS.map((id, index) => {
          const stateClass =
            index === session.stepIndex
              ? " is-current"
              : index < session.stepIndex
                ? " is-done"
                : "";
          return `<li class="guide-dock-step${stateClass}" ${index === session.stepIndex ? 'aria-current="step"' : ""}><span>${index + 1}</span>${esc(BEGINNER_STEPS[id].shortLabel)}</li>`;
        }).join("")}
      </ol>
      <p class="guide-dock-hint">右侧卡片里可以上一步、跳过本步或从头看。</p>
    </div>
  </section>`;
}

export function renderWelcomeOverlay(
  ctx: RenderContext,
  screen: "home" | "future" = "home",
): string {
  const guide = ctx.data.beginner;
  if (!guide) return "";
  if (screen === "future") {
    return `<div class="overlay-sheet welcome-sheet" role="document">
      <header class="welcome-head">
        <div><p class="kicker">学画一块板 · 路线预览</p><h2 id="welcome-title">后面会学什么，现在还不上线</h2></div>
        <button class="dialog-close" type="button" data-action="close-overlay" aria-label="关闭路线预览"><span aria-hidden="true">×</span></button>
      </header>
      <div class="welcome-body">
        <p class="welcome-intro">这里只展示后续课程的路线预览，没有可以点的空课程。当前只交付 T03A「第一次看板」，T04、T04A、T04B 等主控后续评审后再进入。</p>
        <div class="route-previews">${BEGINNER_ROUTE_PREVIEWS.map(
          (preview) => `<article class="route-preview"><p class="route-preview-code">${esc(preview.code)}</p><h3>${esc(preview.title)}</h3><p>${esc(preview.summary)}</p><span class="route-preview-status">规划中 · 未上线</span></article>`,
        ).join("")}</div>
        <div class="welcome-foot">
          <button class="btn btn-ghost" type="button" data-action="welcome-home" data-autofocus><span aria-hidden="true">←</span> 返回入口</button>
        </div>
      </div>
    </div>`;
  }
  return `<div class="overlay-sheet welcome-sheet" role="document">
    <header class="welcome-head">
      <div><p class="kicker">${esc(guide.kicker)}</p><h2 id="welcome-title">第一次看板，先读懂一个名字</h2></div>
      <button class="dialog-close" type="button" data-action="close-overlay" aria-label="关闭入口，先自由探索"><span aria-hidden="true">×</span></button>
    </header>
    <div class="welcome-body">
      <p class="welcome-intro">${esc(guide.intro)}</p>
      <div class="welcome-choices" role="group" aria-label="选择学习入口">
        <button class="welcome-choice is-primary" type="button" data-action="welcome-start" data-autofocus>
          <span class="welcome-choice-index">01</span>
          <span class="welcome-choice-copy"><strong>我第一次看板</strong><span>六站小导览：先认 U1、U10、J6，再认小件并做一次配对练习。</span></span>
          <span class="welcome-choice-arrow" aria-hidden="true">→</span>
        </button>
        <button class="welcome-choice" type="button" data-action="welcome-free">
          <span class="welcome-choice-index">02</span>
          <span class="welcome-choice-copy"><strong>自由探索</strong><span>直接看三维板；点击器件、翻面、回装，自己决定看什么。</span></span>
          <span class="welcome-choice-arrow" aria-hidden="true">→</span>
        </button>
        <button class="welcome-choice" type="button" data-action="welcome-future">
          <span class="welcome-choice-index">03</span>
          <span class="welcome-choice-copy"><strong>学画一块板</strong><span>先看后续路线预览：整板协作、图纸联动、嘉立创 EDA 小板（未上线）。</span></span>
          <span class="welcome-choice-arrow" aria-hidden="true">→</span>
        </button>
      </div>
      <div class="welcome-foot">
        <button class="welcome-lookup" type="button" data-action="open-search">查一个位号 / 术语 <span aria-hidden="true">→</span></button>
        <p>已经有带状态的分享链接？直接打开会定位到原板面，不会强制弹这个入口。</p>
      </div>
    </div>
  </div>`;
}

function searchText(...values: Array<string | null | undefined>): string {
  return normalizeLookupQuery(
    values
      .filter((value): value is string => Boolean(value))
      .join(" "),
  );
}

function textSearchAttribute(values: Array<string | null | undefined>): string {
  return esc(searchText(...values));
}

export function renderSearchOverlay(ctx: RenderContext): string {
  const { data, state } = ctx;
  const guide = data.beginner;
  const aliasById = new Map((guide?.aliases ?? []).map((entry) => [entry.id, entry.aliases]));
  const listed = getListedItems(data, state);
  const itemRows = listed
    .map((item) => {
      const aliases = aliasById.get(item.id) ?? [];
      const haystack = textSearchAttribute([
        item.id,
        item.refdes,
        item.part,
        item.name,
        aliases.join(" "),
        item ? catalogLabelFor(ctx, item) : "",
        item.kind,
      ]);
      const meta = `${item.refdes ?? "外接介质"} · ${sideLabel(item.side)}${item.part && item.part !== "unknown" ? ` · ${item.part}` : ""}`;
      const body = `<span class="lookup-primary"><strong>${esc(item.name)}</strong><span>${esc(meta)}</span></span>`;
      return item.positionMm !== null && (item.side === "top" || item.side === "bottom")
        ? `<button type="button" class="lookup-result" data-action="select" data-id="${esc(item.id)}" data-search-entry data-search-text="${haystack}">${body}<span class="lookup-arrow" aria-hidden="true">→</span></button>`
        : `<div class="lookup-result is-static" data-search-entry data-search-text="${haystack}">${body}<span class="lookup-static">仅文字说明</span></div>`;
    })
    .join("");

  const termRows = BEGINNER_TERMS.map((term: GlossaryTerm) => {
    const haystack = textSearchAttribute([term.label, term.chinese, term.aliases.join(" "), term.plain]);
    return `<details class="lookup-result lookup-term" data-search-entry data-search-text="${haystack}">
      <summary><span class="lookup-primary"><strong>${esc(term.label)}</strong><span>${esc(term.chinese)}</span></span><span class="lookup-arrow" aria-hidden="true">＋</span></summary>
      <div class="lookup-term-body"><p>${esc(term.plain)}</p><p><b>例子</b>${esc(term.example)}</p><p><b>别混淆</b>${esc(term.confused)}</p></div>
    </details>`;
  }).join("");

  const smallRows = (data.scene.smallParts ?? [])
    .map((part) => {
      const kindTerm = BEGINNER_TERM_BY_ID.get(SMALL_KIND_TERM[part.kind]);
      const facts = renderSmallPartFacts(
        ctx,
        guide ?? {
          smallPartSamples: [],
        } as unknown as BeginnerGuideFile,
        part,
      );
      const haystack = textSearchAttribute([
        part.refdes,
        SMALL_KIND_LABEL[part.kind],
        kindTerm?.label,
        kindTerm?.aliases.join(" "),
        kindTerm?.plain,
        facts.category,
        facts.purpose,
      ]);
      const sourceIds = facts.sourceIds.join(" · ");
      return `<details class="lookup-result lookup-small" data-search-entry data-search-text="${haystack}">
        <summary><span class="lookup-primary"><strong>${esc(part.refdes)}</strong><span>${esc(facts.category)} · ${sideLabel(part.side)}</span></span><span class="lookup-arrow" aria-hidden="true">＋</span></summary>
        <div class="lookup-small-body">
          <p><b>类别</b>${esc(SMALL_KIND_LABEL[part.kind])}</p>
          <p><b>常见用途</b>${esc(facts.purpose)}</p>
          <p><b>证据</b>${esc(facts.evidence)}</p>
          <p class="lookup-source-note">来源：${esc(sourceIds)} · 小件大小为教学示意</p>
        </div>
      </details>`;
    })
    .join("");

  return `<div class="overlay-sheet lookup-sheet" role="document">
    <header class="overlay-header">
      <p class="kicker">位号 / 型号 / 中文 / 别名</p>
      <h2 id="overlay-title">查位号与术语</h2>
      <button class="dialog-close" type="button" data-action="close-overlay" aria-label="关闭搜索（Esc）"><span aria-hidden="true">×</span></button>
    </header>
    <div class="overlay-body lookup-body">
      <label class="lookup-label" for="designator-search">搜索位号、型号、中文或别名</label>
      <input class="lookup-input" id="designator-search" type="search" data-action="search-input" data-autofocus autocomplete="off" spellcheck="false" placeholder="例如 u1、主控、RK3566、R146、焊盘">
      <p class="lookup-summary"><span>输入就会筛选。</span><strong data-search-count>正在显示全部</strong></p>
      <p class="lookup-empty" data-search-empty hidden>没有找到。试试位号（R146）、中文（电容、主控）或型号（RK3566）。</p>
      <p class="lookup-index-status sr-only" aria-live="polite" data-search-live></p>
      <section class="lookup-group" data-search-group="items">
        <h3>主要模块 <small>${listed.length}</small></h3>
        ${itemRows}
      </section>
      <section class="lookup-group" data-search-group="terms">
        <h3>术语词典 <small>${BEGINNER_TERMS.length}</small></h3>
        ${termRows}
      </section>
      <details class="lookup-group lookup-small-group" data-search-group="small" data-search-small-group>
        <summary><h3>小件位号 <small>${data.scene.smallParts?.length ?? 0}</small></h3><span>展开 ${data.scene.smallParts?.length ?? 0} 个小件说明</span></summary>
        <p class="lookup-small-intro">这些是渲染用的小件文字锚点。只有类别证据的位号不会编造阻值、容值或电路用途；可展开逐条看。</p>
        <div class="lookup-small-list">${smallRows}</div>
      </details>
      <p class="lookup-foot">位号来自当前版本的 SMB；术语例子是通用示例。完整依据请看各模块/导览的来源。</p>
    </div>
  </div>`;
}

/**
 * Tiny client-side filter used by main's input listener. It intentionally
 * works on already-rendered records, so typing never rebuilds the dialog
 * (and never loses focus) — important on phones and without WebGL.
 */
export function filterSearchOverlay(dialog: HTMLDialogElement, rawQuery: string): void {
  const query = normalizeLookupQuery(rawQuery);
  // A pure alphanumeric query is a designator/model token, not a free-text
  // substring. Without boundaries "u1" would also match U10, U19 and 1U1.
  const tokenPattern =
    query && /^[a-z0-9]+$/.test(query)
      ? new RegExp(
          `(?:^|[^a-z0-9])${query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|[^a-z0-9])`,
          "i",
        )
      : null;
  const entries = [...dialog.querySelectorAll<HTMLElement>("[data-search-entry]")];
  let visible = 0;
  for (const entry of entries) {
    const haystack = entry.getAttribute("data-search-text") ?? "";
    const match = !query || (tokenPattern ? tokenPattern.test(haystack) : haystack.includes(query));
    entry.hidden = !match;
    if (match) visible += 1;
  }
  for (const group of dialog.querySelectorAll<HTMLElement>("[data-search-group]")) {
    const groupEntries = [...group.querySelectorAll<HTMLElement>("[data-search-entry]")];
    const anyVisible = groupEntries.some((entry) => !entry.hidden);
    group.hidden = query.length > 0 && !anyVisible;
    if (group.hasAttribute("data-search-small-group")) {
      (group as HTMLDetailsElement).open = query.length > 0 && anyVisible;
    }
  }
  const count = dialog.querySelector<HTMLElement>("[data-search-count]");
  if (count) count.textContent = query ? `找到 ${visible} 项` : "正在显示全部";
  const empty = dialog.querySelector<HTMLElement>("[data-search-empty]");
  if (empty) empty.hidden = visible !== 0;
  const live = dialog.querySelector<HTMLElement>("[data-search-live]");
  if (live) live.textContent = query ? `找到 ${visible} 项` : "";
}

export function guideActiveFromContext(ctx: RenderContext): boolean {
  return Boolean(ctx.beginner && ctx.data.beginner);
}

export function guideStageHeading(ctx: RenderContext): string {
  const session = ctx.beginner;
  const guide = ctx.data.beginner;
  if (!session || !guide) return "";
  if (guideSuppressesSelection(session, guide)) return "";
  const role = guideRoleAt(session, guide);
  if (role && beginnerStepId(session) === "scene" && ctx.state.selection === role.focusId) {
    return role.label;
  }
  const node = ctx.data.scene.nodes.find((entry) => entry.id === ctx.state.selection);
  return node?.catalogLabel ?? "";
}
