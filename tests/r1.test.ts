import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { loadCatalogFromDisk, type DiskCatalog } from "../src/disk";
import {
  getInitialState,
  goToStep,
  previousStep,
  selectItem,
  setVariant,
  stateFromHash,
} from "../src/state";
import { renderApp, renderOverlay } from "../src/render";
import type { AppState, RevisionData } from "../src/types";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
let catalog: DiskCatalog;
let data: RevisionData;
let board: (typeof catalog.index.boards)[number];
let initial: AppState;

beforeAll(() => {
  catalog = loadCatalogFromDisk(repoRoot);
  data = catalog.revisions[0];
  board = catalog.index.boards[0];
  initial = getInitialState(data);
});

function contextFor(state: AppState) {
  return { board, data, state };
}

describe("T02-R1 mobile lesson drawer", () => {
  it("shows the active step number, title and body in addition to device info", () => {
    const lesson = data.lessons[0];
    for (const [index, step] of lesson.steps.entries()) {
      const state = goToStep(initial, data, index);
      const html = renderOverlay({ type: "detail" }, contextFor(state));
      expect(html).toContain(`data-step-id="${step.id}"`);
      expect(html).toContain(`读取过程 · 第 ${index + 1} 步 / 共 ${lesson.steps.length} 步`);
      expect(html).toContain(`<h3 class="drawer-step-title">${step.title}</h3>`);
      expect(html).toContain(`<p class="drawer-step-body">${step.body}</p>`);
      // The drawer still renders the selected device's explanation too.
      expect(html).toContain('class="detail-scroll"');
      expect(html).toContain(`class="detail-title"`);
    }
    const first = renderOverlay(
      { type: "detail" },
      contextFor(goToStep(initial, data, 0)),
    );
    expect(first).toContain("不代表程序已经进入内存");
    const third = renderOverlay(
      { type: "detail" },
      contextFor(goToStep(initial, data, 2)),
    );
    expect(third).toContain("卡在 CMD 上回响应");
  });

  it("updates the step banner when stepping backwards and hides it in free exploration", () => {
    const stepThree = goToStep(initial, data, 2);
    const back = previousStep(stepThree, data);
    const backHtml = renderOverlay({ type: "detail" }, contextFor(back));
    expect(back).toMatchObject({ t: 1, selection: "sdmmc0-host", side: "top" });
    expect(backHtml).toContain('data-step-id="send-command"');
    expect(backHtml).toContain(data.lessons[0].steps[1].body);
    expect(backHtml).not.toContain('data-step-id="card-returns"');
    const free = selectItem(initial, data, "rk3566");
    const freeHtml = renderOverlay({ type: "detail" }, contextFor(free));
    expect(freeHtml).not.toContain('class="drawer-step"');
    expect(freeHtml).not.toContain("读取过程 · 第");
  });
});

describe("T02-R1 eMMC configuration copy", () => {
  it("qualifies U24 as installed-variant-only in U1 and U10 copy while retaining capability facts", () => {
    const installed = selectItem(initial, data, "rk3566");
    const notInstalled = setVariant(initial, data, "not-installed");
    const variants = [installed, notInstalled];
    for (const state of variants) {
      const u1 = renderApp(contextFor({ ...state, selection: "rk3566", side: "top" }));
      expect(u1).toContain("只有带 eMMC 的装配版才连接 U24");
      expect(u1).not.toContain("它和内存 U10、microSD 卡槽 J6、eMMC U24、无线模块 U19");
      // The schematic capability description is kept, independent of the SKU.
      expect(u1).toContain("SDMMC0/eMMC（p.13）");
      const u10 = renderApp(contextFor({ ...state, selection: "lpddr4", side: "top" }));
      expect(u10).toContain("只有带 eMMC 的装配版还能从 U24 读取");
      expect(u10).toContain("microSD 卡（U24 eMMC 仅装配版适用）");
      expect(u10).not.toContain("它和主控 U1 直接协作；程序通常先从 microSD 卡（或 eMMC）读进来。");
      expect(u10).toContain("microSD 与 eMMC 是块存储，不能替代 RAM");
    }
  });

  it("keeps selection fallback when the fitted U24 disappears from the configured board", () => {
    const selectedU24 = selectItem(initial, data, "emmc-optional");
    expect(selectedU24).toMatchObject({ selection: "emmc-optional", side: "bottom" });
    const off = setVariant(selectedU24, data, "not-installed");
    expect(off).toMatchObject({
      variant: "not-installed",
      selection: "lpddr4",
      side: "top",
      mode: "free",
    });
    const offU1 = selectItem(off, data, "rk3566");
    expect(renderApp(contextFor(offU1))).toContain("只有带 eMMC 的装配版才连接 U24");
  });
});

describe("T02-R1 hash default regression", () => {
  it("keeps the default step when t is absent or empty, and honors an explicit t=0", () => {
    const onlyVariant = stateFromHash("#variant=not-installed", initial, data);
    expect(onlyVariant).toMatchObject({
      variant: "not-installed",
      mode: "lesson",
      t: 3,
      selection: "lpddr4",
      side: "top",
    });
    const emptyT = stateFromHash("#variant=not-installed&t=", initial, data);
    expect(emptyT).toMatchObject({ t: 3, selection: "lpddr4", side: "top" });
    const explicitZero = stateFromHash("#variant=not-installed&t=0", initial, data);
    expect(explicitZero).toMatchObject({
      t: 0,
      selection: "microsd-slot",
      side: "bottom",
      mode: "lesson",
    });
    const freeMissingT = stateFromHash(
      "#variant=not-installed&mode=free&selection=rk3566&side=top",
      initial,
      data,
    );
    expect(freeMissingT).toMatchObject({ t: 3, selection: "rk3566", mode: "free" });
  });
});
