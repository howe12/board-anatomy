import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { loadCatalogFromDisk, type DiskCatalog } from "../src/disk";
import { renderApp } from "../src/render";
import {
  getInitialState,
  liftTargetNodeId,
  serializeHash,
  setView,
  stateFromHash,
} from "../src/state";
import type { AppState, RevisionData, SceneNode } from "../src/types";
import {
  validateRevision,
  validateScene,
  validateState,
} from "../src/validate";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const fixtureRoot = fileURLToPath(new URL("./fixtures/two-node/", import.meta.url));
let catalog: DiskCatalog;
let data: RevisionData;
let initial: AppState;

beforeAll(() => {
  catalog = loadCatalogFromDisk(repoRoot);
  data = catalog.revisions[0];
  initial = getInitialState(data);
});

describe("T03 view state and URL", () => {
  it("defaults V1.11 to 3D without pre-lifting, preserving one selection", () => {
    expect(initial).toMatchObject({
      view: "3d",
      liftedId: null,
      selection: "lpddr4",
      mode: "lesson",
      t: 3,
      side: "top",
    });
    expect(validateState(initial, data)).toEqual([]);
    expect(serializeHash(initial)).toContain("view=3d");
    expect(stateFromHash(serializeHash(initial), initial, data)).toEqual(initial);
    expect(stateFromHash("#view=2d", initial, data)).toMatchObject({
      view: "2d",
      liftedId: null,
      selection: "lpddr4",
    });
  });

  it("clears the 3D-only lift when switching views while keeping the selection", () => {
    const lifted = { ...initial, liftedId: "lpddr4" };
    const flat = setView(lifted, "2d");
    expect(flat).toMatchObject({
      view: "2d",
      liftedId: null,
      selection: "lpddr4",
      side: "top",
      t: 3,
    });
    expect(setView(flat, "3d")).toMatchObject({
      view: "3d",
      liftedId: null,
      selection: "lpddr4",
    });
  });

  it("only lifts the three physical teaching parts and maps logical children to their parent", () => {
    expect(liftTargetNodeId(data, "rk3566")).toBe("rk3566");
    expect(liftTargetNodeId(data, "lpddr4")).toBe("lpddr4");
    expect(liftTargetNodeId(data, "microsd-slot")).toBe("microsd-slot");
    expect(liftTargetNodeId(data, "sdmmc0-host")).toBe("rk3566");
    expect(liftTargetNodeId(data, "microsd-card")).toBeNull();
    expect(liftTargetNodeId(data, "gpio-header")).toBeNull();
    expect(liftTargetNodeId(data, "wifi-bt-ap6212")).toBeNull();
  });

  it("rejects unknown views and a lifted part in 2D", () => {
    expect(
      validateState({ ...initial, view: "wireframe" as never }, data).join("\n"),
    ).toContain("state: bad view");
    expect(
      validateState({ ...initial, view: "2d", liftedId: "lpddr4" }, data).join("\n"),
    ).toContain("a 2D view cannot have a liftedId");
  });
});

describe("T03 realism: SMB small-part layer", () => {
  it("adds the 382 SMB label anchors without duplicating modeled or not-fitted parts", () => {
    const parts = data.scene.smallParts ?? [];
    expect(parts).toHaveLength(382);
    expect(parts.filter((part) => part.side === "top")).toHaveLength(135);
    expect(parts.filter((part) => part.side === "bottom")).toHaveLength(247);
    expect(new Set(parts.map((part) => part.refdes)).size).toBe(382);
    expect(parts.filter((part) => part.kind === "resistor")).toHaveLength(118);
    expect(parts.filter((part) => part.kind === "capacitor")).toHaveLength(213);
    expect(parts.find((part) => part.refdes === "R146")).toMatchObject({
      side: "top",
      kind: "resistor",
      sizeStatus: "teaching",
      sourceIds: ["top-smb-v111"],
    });
    expect(parts.find((part) => part.refdes === "C352")).toMatchObject({
      side: "top",
      kind: "capacitor",
    });
    expect(parts.find((part) => part.refdes === "U24")).toBeUndefined();
    expect(parts.find((part) => part.refdes === "R45")).toBeUndefined();
    expect(parts.find((part) => part.refdes === "R46")).toBeUndefined();
    expect(parts.every((part) => part.sizeStatus === "teaching")).toBe(true);
  });

  it("stores the bottom DXF silkscreen as optional 3D-only art", () => {
    const silk = data.scene.view3d?.silk ?? [];
    expect(silk).toHaveLength(7);
    expect(silk.find((entry) => entry.text === "TF")).toMatchObject({
      side: "bottom",
      x: 58.93,
      y: 14.1,
    });
    expect(silk.every((entry) => entry.side === "bottom")).toBe(true);
  });

  it("exposes the beginner entry and the designator/term lookup in the rendered app", () => {
    const board = catalog.index.boards[0];
    const html = renderApp({ board, data, state: initial });
    expect(html).toContain('data-action="open-welcome"');
    expect(html).toContain("第一次看板？");
    expect(html).toContain('data-action="open-search"');
    expect(html).toContain("查位号 / 术语");
  });

  it("rejects duplicate/out-of-frame/malformed small parts", () => {
    const mutated = (mutate: (parts: NonNullable<typeof data.scene.smallParts>) => void): string[] => {
      const scene = structuredClone(data.scene);
      mutate(scene.smallParts!);
      return validateScene(scene, data.inventory, data.revision.boardFrame);
    };
    expect(mutated((parts) => { parts[1].refdes = parts[0].refdes; }).join("\n"))
      .toContain("small part refdes duplicated");
    expect(mutated((parts) => { parts[0].x = -1; }).join("\n"))
      .toContain("anchor outside board frame");
    expect(mutated((parts) => { parts[0].kind = "potato" as never; }).join("\n"))
      .toContain("bad kind");
    expect(mutated((parts) => { parts[0].widthMm = 0; }).join("\n"))
      .toContain("bad widthMm");
    expect(mutated((parts) => { parts[0].sourceIds = []; }).join("\n"))
      .toContain("sourceIds empty");
    expect(mutated((parts) => { parts[0].refdes = "U1"; }).join("\n"))
      .toContain("duplicates a modeled node");
  });
});

describe("T03 optional model3d data", () => {
  it("records teaching-only heights, materials and lift distances for the three core parts", () => {
    for (const id of ["rk3566", "lpddr4", "microsd-slot"]) {
      const node = data.scene.nodes.find((entry) => entry.id === id)!;
      expect(node.model3d).toMatchObject({
        heightStatus: "teaching",
        liftStatus: "teaching",
      });
      expect(node.model3d?.heightMm).toBeGreaterThan(0);
      expect(node.model3d?.liftMm).toBeGreaterThan(0);
      expect(node.model3d?.materialKey).toBe(
        id === "microsd-slot" ? "connectorMetal" : "chipEpoxy",
      );
    }
    expect(data.scene.view3d?.boardThicknessStatus).toBe("teaching");
    expect(validateRevision(data.revision, data)).toEqual([]);
  });

  it("rejects malformed model3d dimensions, material keys and 3D thickness", () => {
    const withMutation = (mutate: (node: SceneNode) => void): string[] => {
      const scene = structuredClone(data.scene);
      const node = scene.nodes.find((entry) => entry.id === "lpddr4")!;
      mutate(node);
      return validateScene(scene, data.inventory, data.revision.boardFrame);
    };
    expect(
      withMutation((node) => {
        if (node.model3d) node.model3d.heightMm = 0;
      }).join("\n"),
    ).toContain("bad 3D heightMm");
    expect(
      withMutation((node) => {
        if (node.model3d) node.model3d.materialKey = "unobtainium" as never;
      }).join("\n"),
    ).toContain("unknown 3D materialKey");
    expect(
      withMutation((node) => {
        if (node.model3d) {
          node.model3d.liftMm = -4;
          node.model3d.liftStatus = "teaching";
        }
      }).join("\n"),
    ).toContain("bad 3D liftMm");
    const scene = structuredClone(data.scene);
    scene.view3d = { ...scene.view3d!, boardThicknessMm: 0 };
    expect(
      validateScene(scene, data.inventory, data.revision.boardFrame).join("\n"),
    ).toContain("bad 3D board thickness");
  });

  it("keeps the optional 3D model generic for the two-node fixture", () => {
    const fixture = loadCatalogFromDisk(fixtureRoot);
    expect(fixture.errors).toEqual([]);
    const fixtureData = fixture.revisions[0];
    const fixtureInitial = getInitialState(fixtureData);
    const board = fixture.index.boards[0];
    expect(fixtureInitial.view).toBe("3d");
    const html3d = renderApp({
      board,
      data: fixtureData,
      state: fixtureInitial,
    });
    expect(html3d).toContain("data-stage3d-slot");
    expect(html3d).not.toContain("Radxa");
    expect(html3d).not.toContain("ZERO 3W");
    const state2d = setView(fixtureInitial, "2d");
    const html2d = renderApp({ board, data: fixtureData, state: state2d });
    expect(html2d).toContain('data-node-id="alpha"');
    expect(html2d).not.toContain("data-stage3d-slot");
    expect(html2d).not.toContain("Radxa");
  });

  it("falls back to the same data-driven 2D board when WebGL2 is unavailable", () => {
    const board = catalog.index.boards[0];
    const html = renderApp({
      board,
      data,
      state: initial,
      webglAvailable: false,
    });
    expect(html).toContain('class="board-svg"');
    expect(html).toContain("stage-fallback-note");
    expect(html).toContain('data-view="3d" aria-pressed="true" disabled');
    expect(html).not.toContain("data-stage3d-slot");
  });
});
