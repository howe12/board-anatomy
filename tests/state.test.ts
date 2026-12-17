import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { renderApp } from "../src/render";
import { renderBoardSvg } from "../src/boardSvg";
import { loadCatalogFromDisk, type DiskCatalog } from "../src/disk";
import {
  canGoNext,
  canGoPrevious,
  enterLessonFromFree,
  frameFromBackDisplay,
  frameToBackDisplay,
  getInitialState,
  getLesson,
  getListedItems,
  getPrimaryItems,
  goToStep,
  nextStep,
  previousStep,
  resetState,
  selectItem,
  serializeHash,
  setSide,
  setVariant,
  stateFromHash,
} from "../src/state";
import type { AppState, RevisionData } from "../src/types";
import { validateState } from "../src/validate";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
let catalog: DiskCatalog;
let data: RevisionData;
let initial: AppState;

beforeAll(() => {
  catalog = loadCatalogFromDisk(repoRoot);
  data = catalog.revisions[0];
  initial = getInitialState(data);
});

describe("boardFrame and mirroring", () => {
  it("records placement W, nominal size and DXF outline difference", () => {
    const frame = data.revision.boardFrame;
    expect(frame.unit).toBe("mm");
    expect(frame.width).toBe(65.014476);
    expect(frame.height).toBe(30.005514);
    expect(frame.nominal).toEqual({ width: 65, height: 30 });
    expect(frame.dxfOutline).toEqual({ width: 65.001648, height: 30.005528 });
    expect(frame.width - frame.nominal.width).toBeCloseTo(0.014476, 9);
    expect(frame.dxfOutline.width - frame.nominal.width).toBeCloseTo(0.001648, 9);
    expect(frame.axes).toEqual({ x: "right", y: "down" });
    expect(frame.precisionMm).toBe(0.01);
    expect(frame.sources).toEqual(["top-smb-v111", "dxf-v111-2d", "brief-1.12"]);
  });

  it("applies x' = W - x once on back display and round-trips without drift", () => {
    const frame = data.revision.boardFrame;
    const j6 = data.inventory.find((item) => item.id === "microsd-slot")!;
    const u24 = data.inventory.find((item) => item.id === "emmc-optional")!;
    expect(j6.positionMm).not.toBeNull();
    expect(u24.positionMm).not.toBeNull();
    const j6Front = j6.positionMm!;
    const u24Front = u24.positionMm!;
    const j6Back = frameToBackDisplay(j6Front, frame);
    const u24Back = frameToBackDisplay(u24Front, frame);
    expect(j6Back.x).toBeCloseTo(10.064476, 9);
    expect(j6Back.y).toBeCloseTo(j6Front.y, 12);
    expect(u24Back.x).toBeCloseTo(48.654476, 9);
    expect(j6Front.x).toBeGreaterThan(frame.width / 2);
    expect(j6Back.x).toBeLessThan(frame.width / 2);
    expect(u24Front.x).toBeLessThan(frame.width / 2);
    expect(u24Back.x).toBeGreaterThan(frame.width / 2);
    const roundTrip = frameFromBackDisplay(j6Back, frame);
    expect(roundTrip.x).toBeCloseTo(j6Front.x, 10);
    expect(roundTrip.y).toBeCloseTo(j6Front.y, 12);
    let point = j6Front;
    for (let index = 0; index < 12; index += 1) point = frameToBackDisplay(point, frame);
    expect(point.x).toBeCloseTo(j6Front.x, 9);
    expect(point.y).toBe(j6Front.y);
  });
});

describe("the single application state", () => {
  it("opens on front, U10, lesson step 4 with one selection", () => {
    expect(initial).toMatchObject({
      board: "radxa-zero-3w",
      revision: "v1.11",
      variant: "installed",
      mode: "lesson",
      selection: "lpddr4",
      lesson: "read-from-card",
      t: 3,
      side: "top",
      cameraOverride: null,
    });
    expect(validateState(initial, data)).toEqual([]);
    expect(getLesson(data, initial.lesson).title).toBe("程序怎样进入内存？");
    expect(getPrimaryItems(data, initial)).toHaveLength(8);
    expect(getListedItems(data, initial)).toHaveLength(24);
  });

  it("selects U1/U10 on front and J6 on back, pausing the lesson", () => {
    const u1 = selectItem(initial, data, "rk3566");
    expect(u1).toMatchObject({ selection: "rk3566", side: "top", mode: "free" });
    const u10 = selectItem(u1, data, "lpddr4");
    expect(u10).toMatchObject({ selection: "lpddr4", side: "top", mode: "free" });
    const j6 = selectItem(initial, data, "microsd-slot");
    expect(j6).toMatchObject({ selection: "microsd-slot", side: "bottom", mode: "free" });
    const host = selectItem(initial, data, "sdmmc0-host");
    expect(host).toMatchObject({ selection: "sdmmc0-host", side: "top", mode: "free" });
    expect(selectItem(initial, data, "missing-id")).toBe(initial);
  });

  it("clears back-side callouts when switching to the front without changing selection", () => {
    const j6 = selectItem(initial, data, "microsd-slot");
    const back = renderBoardSvg(data, j6);
    expect(back.svg).toContain('data-node-id="microsd-slot"');
    expect(back.svg).toContain('data-callout-id="microsd-slot"');
    const frontState = setSide(j6, "top");
    expect(frontState).toMatchObject({ selection: "microsd-slot", side: "top", mode: "free" });
    const front = renderBoardSvg(data, frontState);
    expect(front.svg).not.toContain('data-node-id="microsd-slot"');
    expect(front.svg).not.toContain('data-callout-id="microsd-slot"');
    expect(front.svg).not.toContain('data-node-id="lpddr4" class="node node-chip is-interactive');
  });

  it("steps forward and backward with explicit first and last boundaries", () => {
    const first = goToStep(initial, data, 0);
    expect(first).toMatchObject({
      mode: "lesson",
      t: 0,
      selection: "microsd-slot",
      side: "bottom",
    });
    expect(canGoPrevious(first, data)).toBe(false);
    expect(previousStep(first, data)).toBe(first);
    expect(canGoNext(first, data)).toBe(true);
    const second = nextStep(first, data);
    expect(second).toMatchObject({
      t: 1,
      selection: "sdmmc0-host",
      side: "top",
      mode: "lesson",
    });
    const third = nextStep(second, data);
    expect(third).toMatchObject({ t: 2, selection: "microsd-card", side: "bottom" });
    const fourth = nextStep(third, data);
    expect(fourth).toMatchObject({ t: 3, selection: "lpddr4", side: "top" });
    const last = nextStep(fourth, data);
    expect(last).toMatchObject({ t: 4, selection: "rk3566", side: "top" });
    expect(canGoNext(last, data)).toBe(false);
    expect(nextStep(last, data)).toBe(last);
    expect(previousStep(last, data)).toMatchObject({ t: 3, selection: "lpddr4" });
    expect(goToStep(first, data, 99)).toBe(first);
    const free = selectItem(initial, data, "rk3566");
    expect(enterLessonFromFree(free, data)).toMatchObject({
      mode: "lesson",
      t: 0,
      selection: "microsd-slot",
      side: "bottom",
    });
  });

  it("highlights U1 twice on the write step and never draws a slot-to-RAM short cut", () => {
    const step4 = goToStep(initial, data, 3);
    const rendered = renderBoardSvg(data, step4);
    expect(rendered.svg).toContain('data-node-id="rk3566"');
    expect(rendered.svg).toContain("is-path");
    expect(rendered.svg).toContain("is-selected");
    const writeEdge = data.edges.find((edge) => edge.id === "write-ram")!;
    expect(writeEdge.from).toBe("sdmmc0-host");
    expect(writeEdge.to).toBe("lpddr4");
    expect(data.edges.some((edge) => edge.from === "microsd-slot" && edge.to === "lpddr4")).toBe(false);
    const detection = data.edges.find((edge) => edge.id === "card-detect")!;
    expect(detection.kind).toBe("control");
    expect(detection.protocol).toContain("DET");
    expect(data.edges.find((edge) => edge.id === "read-data")?.kind).toBe("data");
    expect(data.edges.find((edge) => edge.id === "read-command")?.kind).toBe("control");
  });

  it("hides an uninstalled eMMC, prevents its selection and falls back safely", () => {
    const selected = selectItem(initial, data, "emmc-optional");
    expect(selected).toMatchObject({
      selection: "emmc-optional",
      side: "bottom",
      mode: "free",
    });
    const off = setVariant(selected, data, "not-installed");
    expect(off).toMatchObject({
      variant: "not-installed",
      selection: "lpddr4",
      side: "top",
      mode: "free",
    });
    expect(getListedItems(data, off)).toHaveLength(23);
    expect(getListedItems(data, off).some((item) => item.id === "emmc-optional")).toBe(false);
    expect(getPrimaryItems(data, off)).toHaveLength(7);
    expect(selectItem(off, data, "emmc-optional")).toBe(off);
    const onBottomWithEmmcOff: AppState = { ...off, side: "bottom", selection: "lpddr4" };
    expect(renderBoardSvg(data, onBottomWithEmmcOff).svg).not.toContain('data-node-id="emmc-optional"');
    const onBottomWithEmmcOn: AppState = { ...onBottomWithEmmcOff, variant: "installed" };
    expect(renderBoardSvg(data, onBottomWithEmmcOn).svg).toContain('data-node-id="emmc-optional"');
    const on = setVariant(off, data, "installed");
    expect(getListedItems(data, on)).toHaveLength(24);
    expect(setVariant(initial, data, "not-a-variant")).toBe(initial);
  });

  it("writes and restores the single state through the URL hash", () => {
    const freeJ6 = selectItem(initial, data, "microsd-slot");
    const hash = serializeHash(freeJ6);
    expect(hash).toContain("board=radxa-zero-3w");
    expect(hash).toContain("revision=v1.11");
    expect(stateFromHash(hash, initial, data)).toEqual(freeJ6);
    const step2 = goToStep(initial, data, 1);
    const restoredLesson = stateFromHash(serializeHash(step2), initial, data);
    expect(restoredLesson).toEqual(step2);
    const inconsistent = stateFromHash(
      "#board=radxa-zero-3w&revision=v1.11&variant=installed&mode=lesson&selection=microsd-card&side=bottom&lesson=read-from-card&t=1",
      initial,
      data,
    );
    expect(inconsistent).toMatchObject({
      mode: "lesson",
      t: 1,
      selection: "sdmmc0-host",
      side: "top",
    });
    const hiddenFallback = stateFromHash(
      "#variant=not-installed&mode=free&selection=emmc-optional&side=bottom&t=2&lesson=read-from-card",
      initial,
      data,
    );
    expect(hiddenFallback.variant).toBe("not-installed");
    expect(hiddenFallback.selection).toBe("lpddr4");
    expect(resetState(data)).toEqual(initial);
  });

  it("renders without a board-name branch and exposes no dead autoplay control", () => {
    const board = catalog.index.boards[0];
    const html = renderApp({ board, data, state: initial });
    expect(html).toContain("Radxa ZERO 3W");
    expect(html).toContain("运行内存 RAM");
    expect(html).toContain("模块目录");
    expect(html).toContain("查看依据");
    expect(html).not.toContain("data-action=\"play");
    expect(html).not.toContain("data-noop");
  });
});
