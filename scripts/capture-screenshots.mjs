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

async function openPage(width, height, mobile = false, hash = "", waitSelector = ".board-svg") {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => console.error("PAGEERROR", error.message));
  page.on("console", (message) => {
    if (message.type() === "error") console.error("CONSOLE", message.text());
  });
  await page.goto(baseUrl + hash, { waitUntil: "networkidle" });
  await page.waitForSelector(waitSelector);
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

async function snap(page, name) {
  const file = resolve(outDir, name);
  await page.screenshot({ path: file, animations: "disabled" });
  console.log("screenshot", file);
}

{
  const { context, page } = await openPage(1280, 720, false, "#view=2d");
  await snap(page, "t02-desktop-1280x720-u10.png");
  await page
    .locator('.catalog-panel [data-action="select"][data-id="microsd-slot"]')
    .click();
  await page.waitForSelector('.app-shell[data-side="bottom"]');
  await page.waitForTimeout(120);
  await snap(page, "t02-desktop-1280x720-back-j6.png");
  await context.close();
}

{
  const { context, page } = await openPage(1600, 960, false, "#view=2d");
  await snap(page, "t02-desktop-1600x960-u10.png");
  await context.close();
}

{
  const { context, page } = await openPage(390, 844, true, "#view=2d");
  await page.waitForSelector("dialog#overlay[open] .detail-sheet");
  await page.waitForTimeout(120);
  await snap(page, "t02-mobile-390x844-detail-u10.png");
  await context.close();
}

for (const [hash, name, stepId] of [
  ["#view=2d&t=0", "t02-mobile-390x844-step1-detect.png", "detect-card"],
  ["#view=2d&t=2", "t02-mobile-390x844-step3-card-data.png", "card-returns"],
]) {
  const { context, page } = await openPage(390, 844, true, hash);
  await page.waitForSelector(`dialog#overlay[open] .drawer-step[data-step-id="${stepId}"]`);
  await page.waitForTimeout(120);
  await snap(page, name);
  await context.close();
}

/* T03: the same page data rendered by the Three.js stage. */
{
  const { context, page } = await openPage(
    1280,
    720,
    false,
    "#view=3d",
    '.stage3d-host[data-ready="true"]',
  );
  await page.locator('.catalog-panel [data-action="select"][data-id="lpddr4"]').click();
  await page.waitForFunction(
    () => document.querySelector(".stage3d-host")?.getAttribute("data-lifted-id") === "lpddr4",
  );
  await page.waitForTimeout(520);
  await snap(page, "t03-desktop-1280x720-u10-lifted.png");
  await page.locator('.catalog-panel [data-action="select"][data-id="microsd-slot"]').click();
  await page.waitForFunction(
    () => document.querySelector(".stage3d-host")?.getAttribute("data-lifted-id") === "microsd-slot",
  );
  await page.waitForTimeout(760);
  await snap(page, "t03-desktop-1280x720-back-j6-lifted.png");
  await context.close();
}

{
  const { context, page } = await openPage(
    1600,
    960,
    false,
    "#view=3d",
    '.stage3d-host[data-ready="true"]',
  );
  await page.locator('.catalog-panel [data-action="select"][data-id="lpddr4"]').click();
  await page.waitForTimeout(520);
  await snap(page, "t03-desktop-1600x960-u10-lifted.png");
  await context.close();
}

{
  const { context, page } = await openPage(
    390,
    844,
    true,
    "#view=3d",
    '.stage3d-host[data-ready="true"]',
  );
  await page.waitForSelector("dialog#overlay[open] .detail-sheet");
  await page.waitForTimeout(250);
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.querySelector("#overlay")?.open === false);
  const probe = await page.locator('.stage3d-probe[data-probe-id="lpddr4"]').boundingBox();
  if (probe) await page.mouse.click(probe.x + 0.5, probe.y + 0.5);
  await page.waitForSelector("dialog#overlay[open] .detail-sheet");
  await page.waitForFunction(
    () => document.querySelector(".stage3d-host")?.getAttribute("data-lifted-id") === "lpddr4",
  );
  await page.waitForTimeout(520);
  await snap(page, "t03-mobile-390x844-u10-lifted-detail.png");
  await context.close();
}

await browser.close();
