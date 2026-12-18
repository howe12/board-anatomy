import { existsSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const edgeCandidates = [
  process.env.EDGE_PATH,
  process.env["PROGRAMFILES(X86)"] &&
    join(process.env["PROGRAMFILES(X86)"], "Microsoft", "Edge", "Application", "msedge.exe"),
  process.env.PROGRAMFILES &&
    join(process.env.PROGRAMFILES, "Microsoft", "Edge", "Application", "msedge.exe"),
  process.env.LOCALAPPDATA &&
    join(process.env.LOCALAPPDATA, "Microsoft", "Edge", "Application", "msedge.exe"),
].filter(Boolean);
const edgePath = edgeCandidates.find((candidate) => existsSync(candidate));
if (!edgePath) {
  throw new Error("Microsoft Edge not found. Set EDGE_PATH to the msedge executable.");
}
const baseUrl =
  process.env.PREVIEW_URL ?? "http://127.0.0.1:4173/board-anatomy/";

const browser = await chromium.launch({
  executablePath: edgePath,
  headless: true,
  args: [],
});

let checks = 0;
const failures = [];
function check(condition, message) {
  checks += 1;
  if (condition) {
    console.log(`PASS ${message}`);
  } else {
    failures.push(message);
    console.error(`FAIL ${message}`);
  }
}

function watch(page, label) {
  page.on("pageerror", (error) => {
    failures.push(`${label} pageerror: ${error.message}`);
    console.error("PAGEERROR", label, error.message);
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      failures.push(`${label} console: ${message.text()}`);
      console.error("CONSOLE", label, message.text());
    }
  });
}

async function newPage(width, height, mobile = false, initScript = null) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
  });
  if (initScript) await context.addInitScript(initScript);
  const page = await context.newPage();
  watch(page, `${width}x${height}`);
  return { context, page };
}

async function openBare(page) {
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.waitForSelector("dialog#overlay[open] .welcome-sheet");
  await page.waitForTimeout(120);
}

function guide(page) {
  return page.locator(".beginner-panel").filter({ visible: true });
}

async function clickGuide(page, selector) {
  const target = guide(page).locator(selector);
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await target.tap();
  else await target.click();
  await page.waitForTimeout(70);
}

async function waitQuestion(page, needle) {
  await page.waitForFunction(
    (text) =>
      [...document.querySelectorAll(".beginner-panel")].some(
        (panel) =>
          panel.getClientRects().length > 0 &&
          panel.querySelector(".beginner-question")?.textContent?.includes(text),
      ),
    needle,
  );
}

async function waitHostSelection(page, id) {
  await page.waitForFunction(
    (wanted) =>
      document.querySelector(".stage3d-host")?.getAttribute("data-selection") === wanted,
    id,
  );
}

async function visibleStageLabels(page) {
  return page.evaluate(() => {
    return [...document.querySelectorAll(".stage3d-label")]
      .filter((label) => label.getClientRects().length > 0)
      .map((label) => label.textContent ?? "");
  });
}

async function activeTermIsRevealed(page) {
  return page.evaluate(() => {
    const active = document.activeElement;
    const scroll = active?.closest?.(".beginner-scroll");
    if (!(active instanceof HTMLElement) || !scroll) return false;
    const rect = active.getBoundingClientRect();
    const viewport = scroll.getBoundingClientRect();
    return (
      active.getAttribute("data-term") !== null &&
      rect.width > 0 &&
      rect.height > 0 &&
      rect.top >= viewport.top - 1 &&
      rect.bottom <= viewport.bottom + 1
    );
  });
}

/**
 * Follow the six-station T03A route to its completion using the same visible
 * controls a learner uses. Used on the 390px phone and the no-WebGL fallback.
 */
async function walkGuideToComplete(page) {
  await waitQuestion(page, "这块小电脑能做什么");
  await clickGuide(page, '[data-action="guide-start-scene"]');
  for (let i = 0; i < 4; i += 1) {
    await clickGuide(page, '[data-action="guide-next"]');
  }
  await clickGuide(page, '[data-action="guide-next"]');
  await waitQuestion(page, "照片放在卡里还是卡槽里");
  await clickGuide(page, '[data-action="guide-answer"][data-id="microsd-slot"]');
  await guide(page).locator(".guide-success h3").first().waitFor();
  await clickGuide(page, '[data-action="guide-next"]');
  await waitQuestion(page, "谁发出读取请求");
  await clickGuide(page, '[data-action="guide-answer"][data-id="rk3566"]');
  await guide(page).locator(".soc-chip-part").first().waitFor();
  await clickGuide(page, '[data-action="guide-next"]');
  await waitQuestion(page, "照片读出来先放在哪");
  await clickGuide(page, '[data-action="guide-answer"][data-id="lpddr4"]');
  await guide(page).locator(".guide-power-off").waitFor();
  await clickGuide(page, '[data-action="guide-next"]');
  await waitQuestion(page, "为什么周围还有那么多小点");
  await clickGuide(page, '[data-action="guide-pick-small"][data-kind="capacitor"]');
  await clickGuide(page, '[data-action="guide-pick-small"][data-kind="resistor"]');
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".beginner-panel")]
        .filter((panel) => panel.getClientRects().length > 0)
        .some((panel) => panel.querySelectorAll(".small-pick-card").length === 2),
  );
  await clickGuide(page, '[data-action="guide-next"]');
  await waitQuestion(page, "我会认了吗");
  const answers = ["card", "slot", "soc", "ram"];
  for (let i = 0; i < answers.length; i += 1) {
    await clickGuide(page, `[data-action="guide-quiz-answer"][data-target="${answers[i]}"]`);
    await guide(page).locator(".guide-feedback.is-correct").waitFor();
    await clickGuide(page, '[data-action="guide-next"]');
    if (i < answers.length - 1) {
      await page.waitForFunction(
        (wanted) =>
          [...document.querySelectorAll(".beginner-panel")].some(
            (panel) =>
              panel.getClientRects().length > 0 &&
              panel.querySelector(".guide-quiz-progress")?.textContent?.includes(wanted),
          ),
        `第 ${i + 2} / 4 个配对`,
      );
    }
  }
  await guide(page).locator(".guide-complete").waitFor();
}

async function checkMobileTargets(page, label) {
  const smallTargets = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll("button, summary, a[href], input[type=checkbox]")].filter(
      (button) => {
        const rect = button.getBoundingClientRect();
        const style = getComputedStyle(button);
        return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden";
      },
    );
    return buttons
      .map((button) => {
        const rect = button.getBoundingClientRect();
        return {
          action: button.getAttribute("data-action") ?? button.innerText.trim().slice(0, 16),
          w: Math.round(rect.width),
          h: Math.round(rect.height),
        };
      })
      .filter((entry) => entry.w < 44 || entry.h < 44);
  });
  check(
    smallTargets.length === 0,
    `${label}: every visible guide control is at least 44px (found ${JSON.stringify(smallTargets)})`,
  );
}

/* ------------------------------------------------------------------ *
 * Desktop: welcome, entries, full tour, wrong answers, glossary/search
 * ------------------------------------------------------------------ */
{
  const { context, page } = await newPage(1280, 720);
  await openBare(page);
  check(
    (await page.locator(".welcome-choice").count()) === 3 &&
      (await page.locator(".welcome-sheet").innerText()).includes("我第一次看板") &&
      (await page.locator(".welcome-sheet").innerText()).includes("自由探索") &&
      (await page.locator(".welcome-sheet").innerText()).includes("学画一块板"),
    "bare URL opens the three-entry zero-background welcome screen",
  );
  check(
    (await page.locator(".welcome-choice.is-primary").getAttribute("data-action")) ===
      "welcome-start" &&
      (await page.evaluate(() => document.activeElement?.getAttribute("data-action"))) ===
        "welcome-start",
    "the first-time guide option is the welcome's default keyboard focus",
  );

  await page.locator('[data-action="welcome-future"]').click();
  await page.waitForSelector(".welcome-sheet .route-preview");
  check(
    (await page.locator(".route-preview").count()) === 3 &&
      (await page.locator(".welcome-sheet").innerText()).includes("T04A") &&
      (await page.locator(".welcome-sheet").innerText()).includes("规划中 · 未上线") &&
      (await page.locator('[data-action="welcome-start"]').count()) === 0,
    "学画一块板 opens a readable future preview without fake course buttons",
  );
  await page.locator('[data-action="welcome-home"]').click();
  await page.waitForSelector(".welcome-choice");
  await page.locator('[data-action="welcome-free"]').click();
  await page.waitForSelector('.app-shell[data-mode="free"]');
  check(
    (await page.locator('[data-action="beginner"]').count()) === 0 &&
      (await page.locator('.app-shell[data-guide="true"]').count()) === 0 &&
      (await page.locator('[data-action="open-welcome"]').count()) === 1 &&
      (await page.evaluate(() => document.querySelector("dialog")?.open)) === false,
    "自由探索 closes the welcome, keeps the board, and leaves the guide available again",
  );

  await page.locator('[data-action="open-welcome"]').click();
  await page.waitForSelector("dialog#overlay[open] .welcome-sheet");
  await page.locator('[data-action="welcome-start"]').click();
  await page.waitForSelector('.app-shell[data-guide="true"]');
  await waitQuestion(page, "这块小电脑能做什么");
  check(
    (await page.locator("dialog#overlay").evaluate((el) => el.open)) === false &&
      (await guide(page).count()) === 1 &&
      (await page.locator(".detail-title").count()) === 0,
    "starting 我第一次看板 replaces the explanation in place without adding a third column",
  );
  check(
    (await page.locator(".stage3d-host").getAttribute("data-selection")) === "lpddr4" &&
      (await visibleStageLabels(page)).length === 1 &&
      (await visibleStageLabels(page))[0].includes("运行内存"),
    "guided 3D starts with one visible Chinese role, not a wall of model numbers",
  );
  await page.locator('[data-action="toggle-refdes"]').click();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".stage3d-label")].filter(
        (label) => label.getClientRects().length > 0,
      ).length > 1,
  );
  let refdesLabels = await visibleStageLabels(page);
  check(
    (await page.locator('.stage-guide-options [data-action="toggle-refdes"]').getAttribute("aria-pressed")) ===
      "true" &&
      refdesLabels.includes("U10") &&
      refdesLabels.includes("U1"),
    "显示位号 reveals all SMB/refdes labels together",
  );
  await page.locator('[data-action="toggle-refdes"]').click();
  await page.waitForTimeout(120);
  refdesLabels = await visibleStageLabels(page);
  check(
    refdesLabels.length === 1 && refdesLabels[0].includes("运行内存"),
    "hiding refdes returns to the single Chinese role",
  );

  const namingSummary = guide(page).locator(".guide-naming summary");
  await namingSummary.click();
  const namingText = await guide(page).locator(".guide-naming").innerText();
  check(
    namingText.includes("RK3566") &&
      namingText.includes("型号") &&
      namingText.includes("R137 的 137 不是 137 Ω") &&
      namingText.includes("R1") &&
      namingText.includes("1 kΩ") &&
      namingText.includes("0603"),
    "naming example distinguishes designator, model, value and package without writing sample values into board data",
  );

  await clickGuide(page, '[data-action="guide-start-scene"]');
  await waitHostSelection(page, "pmic-rk817");
  check(
    (await guide(page).locator(".guide-role-card h3").innerText()) === "供电" &&
      (await guide(page).locator(".guide-role-pill").count()) === 5,
    "opening the photo starts the five-role overview on the power station",
  );
  const roleSelections = ["microsd-slot", "rk3566", "lpddr4", "hdmi-micro"];
  for (let index = 0; index < roleSelections.length; index += 1) {
    await clickGuide(page, '[data-action="guide-next"]');
    await waitHostSelection(page, roleSelections[index]);
    check(
      (await visibleStageLabels(page)).length === 1,
      `role ${index + 2}/5 highlights one role and one board area`,
    );
  }
  check(
    (await guide(page).locator(".guide-role-card h3").innerText()) === "输出" &&
      (await visibleStageLabels(page))[0].includes("显示接口"),
    "the overview keeps the active role and never marks two parts as primary",
  );
  await clickGuide(page, '[data-action="guide-next"]');
  await waitQuestion(page, "照片放在卡里还是卡槽里");
  await clickGuide(page, '[data-action="guide-answer"][data-id="microsd-slot"]');
  await page.waitForSelector(".guide-success h3");
  await page.waitForFunction(
    () =>
      document.querySelector(".stage3d-host")?.getAttribute("data-side") === "bottom" &&
      document.querySelector(".stage3d-host")?.getAttribute("data-selection") ===
        "microsd-slot",
  );
  const slotCompare = await guide(page).locator(".guide-compare-grid").innerText();
  check(
    (await guide(page).locator(".guide-success h3").innerText()).includes("照片在卡里") &&
      slotCompare.includes("外接存储") &&
      slotCompare.includes("板载连接器"),
    "choosing J6 flips the board and separates the external card from the board-mounted slot",
  );
  check(
    (await page.locator(".guide-note, .guide-small-note").allInnerTexts()).join(" ").includes(
      "这里不判断插卡方向",
    ),
    "the card/slot station explicitly refuses to guess card insertion direction",
  );

  await clickGuide(page, '[data-action="guide-next"]');
  await waitQuestion(page, "谁发出读取请求");
  await clickGuide(page, '[data-action="guide-answer"][data-id="lpddr4"]');
  await page.waitForSelector(".guide-feedback.is-wrong");
  check(
    (await guide(page).locator(".guide-feedback.is-wrong").innerText()).includes("运行内存") &&
      (await page.locator(".stage3d-host").getAttribute("data-selection")) === "lpddr4" &&
      (await guide(page).locator('[data-action="guide-next"]').isDisabled()),
    "a wrong requester answer highlights that part, explains why and blocks next until retry",
  );
  await clickGuide(page, '[data-action="guide-answer"][data-id="rk3566"]');
  await page.waitForSelector(".soc-chip-part");
  check(
    (await guide(page).locator(".soc-chip-part").count()) === 2 &&
      (await guide(page).locator(".soc-chip-part").allInnerTexts()).join(" ").includes("CPU") &&
      (await guide(page).locator(".soc-chip-part").allInnerTexts()).join(" ").includes("SDMMC0") &&
      (await guide(page).locator(".soc-diagram figcaption").innerText()).includes("不能当作独立焊接"),
    "the U1 internal diagram separates CPU/controller and says they cannot be removed as separate chips",
  );
  const cpuTerm = guide(page).locator('.term-link[data-term="cpu"]').first();
  await cpuTerm.click();
  await page.waitForSelector(".term-card");
  check(
    (await page.locator(".term-card").innerText()).includes("中央处理器") &&
      (await page.locator(".term-card").innerText()).includes("CPU") &&
      (await page.evaluate(() => document.activeElement?.getAttribute("data-action"))) ===
        "close-term",
    "clicking CPU opens an inline glossary card with a Chinese plain explanation",
  );
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector(".term-card"));
  check(
    (await page.evaluate(() => document.activeElement?.getAttribute("data-term"))) === "cpu" &&
      (await activeTermIsRevealed(page)) &&
      (await page.locator('.app-shell[data-guide="true"]').count()) === 1,
    "Escape closes the glossary card only and returns focus and scroll to the original word",
  );
  await guide(page).locator('.term-link[data-term="cpu"]').first().click();
  await page.waitForSelector(".term-card");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => !document.querySelector(".term-card"));
  check(
    (await page.evaluate(() => document.activeElement?.getAttribute("data-term"))) === "cpu" &&
      (await activeTermIsRevealed(page)),
    "Enter on the term close button also returns focus and scroll to the original word",
  );

  await clickGuide(page, '[data-action="guide-next"]');
  await waitQuestion(page, "照片读出来先放在哪");
  await clickGuide(page, '[data-action="guide-answer"][data-id="rk3566"]');
  await page.waitForSelector(".guide-feedback.is-wrong");
  await clickGuide(page, '[data-action="guide-answer"][data-id="lpddr4"]');
  await page.waitForSelector(".guide-power-off");
  check(
    (await guide(page).locator(".guide-power-off").innerText()).includes("临时副本会消失") &&
      (await guide(page).locator(".guide-power-off").innerText()).includes("仍在") &&
      (await page.locator(".stage3d-host").getAttribute("data-selection")) === "lpddr4",
    "the runtime station identifies volatile RAM and what survives power loss",
  );
  check(
    (await guide(page).locator(".guide-variant-note").innerText()).includes("已选装") &&
      (await guide(page).locator(".guide-variant-note").innerText()).includes("不是运行内存"),
    "with the installed variant the optional eMMC gets its own note, separate from RAM",
  );

  await clickGuide(page, '[data-action="guide-next"]');
  await waitQuestion(page, "为什么周围还有那么多小点");
  await clickGuide(page, '[data-action="guide-pick-small"][data-kind="capacitor"]');
  await page.waitForSelector('.small-pick-card[data-small-refdes="C160"]');
  const c160Text = await guide(page).locator('.small-pick-card[data-small-refdes="C160"]').innerText();
  check(
    c160Text.includes("去耦电容") &&
      c160Text.includes("有进一步证据") &&
      c160Text.includes("22uF 6.3V") &&
      c160Text.indexOf("常见用途") < c160Text.indexOf("位号"),
    "C160 is an actual evidence sample: category/purpose/evidence precede its designator",
  );

  // Use the real 3D instances for the resistor: find a resistor hover first,
  // then perform a real pointer click so the guide's callback is exercised.
  const resistorPoint = await page.evaluate(() => {
    const canvas = document.querySelector(".stage3d-canvas");
    const host = document.querySelector(".stage3d-host");
    if (!(canvas instanceof HTMLCanvasElement) || !host) return null;
    const rect = canvas.getBoundingClientRect();
    for (let y = rect.top + 56; y < rect.bottom - 56; y += 13) {
      for (let x = rect.left + 56; x < rect.right - 56; x += 13) {
        canvas.dispatchEvent(
          new PointerEvent("pointermove", {
            clientX: x,
            clientY: y,
            pointerType: "mouse",
            bubbles: true,
            pointerId: 1,
          }),
        );
        const ref = host.getAttribute("data-small-part-hover");
        const tip = document.querySelector(".stage3d-tooltip")?.textContent ?? "";
        if (ref && tip.includes("电阻")) return { x, y, ref };
      }
    }
    return null;
  });
  check(Boolean(resistorPoint), "a visible resistor can be found by real 3D projection hit-testing");
  if (resistorPoint) {
    await page.mouse.move(resistorPoint.x, resistorPoint.y);
    await page.mouse.click(resistorPoint.x, resistorPoint.y);
    await page.waitForFunction(
      (ref) => Boolean(document.querySelector(`.small-pick-card[data-small-refdes="${ref}"]`)),
      resistorPoint.ref,
    );
    check(
      (await guide(page).locator(".small-pick-card").count()) === 2 &&
        Boolean(
          await guide(page).locator(`.small-pick-card[data-small-refdes="${resistorPoint.ref}"]`).count(),
        ),
      "clicking a projected resistor fills the R slot as the second small-part pick",
    );
  }
  const projectedResistorText = await guide(page)
    .locator('.small-pick[data-small-kind="resistor"]')
    .innerText();
  check(
    projectedResistorText.includes("只有类别证据") &&
      projectedResistorText.includes("本位号功能待核实"),
    "a projected resistor without verified per-part evidence stays category-only and never invents a value",
  );
  await clickGuide(page, '[data-action="guide-pick-small"][data-kind="resistor"]');
  await page.waitForSelector('.small-pick-card[data-small-refdes="R146"]');
  const r146SampleText = await guide(page).locator('.small-pick-card[data-small-refdes="R146"]').innerText();
  check(
    r146SampleText.includes("R146") &&
      r146SampleText.includes("只有类别证据") &&
      r146SampleText.includes("本位号功能待核实"),
    "the text directory's R146 sample is explicitly category-only",
  );
  await guide(page).locator(".guide-small-lessons details summary").first().click();
  check(
    (await guide(page).locator(".guide-small-lessons details").first().innerText()).includes(
      "去耦电容",
    ),
    "为什么需要很多颗 expands into the decoupling explanation, not a guessed fault per part",
  );

  await clickGuide(page, '[data-action="guide-next"]');
  await waitQuestion(page, "我会认了吗");
  check(
    (await visibleStageLabels(page)).length === 0 &&
      (await page.locator(".stage3d-label.is-selected").count()) === 0 &&
      (await page.locator(".stage-guide-current").innerText()).includes("先读题"),
    "starting the quiz suppresses old highlights so nothing looks like an answer",
  );
  await clickGuide(page, '[data-action="guide-quiz-answer"][data-target="slot"]');
  await page.waitForSelector(".guide-feedback.is-wrong");
  check(
    (await guide(page).locator(".guide-feedback.is-wrong").innerText()).includes("连接器") &&
      (await page.locator(".stage3d-host").getAttribute("data-selection")) === "microsd-slot" &&
      (await guide(page).locator('[data-action="guide-next"]').isDisabled()),
    "a wrong 保存 answer highlights J6, explains the misconception and allows retry",
  );
  await clickGuide(page, '[data-action="guide-quiz-answer"][data-target="card"]');
  await page.waitForSelector(".guide-feedback.is-correct");
  check(
    (await page.locator(".stage3d-label.is-selected").count()) === 0 &&
      (await guide(page).locator('[data-action="guide-next"]').isEnabled()),
    "the correct external-card answer drops the wrong board highlight and unlocks next",
  );
  await clickGuide(page, '[data-action="guide-next"]');
  await clickGuide(page, '[data-action="guide-quiz-answer"][data-target="slot"]');
  await page.waitForSelector(".guide-feedback.is-correct");
  await clickGuide(page, '[data-action="guide-next"]');
  await clickGuide(page, '[data-action="guide-quiz-answer"][data-target="soc"]');
  await page.waitForSelector(".guide-feedback.is-correct");
  await clickGuide(page, '[data-action="guide-next"]');
  await clickGuide(page, '[data-action="guide-quiz-answer"][data-target="ram"]');
  await page.waitForSelector(".guide-feedback.is-correct");
  await clickGuide(page, '[data-action="guide-next"]');
  await page.waitForSelector(".guide-complete");
  check(
    (await guide(page).locator(".guide-complete-mapping li").count()) === 4 &&
      (await guide(page).locator(".guide-complete").innerText()).includes("临时副本会消失") &&
      (await guide(page).locator(".guide-complete-actions").innerText()).includes("进入已有五步读卡"),
    "the four-way matching completes with review and five-step lesson exits",
  );

  await guide(page).locator('.guide-complete-actions [data-action="guide-restart"]').click();
  await waitQuestion(page, "这块小电脑能做什么");
  await page.waitForTimeout(150);
  check(
    (await page.locator(".stage3d-host").getAttribute("data-selection")) === "lpddr4" &&
      (await page.locator('.app-shell[data-mode="free"]').count()) === 1 &&
      (await page.locator('.app-shell[data-side="top"]').count()) === 1,
    "回看导览 restores the pre-guide free-exploration state before restarting the stations",
  );
  await clickGuide(page, '[data-action="guide-exit"]');
  await page.waitForFunction(() => !document.querySelector('.app-shell[data-guide="true"]'));
  check(
    (await page.locator(".detail-title").innerText()) === "运行内存 RAM" &&
      (await page.locator(".stage3d-host").getAttribute("data-selection")) === "lpddr4" &&
      (await page.locator('.app-shell[data-mode="free"]').count()) === 1 &&
      (await page.locator('[data-action="open-welcome"]').count()) === 1,
    "退出导览 restores the original free-exploration selection, mode and detail panel",
  );

  // Re-enter with keyboard only, advance one role, then leave with Escape.
  await page.locator('[data-action="open-welcome"]').click();
  await page.waitForSelector("dialog#overlay[open] .welcome-sheet");
  await page.keyboard.press("Enter");
  await page.waitForSelector('.app-shell[data-guide="true"]');
  await guide(page).locator('[data-action="guide-start-scene"]').focus();
  await page.keyboard.press("Enter");
  await waitHostSelection(page, "pmic-rk817");
  check(
    (await guide(page).locator(".guide-role-card h3").innerText()) === "供电",
    "keyboard Enter on the welcome choice and the photo action advances the guide",
  );
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => !document.querySelector('.app-shell[data-guide="true"]'));
  check(
    (await page.locator(".detail-title").innerText()) === "运行内存 RAM" &&
      (await page.locator(".stage3d-host").getAttribute("data-selection")) === "lpddr4",
    "Escape exits a desktop guide and restores the original board",
  );

  // Search: all three strings must resolve to the same main module result.
  await page.locator('[data-action="open-search"]').click();
  await page.waitForSelector("dialog#overlay[open] .lookup-sheet");
  const search = page.locator("#designator-search");
  for (const query of ["u1", "主控", "RK3566"]) {
    await search.fill(query);
    const visibleItemIds = await page.evaluate(() =>
      [...document.querySelectorAll('#overlay [data-search-group="items"] [data-action="select"]')]
        .filter((entry) => entry.getClientRects().length > 0)
        .map((entry) => entry.getAttribute("data-id")),
    );
    check(
      visibleItemIds[0] === "rk3566" &&
        (query !== "u1" ||
          (!visibleItemIds.includes("lpddr4") &&
            !visibleItemIds.includes("wifi-bt-ap6212") &&
            !visibleItemIds.includes("rf-switch"))),
      `search "${query}" resolves first to U1 and token matching never treats U10, U19 or 1U1 as U1`,
    );
  }
  await search.fill("R146");
  const r146Visible = await page.evaluate(() => {
    const entries = [...document.querySelectorAll("#overlay details.lookup-small")];
    const entry = entries.find((candidate) =>
      candidate.querySelector("summary")?.textContent?.includes("R146"),
    );
    return Boolean(entry && !entry.hidden && entry.getClientRects().length > 0);
  });
  check(r146Visible, "search by a fine-part refdes finds R146 without WebGL");
  await page.locator("#overlay details.lookup-small").filter({ hasText: "R146" }).locator("summary").click();
  check(
    (await page.locator("#overlay details.lookup-small").filter({ hasText: "R146" }).innerText()).includes(
      "本位号功能待核实",
    ),
    "the R146 result states it has only category evidence",
  );
  await search.fill("C160");
  await page.locator("#overlay details.lookup-small").filter({ hasText: "C160" }).locator("summary").click();
  check(
    (await page.locator("#overlay details.lookup-small").filter({ hasText: "C160" }).innerText()).includes(
      "22uF 6.3V",
    ),
    "the C160 result exposes the verified DDR decoupling evidence",
  );
  await search.fill("焊盘");
  await page.locator("#overlay details.lookup-term").filter({ hasText: "焊盘" }).locator("summary").first().click();
  check(
    (await page.locator("#overlay details.lookup-term").filter({ hasText: "焊盘" }).first().innerText()).includes(
      "PCB",
    ),
    "search also explains Chinese glossary terms such as 焊盘",
  );
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector("dialog#overlay")?.open === false);

  const deep = await newPage(1280, 720);
  await deep.page.goto(`${baseUrl}#view=2d`, { waitUntil: "networkidle" });
  await deep.page.waitForSelector(".board-svg");
  check(
    (await deep.page.locator("dialog#overlay[open]").count()) === 0 &&
      (await deep.page.locator('.app-shell[data-guide="true"]').count()) === 0 &&
      (await deep.page.locator(".board-svg").count()) === 1,
    "an existing state/view deep link bypasses the welcome overlay",
  );
  await deep.context.close();
  await context.close();
}

/* ------------------------------------------------------------------ *
 * Phones and small screens: scrollable drawer, controls, completions  *
 * ------------------------------------------------------------------ */
for (const [width, height, fullFlow] of [
  [390, 844, true],
  [320, 568, true],
  [844, 390, false],
]) {
  const { context, page } = await newPage(width, height, true);
  await openBare(page);
  const welcomeBox = await page.locator(".welcome-sheet").boundingBox();
  check(
    Boolean(welcomeBox) && welcomeBox.width <= width && welcomeBox.height <= height,
    `${width}x${height}: welcome sheet fits the viewport`,
  );
  await page.locator('[data-action="welcome-start"]').click();
  await page.waitForSelector("dialog#overlay[open] .beginner-sheet");
  await page.waitForTimeout(300);
  const layout = await page.locator("#overlay").evaluate((dialog) => {
    const sheet = dialog.querySelector(".beginner-sheet");
    const scroll = dialog.querySelector(".beginner-scroll");
    const controls = dialog.querySelector(".guide-controls");
    const head = dialog.querySelector(".beginner-head");
    const box = (element) => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      return { x: rect.x, y: rect.y, w: rect.width, h: rect.height };
    };
    return {
      sheet: box(sheet),
      head: box(head),
      scroll: scroll
        ? {
            ...box(scroll),
            clientHeight: scroll.clientHeight,
            scrollHeight: scroll.scrollHeight,
            top: scroll.scrollTop,
          }
        : null,
      controls: box(controls),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      selectedLabel: box(dialog.ownerDocument.querySelector(".stage3d-label.is-selected")),
    };
  });
  check(
    Boolean(layout.scroll) &&
      Boolean(layout.controls) &&
      layout.controls.y + layout.controls.h <= layout.sheet.y + layout.sheet.h + 1 &&
      layout.scroll.clientHeight >= 100 &&
      layout.scroll.scrollHeight > layout.scroll.clientHeight,
    `${width}x${height}: guide drawer has a scrollable body and reachable controls, not a squeezed footer`,
  );
  check(
    layout.scrollWidth <= layout.innerWidth + 1,
    `${width}x${height}: no horizontal page overflow`,
  );
  await page.locator("#overlay .beginner-scroll").evaluate((scroll) => {
    scroll.scrollTop = scroll.scrollHeight;
  });
  const scrolledTop = await page
    .locator("#overlay .beginner-scroll")
    .evaluate((scroll) => scroll.scrollTop);
  check(scrolledTop > 0, `${width}x${height}: drawer body actually scrolls in a touch context`);
  await page.locator("#overlay .beginner-scroll").evaluate((scroll) => {
    scroll.scrollTop = 0;
  });
  await checkMobileTargets(page, `${width}x${height}`);
  await new Promise((resolve) => setTimeout(resolve, 50));
  const labelAfter = await page.evaluate(() => {
    const label = document.querySelector(".stage3d-label.is-selected");
    if (!label) return null;
    const rect = label.getBoundingClientRect();
    return { bottom: rect.bottom };
  });
  const sheetTop = (await page.locator(".beginner-sheet").boundingBox())?.y ?? 0;
  if (width === 390) {
    check(
      Boolean(labelAfter) && labelAfter.bottom <= sheetTop + 1,
      "390x844: the current selected Chinese role stays visible above the guide sheet",
    );
  }
  if (fullFlow) {
    await guide(page).locator(".term-link").first().tap();
    await guide(page).locator(".term-card").waitFor();
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".term-card"));
    check(
      (await guide(page).locator(".term-card").count()) === 0 &&
        (await activeTermIsRevealed(page)) &&
        (await page.locator("dialog#overlay").evaluate((el) => el.open)) === true &&
        (await page.locator('.app-shell[data-guide="true"]').count()) === 1,
      `${width}x${height}: Escape closes a term card and restores its word without exiting the open guide sheet`,
    );
    await walkGuideToComplete(page);
    check(
      (await guide(page).locator(".guide-complete").count()) === 1 &&
        (await guide(page).locator(".guide-complete-mapping li").count()) === 4,
      `${width}x${height}: the complete six-station guide can be finished on a phone`,
    );
    if (width === 390) {
      await page
        .locator('.beginner-panel:visible .guide-complete-actions [data-action="guide-continue-lesson"]')
        .click();
      await page.waitForSelector("dialog#overlay[open] .detail-sheet");
      check(
        (await page.locator(".detail-sheet").innerText()).includes("检测插卡") &&
          (await page.locator('.app-shell[data-guide="true"]').count()) === 0,
        "390x844: 进入已有五步读卡 leaves the guide and opens the existing first lesson step",
      );
    } else {
      await clickGuide(page, '[data-action="guide-exit"]');
      await page.waitForFunction(() => !document.querySelector('.app-shell[data-guide="true"]'));
      check(
        (await page.locator(".board-svg, .stage3d-canvas").count()) >= 1 &&
          (await page.locator("dialog#overlay").evaluate((el) => el.open)) === false,
        `${width}x${height}: exit restores the phone board and closes the sheet`,
      );
    }
  } else {
    await clickGuide(page, '[data-action="guide-start-scene"]');
    await waitHostSelection(page, "pmic-rk817");
    check(
      (await guide(page).locator(".guide-role-card h3").innerText()) === "供电",
      "844x390 landscape: the first guide action and step controls remain usable",
    );
  }
  await context.close();
}

/* ------------------------------------------------------------------ *
 * No WebGL2: text fallback still completes the whole T03A route       *
 * ------------------------------------------------------------------ */
{
  const { context, page } = await newPage(1280, 720, false, () => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === "webgl2") return null;
      return original.call(this, type, ...args);
    };
  });
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.waitForSelector("dialog#overlay[open] .welcome-sheet");
  await page.locator('[data-action="welcome-start"]').click();
  await page.waitForSelector('.app-shell[data-guide="true"]');
  await waitQuestion(page, "这块小电脑能做什么");
  check(
    (await page.locator(".board-svg").count()) === 1 &&
      (await page.locator(".stage3d-canvas").count()) === 0 &&
      (await page.locator(".stage-fallback-note").innerText()).includes("WebGL2"),
    "no-WebGL2: the same guide opens on the data-driven 2D board",
  );
  const beforeClass = await page.locator(".board-wrap").getAttribute("class");
  check(
    beforeClass.includes("beginner-hide-labels") &&
      (await page.locator(".board-wrap").evaluate((el) => {
        const label = el.querySelector(".chip-label, .callout");
        return label ? getComputedStyle(label).opacity : "no-label";
      })) === "0",
    "no-WebGL2: guided mode starts with Chinese role only and hides raw 2D labels",
  );
  await page.locator('[data-action="toggle-refdes"]').click();
  await page.waitForFunction(
    () => !document.querySelector(".board-wrap")?.classList.contains("beginner-hide-labels"),
  );
  const afterClass = await page.locator(".board-wrap").getAttribute("class");
  check(
    !afterClass.includes("beginner-hide-labels") &&
      (await page.locator(".board-wrap").evaluate((el) => {
        const label = el.querySelector(".callout-text, .chip-label");
        return label ? getComputedStyle(label).opacity : "no-label";
      })) !== "0",
    "no-WebGL2: 显示位号 reveals the 2D labels instead of being a dead control",
  );
  await page.locator('[data-action="toggle-refdes"]').click();
  await walkGuideToComplete(page);
  check(
    (await page.locator(".guide-complete").count()) === 1 &&
      (await page.locator(".guide-complete-mapping li").count()) === 4,
    "no-WebGL2: a text-first learner completes all six stations and the four-way quiz",
  );
  await clickGuide(page, '[data-action="guide-exit"]');
  await page.waitForFunction(() => !document.querySelector('.app-shell[data-guide="true"]'));
  await page.locator('[data-action="open-search"]').click();
  await page.waitForSelector("dialog#overlay[open] .lookup-sheet");
  await page.locator("#designator-search").fill("R146");
  await page.waitForFunction(() =>
    [...document.querySelectorAll("#overlay details.lookup-small")].some(
      (entry) => !entry.hidden && entry.querySelector("summary")?.textContent?.includes("R146"),
    ),
  );
  check(
    (await page.locator("#overlay [data-search-count]").innerText()).includes("1") &&
      (await page.locator(".stage3d-canvas").count()) === 0,
    "no-WebGL2: designator search still finds a fine-part refdes and explanation",
  );
  await context.close();
}

/* Configuration switch: the optional eMMC is never described as fitted when off. */
{
  const { context, page } = await newPage(1280, 720);
  await page.goto(`${baseUrl}#view=2d&variant=not-installed`, { waitUntil: "networkidle" });
  await page.waitForSelector(".board-svg");
  check(
    (await page.locator(".catalog-panel .variant-value").innerText()) === "无 eMMC" &&
      (await page.locator("dialog#overlay[open]").count()) === 0,
    "variant=not-installed opens the board directly with the optional eMMC reported absent",
  );
  await page.locator('[data-action="open-welcome"]').click();
  await page.waitForSelector("dialog#overlay[open] .welcome-sheet");
  await page.locator('[data-action="welcome-start"]').click();
  await page.waitForSelector('.app-shell[data-guide="true"]');
  await waitQuestion(page, "这块小电脑能做什么");
  for (let i = 0; i < 3; i += 1) await clickGuide(page, '[data-action="guide-skip"]');
  await waitQuestion(page, "照片读出来先放在哪");
  const optionalNote = await guide(page).locator(".guide-variant-note").innerText();
  check(
    optionalNote.includes("可选 eMMC") &&
      optionalNote.includes("本配置未选装") &&
      optionalNote.includes("不把它当作实装器件"),
    "with eMMC switched off the guide says the optional device is not fitted and never treats it as populated",
  );
  await context.close();
}

/* Reduced-motion preference keeps the guide's transitions effectively instant. */
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  watch(page, "reduced-motion");
  await openBare(page);
  const motion = await page.locator(".welcome-choice").first().evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      reduces: matchMedia("(prefers-reduced-motion: reduce)").matches,
      durations: `${style.transitionDuration},${style.animationDuration}`
        .split(",")
        .map((value) => parseFloat(value)),
    };
  });
  check(
    motion.reduces && motion.durations.every((duration) => Number.isFinite(duration) && duration < 0.01),
    "the existing prefers-reduced-motion rule also neutralises new welcome/guide transitions",
  );
  await context.close();
}

await browser.close();
if (failures.length) {
  console.error(`FAILED (${failures.length}):`);
  for (const failure of failures) console.error(` - ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`\n${checks}/${checks} checks passed`);
}
