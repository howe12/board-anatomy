import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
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
const outDir = resolve("docs/screenshots");
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: edgePath,
  headless: true,
  args: ["--hide-scrollbars"],
});

async function openBare(width, height, mobile = false, initScript = null) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
  });
  if (initScript) await context.addInitScript(initScript);
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error("PAGEERROR", error.message));
  page.on("console", (message) => {
    if (message.type() === "error") console.error("CONSOLE", message.text());
  });
  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.waitForSelector("dialog#overlay[open] .welcome-sheet");
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

async function snap(page, name) {
  const file = resolve(outDir, name);
  await page.screenshot({ path: file, animations: "disabled" });
  console.log("screenshot", name);
}

function guide(page) {
  return page.locator(".beginner-panel").filter({ visible: true });
}

async function clickGuide(page, selector, pause = 180) {
  await guide(page).locator(selector).click();
  await page.waitForTimeout(pause);
}

async function startGuide(page) {
  await page.locator('[data-action="welcome-start"]').click();
  await page.waitForSelector('.app-shell[data-guide="true"]');
  await page.waitForTimeout(550);
}

/* Desktop: welcome, future preview, six stations, wrong quiz, complete, search. */
{
  const { context, page } = await openBare(1280, 720);
  await page.waitForTimeout(450);
  await snap(page, "t03a-desktop-1280x720-welcome.png");
  await page.locator('[data-action="welcome-future"]').click();
  await page.waitForSelector(".welcome-sheet .route-preview");
  await page.waitForTimeout(160);
  await snap(page, "t03a-desktop-1280x720-future-preview.png");
  await page.locator('[data-action="welcome-home"]').click();
  await page.waitForSelector(".welcome-choice");
  await startGuide(page);
  await snap(page, "t03a-desktop-1280x720-guide-start.png");

  await clickGuide(page, '[data-action="guide-start-scene"]', 550);
  await snap(page, "t03a-desktop-1280x720-guide-scene.png");
  for (let i = 0; i < 4; i += 1) await clickGuide(page, '[data-action="guide-next"]', 200);
  await clickGuide(page, '[data-action="guide-next"]', 200);
  await clickGuide(page, '[data-action="guide-answer"][data-id="microsd-slot"]', 650);
  await snap(page, "t03a-desktop-1280x720-guide-slot.png");

  await clickGuide(page, '[data-action="guide-next"]', 200);
  await clickGuide(page, '[data-action="guide-answer"][data-id="rk3566"]', 450);
  await page.waitForSelector(".soc-chip-part");
  await snap(page, "t03a-desktop-1280x720-guide-soc.png");
  await clickGuide(page, '[data-action="guide-next"]', 200);
  await clickGuide(page, '[data-action="guide-answer"][data-id="lpddr4"]', 400);
  await snap(page, "t03a-desktop-1280x720-guide-runtime.png");

  await clickGuide(page, '[data-action="guide-next"]', 200);
  await clickGuide(page, '[data-action="guide-pick-small"][data-kind="capacitor"]', 300);
  await snap(page, "t03a-desktop-1280x720-guide-small-c160.png");
  await clickGuide(page, '[data-action="guide-pick-small"][data-kind="resistor"]', 350);
  await snap(page, "t03a-desktop-1280x720-guide-small-r146.png");

  await clickGuide(page, '[data-action="guide-next"]', 250);
  await clickGuide(page, '[data-action="guide-quiz-answer"][data-target="slot"]', 350);
  await snap(page, "t03a-desktop-1280x720-guide-quiz-wrong.png");
  await clickGuide(page, '[data-action="guide-quiz-answer"][data-target="card"]', 250);
  for (const answer of ["slot", "soc", "ram"]) {
    await clickGuide(page, '[data-action="guide-next"]', 180);
    await clickGuide(
      page,
      `[data-action="guide-quiz-answer"][data-target="${answer}"]`,
      250,
    );
  }
  await clickGuide(page, '[data-action="guide-next"]', 300);
  await page.waitForSelector(".guide-complete");
  await snap(page, "t03a-desktop-1280x720-guide-complete.png");

  await clickGuide(page, '[data-action="guide-exit"]', 300);
  await page.waitForFunction(() => !document.querySelector('.app-shell[data-guide="true"]'));
  await page.locator('[data-action="open-search"]').click();
  await page.waitForSelector("dialog#overlay[open] .lookup-sheet");
  await page.locator("#designator-search").fill("RK3566");
  await page.waitForTimeout(220);
  await snap(page, "t03a-desktop-1280x720-search.png");
  await context.close();
}

/* Phones: welcome, guide sheet, scrolled guide after flipping to the slot. */
{
  const { context, page } = await openBare(390, 844, true);
  await page.waitForTimeout(250);
  await snap(page, "t03a-mobile-390x844-welcome.png");
  await startGuide(page);
  await snap(page, "t03a-mobile-390x844-guide-start.png");
  await clickGuide(page, '[data-action="guide-start-scene"]', 450);
  await snap(page, "t03a-mobile-390x844-guide-role.png");
  for (let i = 0; i < 4; i += 1) await clickGuide(page, '[data-action="guide-next"]', 120);
  await clickGuide(page, '[data-action="guide-next"]', 150);
  await clickGuide(page, '[data-action="guide-answer"][data-id="microsd-slot"]', 550);
  await snap(page, "t03a-mobile-390x844-guide-slot.png");
  await context.close();
}

for (const [width, height, name] of [
  [320, 568, "t03a-small-320x568-guide.png"],
  [844, 390, "t03a-landscape-844x390-guide.png"],
]) {
  const { context, page } = await openBare(width, height, true);
  await startGuide(page);
  await snap(page, name);
  await context.close();
}

/* No WebGL2: the same guide opens on the data-driven 2D board. */
{
  const { context, page } = await openBare(1280, 720, false, () => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === "webgl2") return null;
      return original.call(this, type, ...args);
    };
  });
  await startGuide(page);
  await clickGuide(page, '[data-action="guide-start-scene"]', 350);
  await snap(page, "t03a-fallback-1280x720-guide.png");
  await context.close();
}

await browser.close();
console.log("T03A screenshots captured.");
