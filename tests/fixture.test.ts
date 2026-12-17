import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { renderBoardSvg } from "../src/boardSvg";
import { loadCatalogFromDisk, type DiskCatalog } from "../src/disk";
import { renderApp } from "../src/render";
import {
  getInitialState,
  getListedItems,
  selectItem,
  setSide,
  stateFromHash,
  serializeHash,
} from "../src/state";
import type { RevisionData } from "../src/types";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const fixtureRoot = fileURLToPath(new URL("./fixtures/two-node/", import.meta.url));

let fixture: DiskCatalog;
let data: RevisionData;

beforeAll(() => {
  fixture = loadCatalogFromDisk(fixtureRoot);
  data = fixture.revisions[0];
});

describe("independent two-node fixture", () => {
  it("passes the same validators and is not a registered public board", () => {
    expect(fixture.errors).toEqual([]);
    expect(fixture.index.boards.map((board) => board.id)).toEqual(["fixture-two-node"]);
    const publicCatalog = loadCatalogFromDisk(repoRoot);
    expect(publicCatalog.index.boards.map((board) => board.id)).not.toContain(
      "fixture-two-node",
    );
    expect(publicCatalog.revisions).toHaveLength(1);
    expect(data.inventory.map((item) => item.id)).toEqual(["alpha", "beta"]);
  });

  it("renders the fixture with arbitrary ids, labels and sides", () => {
    const initial = getInitialState(data);
    expect(initial).toMatchObject({
      board: "fixture-two-node",
      revision: "v0.1",
      selection: "alpha",
      mode: "lesson",
      side: "top",
    });
    expect(getListedItems(data, initial)).toHaveLength(2);

    const front = renderBoardSvg(data, initial);
    expect(front.svg).toContain('data-node-id="alpha"');
    expect(front.svg).not.toContain('data-node-id="beta"');
    expect(front.svg).toContain("Alpha 芯片");
    expect(front.svg).not.toContain("Radxa");

    const backState = setSide(initial, "bottom");
    const back = renderBoardSvg(data, backState);
    expect(back.svg).toContain('data-node-id="beta"');
    expect(back.svg).not.toContain('data-node-id="alpha"');
    expect(back.svg).not.toContain("Radxa");

    const selectedBeta = selectItem(initial, data, "beta");
    expect(selectedBeta).toMatchObject({
      selection: "beta",
      side: "bottom",
      mode: "free",
    });
    const selectedRender = renderBoardSvg(data, selectedBeta);
    expect(selectedRender.selectedDisplayId).toBe("beta");
    expect(selectedRender.svg).toMatch(/data-node-id="beta"[^>]*aria-pressed="true"/);

    const appHtml = renderApp({
      board: fixture.index.boards[0],
      data,
      state: initial,
    });
    expect(appHtml).toContain("两节点测试板");
    expect(appHtml).toContain("Alpha 芯片");
    expect(appHtml).toContain("Fixture first step");
    expect(appHtml).not.toContain("Radxa");
    expect(appHtml).not.toContain("ZERO 3W");
    expect(appHtml).not.toContain("V1.11");

    const hash = serializeHash(initial);
    expect(stateFromHash(hash, initial, data)).toEqual(initial);
  });
});
