import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { loadCatalogFromDisk, type DiskCatalog } from "../src/disk";
import type {
  BoardsIndex,
  KnowledgeBlock,
  RevisionData,
  RevisionEntry,
} from "../src/types";
import { validateRevision } from "../src/validate";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
let base: DiskCatalog;

beforeAll(() => {
  base = loadCatalogFromDisk(repoRoot);
});

type Mutation = (context: {
  index: BoardsIndex;
  revision: RevisionEntry;
  data: RevisionData;
}) => void;

function mutated(mutate: Mutation): string[] {
  const index = structuredClone(base.index);
  const revision = index.boards[0].revisions[0];
  const data = { ...structuredClone(base.revisions[0]), revision };
  mutate({ index, revision, data });
  return validateRevision(revision, data);
}

describe("T01 inventory and T02 board data", () => {
  it("loads the registered V1.11 board with the T01 checks preserved", () => {
    expect(base.errors).toEqual([]);
    expect(base.revisions).toHaveLength(1);
    const data = base.revisions[0];
    expect(data.revision.path).toBe("radxa-zero-3w/v1.11");
    expect(data.inventory).toHaveLength(24);
    expect(data.sources).toHaveLength(31);
    expect(data.scene.nodes).toHaveLength(24);
    expect(data.edges).toHaveLength(8);
    expect(data.lessons).toHaveLength(1);
    expect(data.cards).toHaveLength(3);
  });

  it("keeps the three core identities, sources and lesson rows intact", () => {
    const { revision, data } = {
      revision: base.index.boards[0].revisions[0],
      data: base.revisions[0],
    };
    expect(revision.coreIdentity).toEqual([
      { id: "rk3566", refdes: "U1", side: "top" },
      { id: "lpddr4", refdes: "U10", side: "top" },
      { id: "microsd-slot", refdes: "J6", side: "bottom" },
    ]);
    for (const card of data.cards) {
      expect(card.blocks.map((block) => block.key)).toEqual([
        "purpose",
        "missing",
        "io",
        "collaborators",
      ]);
      expect(card.lead.length).toBeGreaterThan(20);
      expect(card.evidence).toMatch(/V1\.11|p\./);
    }
    expect(data.inventory.find((item) => item.id === "lpddr4")?.part).toBe("unknown");
    expect(data.lessons[0].steps.map((step) => step.label)).toEqual([
      "检测插卡",
      "主控发出命令",
      "卡返回数据",
      "写入内存",
      "CPU 访问",
    ]);
  });

  it("rejects duplicate or dangling source references", () => {
    expect(
      mutated(({ data }) => {
        data.inventory[0].sourceIds.push("sch-v111-p03");
      }).join("\n"),
    ).toContain("duplicate sourceId");
    expect(
      mutated(({ data }) => {
        data.inventory[0].sourceIds.push("does-not-exist");
      }).join("\n"),
    ).toContain("unknown sourceId");
    expect(
      mutated(({ data }) => {
        data.sources.push(structuredClone(data.sources[0]));
      }).join("\n"),
    ).toContain("source id duplicated");
  });

  it("rejects a wrong board side or refdes for a core part", () => {
    expect(
      mutated(({ data }) => {
        const item = data.inventory.find((entry) => entry.id === "microsd-slot");
        if (item) item.side = "top";
      }).join("\n"),
    ).toContain("side must be bottom");
    expect(
      mutated(({ data }) => {
        const item = data.inventory.find((entry) => entry.id === "rk3566");
        if (item) item.refdes = "U99";
      }).join("\n"),
    ).toContain("refdes must be U1");
  });

  it("rejects coordinates outside the board frame", () => {
    const errors = mutated(({ data }) => {
      const item = data.inventory.find((entry) => entry.id === "lpddr4");
      if (item) item.positionMm = { x: 65.02, y: 14.43 };
    }).join("\n");
    expect(errors).toContain("outside board frame");
    expect(
      mutated(({ data }) => {
        const node = data.scene.nodes.find((entry) => entry.id === "lpddr4");
        if (node) {
          if (node.callout) node.callout.anchor = [69, 5];
        }
      }).join("\n"),
    ).toContain("callout anchor outside board frame");
  });

  it("accepts a legal null anchor but rejects a geometry attached to it", () => {
    expect(
      mutated(({ data }) => {
        const item = data.inventory.find((entry) => entry.id === "decoupling-soc");
        if (item) item.positionMm = null;
        const node = data.scene.nodes.find((entry) => entry.id === "decoupling-soc");
        if (node) node.geometry = null;
      }),
    ).toEqual([]);
    expect(
      mutated(({ data }) => {
        const node = data.scene.nodes.find((entry) => entry.id === "microsd-card");
        if (node) {
          node.geometry = {
            kind: "chip",
            x: 51,
            y: 10,
            width: 3,
            height: 3,
          };
        }
      }).join("\n"),
    ).toContain("geometry exists but inventory position is null");
  });

  it("rejects invalid edges and lesson references", () => {
    expect(
      mutated(({ data }) => {
        data.edges[0].to = "ghost";
      }).join("\n"),
    ).toContain("unknown to ghost");
    expect(
      mutated(({ data }) => {
        data.edges[0].kind = "radio" as never;
      }).join("\n"),
    ).toContain("bad kind");
    expect(
      mutated(({ data }) => {
        data.edges[0].sourceIds.push("not-a-source");
      }).join("\n"),
    ).toContain("unknown sourceId not-a-source");
    expect(
      mutated(({ data }) => {
        data.lessons[0].steps[2].edgeIds.push("edge-missing");
      }).join("\n"),
    ).toContain("unknown edgeId edge-missing");
    expect(
      mutated(({ data }) => {
        data.lessons[0].steps[2].focusId = "focus-missing";
      }).join("\n"),
    ).toContain("unknown focusId focus-missing");
    expect(
      mutated(({ data }) => {
        data.lessons[0].steps[2].startMs += 1;
      }).join("\n"),
    ).toContain("time range is not contiguous");
  });

  it("rejects duplicate scene nodes and missing knowledge blocks", () => {
    expect(
      mutated(({ data }) => {
        data.scene.nodes.push(structuredClone(data.scene.nodes[0]));
      }).join("\n"),
    ).toContain("scene node id duplicated");
    expect(
      mutated(({ data }) => {
        const card = data.cards[1];
        const kept = card.blocks.filter((block) => block.key !== "missing");
        card.blocks = kept as KnowledgeBlock[];
      }).join("\n"),
    ).toContain("missing block missing");
  });

  it("rejects variant inclusion of a non-optional item", () => {
    expect(
      mutated(({ data }) => {
        data.revision.variantConfig.options[0].includes.push("rk3566");
      }).join("\n"),
    ).toContain("is not optional");
  });
});
