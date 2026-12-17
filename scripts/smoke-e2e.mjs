import { existsSync, readFileSync } from "node:fs";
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
const lessons = JSON.parse(
  readFileSync(
    new URL("../boards/radxa-zero-3w/v1.11/lessons.json", import.meta.url),
    "utf8",
  ),
).lessons;
const lessonSteps = lessons[0].steps;

const browser = await chromium.launch({
  executablePath: edgePath,
  headless: true,
  args: ["--disable-gpu"],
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

async function open(width, height, mobile = false) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => {
    failures.push(`pageerror: ${error.message}`);
    console.error("PAGEERROR", error.message);
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      failures.push(`console: ${message.text()}`);
      console.error("CONSOLE", message.text());
    }
  });
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.waitForSelector(".board-svg");
  return { context, page };
}

async function waitTitle(page, text, scope = ".app-shell") {
  await page.waitForFunction(
    ({ text, scope }) =>
      document.querySelector(`${scope} .detail-title`)?.textContent?.includes(text),
    { text, scope },
  );
}

async function waitState(page, attr, value) {
  await page.waitForFunction(
    ({ attr, value }) => document.querySelector(".app-shell")?.getAttribute(attr) === value,
    { attr, value },
  );
}

async function waitMode(page, value) {
  await waitState(page, "data-mode", value);
}

async function waitSteps(page, label) {
  await page.waitForFunction(
    (label) =>
      document.querySelector(".stepper .is-current .step-label")?.textContent === label,
    label,
  );
}

async function assertDrawerStep(page, index) {
  const step = lessonSteps[index];
  await page.waitForFunction(
    (id) =>
      document.querySelector("#overlay .drawer-step")?.getAttribute("data-step-id") === id,
    step.id,
  );
  const text = await page.locator("#overlay .drawer-step").innerText();
  check(
    text.includes(`读取过程 · 第 ${index + 1} 步 / 共 ${lessonSteps.length} 步`) &&
      text.includes(step.title) &&
      text.includes(step.body),
    `mobile detail drawer shows step ${index + 1} title and body`,
  );
}

async function activeInfo(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    return {
      tag: el?.tagName ?? "",
      action: el?.getAttribute("data-action") ?? "",
      id: el?.getAttribute("data-id") ?? "",
      step: el?.getAttribute("data-step") ?? "",
      side: el?.getAttribute("data-side") ?? "",
    };
  });
}

async function waitDialogOpen(page, kind) {
  await page.waitForFunction(
    (kind) => {
      const dialog = document.querySelector("#overlay");
      return dialog?.open === true && dialog.getAttribute("data-kind") === kind;
    },
    kind,
  );
}

async function waitDialogClosed(page) {
  await page.waitForFunction(() => document.querySelector("#overlay")?.open === false);
}

/* ------------------------------------------------------------------ *
 * Desktop 1280 × 720: directory, flip, evidence, config, steps, keys *
 * ------------------------------------------------------------------ */
{
  const { context, page } = await open(1280, 720);
  await waitMode(page, "lesson");
  await waitTitle(page, "运行内存 RAM");
  check(
    (await page.locator(".doc-label").innerText()) === "V1.11 文档版 · 教学示意",
    "desktop first screen shows V1.11 文档版 · 教学示意",
  );
  check(
    (await page.locator(".detail-question").innerText()).includes("卡里有程序，为什么还要内存？"),
    "first screen asks the U10 question",
  );
  check(
    (await page.locator(".stepper .is-current .step-label").innerText()) === "写入内存",
    "first screen lands on lesson step 4 写入内存",
  );
  check(
    (await page.locator(".board-svg .node.is-selected").count()) === 1 &&
      (await page.locator('.board-svg [data-node-id="lpddr4"].is-selected').count()) === 1,
    "exactly one primary selection on the front board",
  );
  check(
    (await page.locator(".catalog-panel .catalog-item.is-active").count()) === 1 &&
      (await page.locator(".catalog-panel .catalog-item.is-active .catalog-name").innerText()) === "运行内存",
    "module directory highlights the same U10 selection",
  );
  check(
    (await page.locator(".catalog-panel .all-modules-link strong").innerText()) === "24",
    "catalog derives 24 modules from inventory",
  );

  // Evidence dialog: titles, revision, locator and working links; unknown is explicit.
  await page.locator(".detail-panel [data-action='open-sources']").click();
  await waitDialogOpen(page, "sources");
  const sourcesText = await page.locator("#overlay .sources-sheet").innerText();
  check(sourcesText.includes("unknown"), "evidence dialog states the unknown U10 part");
  check(sourcesText.includes("LPDDR4X_1X32bit"), "evidence dialog shows schematic page locator");
  check(
    (await page.locator("#overlay .source-item").count()) >= 5 &&
      (await page.locator("#overlay .source-link").first().getAttribute("href"))?.startsWith("https://"),
    "evidence dialog lists source titles with https links",
  );
  check(
    (await page.locator("#overlay .source-link").first().getAttribute("target")) === "_blank",
    "source links open in a new tab",
  );
  await page.keyboard.press("Escape");
  await waitDialogClosed(page);
  check(
    (await page.locator(".detail-title").innerText()) === "运行内存 RAM",
    "closing evidence returns to the U10 explanation",
  );

  // Board click U1 then U10.
  await page.locator('.board-svg [data-node-id="rk3566"]').click();
  await waitMode(page, "free");
  await waitTitle(page, "主控芯片 RK3566");
  check(
    (await page.locator('.board-svg [data-node-id="rk3566"].is-selected').count()) === 1 &&
      (await page.locator('.catalog-panel .catalog-item[data-id="rk3566"].is-active').count()) === 1,
    "clicking U1 syncs board outline, directory and explanation",
  );
  await page.locator('.board-svg [data-node-id="lpddr4"]').click();
  await waitTitle(page, "运行内存 RAM");
  check(
    (await page.locator('.board-svg [data-node-id="lpddr4"].is-selected').count()) === 1,
    "clicking U10 moves the one primary selection",
  );

  // Select J6 in directory: flip to back, focus J6, distinct card / slot / controller.
  await page.locator('.catalog-panel [data-action="select"][data-id="microsd-slot"]').click();
  await waitState(page, "data-side", "bottom");
  await waitTitle(page, "microSD 卡槽");
  check(
    (await page.locator('.board-svg [data-node-id="microsd-slot"].is-selected').count()) === 1 &&
      (await page.locator('.callout[data-callout-id="microsd-slot"].is-selected').count()) === 1,
    "J6 selected ring and callout appear on the back",
  );
  const j6Lead = await page.locator(".detail-panel .detail-lead").innerText();
  check(
    j6Lead.includes("卡槽只是卡插入的插座") &&
      j6Lead.includes("SDMMC0 控制器") &&
      j6Lead.includes("microSD 卡"),
    "J6 explanation distinguishes slot, on-chip controller and external card",
  );
  const j6Box = await page.locator('.board-svg [data-node-id="microsd-slot"]').boundingBox();
  const u24Box = await page.locator('.board-svg [data-node-id="emmc-optional"]').boundingBox();
  check(
    Boolean(j6Box && u24Box && j6Box.x < u24Box.x),
    "on the back J6 is on the left side and U24 is on the right side",
  );

  // Reload: /board-anatomy/ sub-path, JSON/SVG/scripts and hash state persist.
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector('.app-shell[data-side="bottom"]');
  await waitTitle(page, "microSD 卡槽");
  check(
    (await page.locator('.board-svg [data-node-id="microsd-slot"].is-selected').count()) === 1,
    "reloading the /board-anatomy/ build restores the J6 back-side state from hash",
  );

  // Back to front: no lingering back-side label.
  await page.locator('.side-toggle [data-side="top"]').click();
  await waitState(page, "data-side", "top");
  check(
    (await page.locator('.callout[data-callout-id="microsd-slot"]').count()) === 0 &&
      (await page.locator('.board-svg [data-node-id="microsd-slot"]').count()) === 0,
    "returning to front removes the back-side J6 callout and node",
  );

  // eMMC option off: U24 disappears and a selection of U24 falls back.
  await page.locator('.catalog-panel [data-action="select"][data-id="emmc-optional"]').click();
  await waitState(page, "data-side", "bottom");
  await waitTitle(page, "eMMC");
  check(
    (await page.locator('.board-svg [data-node-id="emmc-optional"].is-selected').count()) === 1,
    "with eMMC fitted U24 is drawn and selectable on the back",
  );
  await page.locator(".catalog-panel .variant-toggle").click();
  await page.waitForFunction(
    () =>
      document.querySelector(".catalog-panel .variant-value")?.textContent === "无 eMMC",
  );
  await waitMode(page, "free");
  await waitState(page, "data-side", "top");
  await waitTitle(page, "运行内存 RAM");
  check(
    (await page.locator('.board-svg [data-node-id="emmc-optional"]').count()) === 0 &&
      (await page.locator('.catalog-panel [data-id="emmc-optional"]').count()) === 0,
    "with eMMC disabled U24 is not drawn or listed and selection falls back",
  );
  check(
    (await page.locator(".catalog-panel .all-modules-link strong").innerText()) === "23",
    "module count follows the current configuration (23)",
  );
  await page.locator(".detail-panel details.engineering summary").click();
  let offCardText = await page.locator(".detail-panel").innerText();
  check(
    offCardText.includes("只有带 eMMC 的装配版还能从 U24 读取") &&
      offCardText.includes("microSD 卡（U24 eMMC 仅装配版适用）") &&
      !offCardText.includes("它和主控 U1 直接协作；程序通常先从 microSD 卡（或 eMMC）读进来。"),
    "eMMC-off U10 copy qualifies U24 as installed-variant-only",
  );
  await page.locator('.catalog-panel [data-action="select"][data-id="rk3566"]').click();
  await waitTitle(page, "主控芯片 RK3566");
  await page.locator(".detail-panel details.engineering summary").click();
  offCardText = await page.locator(".detail-panel").innerText();
  check(
    offCardText.includes("只有带 eMMC 的装配版才连接 U24") &&
      !offCardText.includes("它和内存 U10、microSD 卡槽 J6、eMMC U24、无线模块 U19") &&
      offCardText.includes("SDMMC0/eMMC（p.13）"),
    "eMMC-off U1 copy qualifies U24 while preserving the schematic capability fact",
  );
  await page.locator(".catalog-panel [data-action='open-all']").click();
  await waitDialogOpen(page, "all");
  const allText = await page.locator("#overlay .all-sheet").innerText();
  check(allText.includes("全部模块 · 23 项"), "all-modules dialog title derives count 23");
  check(
    (await page.locator("#overlay .module-list > li").count()) === 23 &&
      (await page.locator('#overlay [data-id="emmc-optional"]').count()) === 0,
    "all-modules rows are 23 and omit U24",
  );
  check(
    (await page.locator("#overlay .module-row.is-list-only").count()) === 3 &&
      allText.includes("microSD 卡（用户自备的可移除存储介质）") &&
      allText.includes("无板载坐标"),
    "no-coordinate records stay list-only explanation rows",
  );
  await page.keyboard.press("Escape");
  await waitDialogClosed(page);

  await page.locator(".catalog-panel .variant-toggle").click();
  await page.waitForFunction(
    () =>
      document.querySelector(".catalog-panel .variant-value")?.textContent === "带 eMMC",
  );
  check(
    (await page.locator(".catalog-panel .all-modules-link strong").innerText()) === "24",
    "re-enabling eMMC restores 24 listed modules",
  );
  await page.locator('.catalog-panel [data-action="select"][data-id="lpddr4"]').click();
  await waitTitle(page, "运行内存 RAM");
  await page.locator(".detail-panel details.engineering summary").click();
  const onCardText = await page.locator(".detail-panel").innerText();
  check(
    onCardText.includes("只有带 eMMC 的装配版还能从 U24 读取") &&
      onCardText.includes("microSD 卡（U24 eMMC 仅装配版适用）"),
    "eMMC-on U10 copy includes the same installed-variant qualification",
  );

  // Non-core modules show the known T01 fields and note, not a fabricated card.
  await page.locator(".catalog-panel [data-action='open-all']").click();
  await waitDialogOpen(page, "all");
  await page.locator('#overlay .all-sheet [data-action="select"][data-id="pmic-rk817"]').click();
  await waitDialogClosed(page);
  await waitMode(page, "free");
  await waitTitle(page, "RK817-5");
  check(
    (await page.locator(".detail-panel .known-note").count()) === 1 &&
      (await page.locator(".detail-panel .known-note").innerText()).includes("RK817-5") &&
      (await page.locator(".detail-panel .known-facts").innerText()).includes("U9") &&
      (await page.locator(".detail-panel .engineering").count()) === 0,
    "a non-core item from all-modules shows known inventory content without a fake full card",
  );

  // Lesson steps: both directions, boundaries, side and focus.
  await page.locator('.stepper [data-action="goto-step"][data-step="0"]').click();
  await waitSteps(page, "检测插卡");
  await waitState(page, "data-side", "bottom");
  await waitTitle(page, "microSD 卡槽");
  check(
    (await page.locator(".detail-panel [data-action='prev-step']").isDisabled()) &&
      (await page.locator(".detail-panel [data-action='next-step']").isEnabled()),
    "step 1 has a disabled previous and enabled next",
  );
  check(
    (await page.locator(".lesson-caption").innerText()).includes("先决条件"),
    "step 1 copy says card detection is only a prerequisite",
  );
  const stepTitles = ["检测插卡", "主控发出命令", "卡返回数据", "写入内存", "CPU 访问"];
  for (let i = 1; i < stepTitles.length; i += 1) {
    await page.locator(".detail-panel [data-action='next-step']").click();
    await waitSteps(page, stepTitles[i]);
  }
  await waitTitle(page, "主控芯片 RK3566");
  check(
    (await page.locator('.board-svg .node.is-selected').count()) === 1 &&
      (await page.locator('.board-svg [data-node-id="rk3566"].is-selected').count()) === 1,
    "step 5 focuses U1/RK3566 with one selected node",
  );
  check(
    (await page.locator(".detail-panel .btn-next").isDisabled()) &&
      (await page.locator(".detail-panel .btn-next").innerText()).includes("已到最后一步"),
    "last step disables next with an explicit boundary label",
  );
  await page.locator(".detail-panel [data-action='prev-step']").click();
  await waitSteps(page, "写入内存");
  await waitTitle(page, "运行内存 RAM");
  check(
    (await page.locator(".lesson-caption").innerText()).includes("同一颗 SoC 被经过两次"),
    "step 4 copy highlights the SoC twice and avoids a slot-to-RAM short cut",
  );
  check(
    (await page.locator('.board-svg [data-node-id="rk3566"].is-path').count()) === 1,
    "step 4 marks the SoC as part of the logical path",
  );

  // Keyboard: reset -> Tab x3 to J6 -> Enter selects and flips -> Esc returns.
  await page.locator(".reset-button").click();
  await waitMode(page, "lesson");
  await waitTitle(page, "运行内存 RAM");
  check((await activeInfo(page)).action === "reset", "reset button receives focus after reset");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const focusedJ6 = await activeInfo(page);
  check(
    focusedJ6.action === "select" && focusedJ6.id === "microsd-slot",
    "three Tabs from reset reach the J6 directory entry",
  );
  await page.keyboard.press("Enter");
  await waitState(page, "data-side", "bottom");
  await waitTitle(page, "microSD 卡槽");
  check(true, "Enter on the focused J6 entry selects it and flips to the back");
  await page.keyboard.press("Escape");
  await waitMode(page, "lesson");
  await waitTitle(page, "运行内存 RAM");
  check(
    (await page.locator(".stepper .is-current .step-label").innerText()) === "写入内存",
    "Esc with no dialog returns from free exploration to the first-screen lesson state",
  );
  const hashPage = await context.newPage();
  await hashPage.goto(`${baseUrl}#variant=not-installed`, { waitUntil: "networkidle" });
  await hashPage.waitForSelector(".board-svg");
  await waitSteps(hashPage, "写入内存");
  check(
    (await hashPage.locator(".detail-title").innerText()) === "运行内存 RAM" &&
      (await hashPage.locator(".catalog-panel .variant-value").innerText()) === "无 eMMC",
    "hash with variant only (t absent) keeps the default lesson step 4",
  );
  await hashPage.goto(`${baseUrl}#variant=not-installed&t=0`, { waitUntil: "networkidle" });
  await hashPage.waitForSelector(".board-svg");
  await waitSteps(hashPage, "检测插卡");
  check(
    (await hashPage.locator(".detail-title").innerText()) === "microSD 卡槽" &&
      (await hashPage.locator(".detail-panel .btn-prev").isDisabled()),
    "hash with explicit t=0 still opens the first step",
  );
  await hashPage.close();
  await context.close();
}

/* ------------------------------------------------------------------ *
 * Mobile 390 × 844: drawers, tap targets, focus stays visible        *
 * ------------------------------------------------------------------ */
{
  const { context, page } = await open(390, 844, true);
  await waitDialogOpen(page, "detail");
  await waitTitle(page, "运行内存 RAM", "#overlay");
  await assertDrawerStep(page, 3);
  const nodeBox = await page.locator('.board-svg [data-node-id="lpddr4"]').boundingBox();
  const sheetBox = await page.locator("#overlay .detail-sheet").boundingBox();
  check(
    Boolean(nodeBox && sheetBox && nodeBox.y + nodeBox.height <= sheetBox.y),
    "mobile detail sheet does not cover the selected U10 node",
  );

  const smallTargets = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll("button, summary, a[href], input[type=checkbox]")].filter((button) => {
      const rect = button.getBoundingClientRect();
      const style = getComputedStyle(button);
      return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden";
    });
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
    `all visible mobile buttons are at least 44px (found ${JSON.stringify(smallTargets)})`,
  );

  await page.keyboard.press("Escape");
  await waitDialogClosed(page);
  await page.locator('[data-action="open-catalog"]').click();
  await waitDialogOpen(page, "catalog");
  check(
    (await page.locator("#overlay .catalog-sheet .catalog-item").count()) === 8,
    "mobile catalog drawer exposes the primary module entries",
  );
  await page.locator('#overlay .catalog-sheet [data-action="select"][data-id="microsd-slot"]').click();
  await waitDialogOpen(page, "detail");
  await waitTitle(page, "microSD 卡槽", "#overlay");
  await waitState(page, "data-side", "bottom");
  const j6Box = await page.locator('.board-svg [data-node-id="microsd-slot"]').boundingBox();
  const j6Sheet = await page.locator("#overlay .detail-sheet").boundingBox();
  check(
    Boolean(j6Box && j6Sheet && j6Box.y + j6Box.height <= j6Sheet.y),
    "choosing J6 in the mobile directory flips back and leaves J6 visible above the sheet",
  );
  check(
    (await page.locator("#overlay .detail-drawer-body .detail-lead").innerText()).includes("SDMMC0 控制器"),
    "mobile J6 detail names the on-chip controller",
  );

  // Evidence is reachable from the mobile sheet with 44px source links.
  await page.locator("#overlay .detail-drawer-body .evidence-button").click();
  await waitDialogOpen(page, "sources");
  const mobileSourceTargets = await page.evaluate(() => {
    const items = [...document.querySelectorAll("#overlay button, #overlay a[href], #overlay summary")];
    return items
      .map((element) => {
        const rect = element.getBoundingClientRect();
        return {
          label: element.getAttribute("aria-label") ?? element.textContent?.trim().slice(0, 18) ?? "",
          w: Math.round(rect.width),
          h: Math.round(rect.height),
        };
      })
      .filter((entry) => entry.w > 0 && entry.h > 0 && (entry.w < 44 || entry.h < 44));
  });
  check(
    (await page.locator("#overlay .sources-sheet .source-link").count()) >= 1 &&
      mobileSourceTargets.length === 0,
    `mobile evidence links are present and at least 44px (${JSON.stringify(mobileSourceTargets)})`,
  );
  await page.keyboard.press("Escape");
  await waitDialogClosed(page);
  await page.locator('[data-action="open-detail"]').click();
  await waitDialogOpen(page, "detail");
  await waitTitle(page, "microSD 卡槽", "#overlay");

  // Step playback from within the bottom sheet stays open and updates in place.
  await page.locator("#overlay [data-action='start-lesson']").click();
  await page.waitForFunction(
    () => document.querySelector(".app-shell")?.getAttribute("data-mode") === "lesson",
  );
  await waitTitle(page, "microSD 卡槽", "#overlay");
  await assertDrawerStep(page, 0);
  const firstStepText = await page.locator("#overlay .drawer-step").innerText();
  check(
    firstStepText.includes("不代表程序已经进入内存"),
    "mobile step 1 says card detection is not proof that data is already in RAM",
  );
  for (let index = 1; index < lessonSteps.length; index += 1) {
    await page.locator("#overlay .detail-drawer-body [data-action='next-step']").click();
    await page.waitForFunction(
      (label) =>
        document.querySelector(".stepper .is-current .step-label")?.textContent === label,
      lessonSteps[index].label,
    );
    await assertDrawerStep(page, index);
  }
  check(
    (await page.locator("#overlay .detail-drawer-body .detail-title").innerText()) === "主控芯片 RK3566" &&
      (await page.locator("#overlay .detail-drawer-body .btn-next").isDisabled()),
    "mobile sheet advances to final CPU step and exposes its disabled next boundary",
  );
  for (let index = lessonSteps.length - 2; index >= 0; index -= 1) {
    await page.locator("#overlay .detail-drawer-body [data-action='prev-step']").click();
    await page.waitForFunction(
      (label) =>
        document.querySelector(".stepper .is-current .step-label")?.textContent === label,
      lessonSteps[index].label,
    );
    await assertDrawerStep(page, index);
  }
  check(
    (await page.locator("#overlay .detail-drawer-body .btn-prev").isDisabled()) &&
      (await page.locator("#overlay .drawer-step").getAttribute("data-step-id")) === "detect-card",
    "mobile sheet returns through the open drawer to step 1 with previous disabled",
  );

  await page.keyboard.press("Escape");
  await waitDialogClosed(page);
  await page.locator('[data-action="open-catalog"]').click();
  await waitDialogOpen(page, "catalog");
  await page.locator('#overlay .catalog-sheet [data-action="open-all"]').click();
  await waitDialogOpen(page, "all");
  check(
    (await page.locator("#overlay .all-sheet .overlay-header h2").innerText()).includes("全部模块 · 24 项"),
    "mobile all-modules drawer derives 24 entries",
  );
  await page.locator('#overlay .all-sheet [data-action="select"][data-id="rk3566"]').click();
  await waitDialogOpen(page, "detail");
  await waitMode(page, "free");
  await waitTitle(page, "主控芯片 RK3566", "#overlay");
  check(true, "mobile choosing U1 from all-modules opens its detail drawer");
  await page.keyboard.press("Escape");
  await waitDialogClosed(page);
  await context.close();
}

await browser.close();

console.log(`\n${checks - failures.length}/${checks} checks passed`);
if (failures.length > 0) {
  console.error(`FAILED (${failures.length}):`);
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
