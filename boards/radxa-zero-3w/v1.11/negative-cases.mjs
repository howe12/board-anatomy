#!/usr/bin/env node
// T01 regression tests. Each case copies the validator + data to a temp
// directory, makes one deliberate error, and requires a nonzero exit code.
// Run from the repository root:
//   node boards/radxa-zero-3w/v1.11/negative-cases.mjs
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const validatorPath = join(here, "validate.mjs");
const baseSources = JSON.parse(readFileSync(join(here, "sources.json"), "utf8"));
const baseInventory = JSON.parse(readFileSync(join(here, "inventory.json"), "utf8"));

const clone = (value) => JSON.parse(JSON.stringify(value));
const byId = (inventory, id) => inventory.find((item) => item.id === id);
const runValidator = (dir) =>
  spawnSync(process.execPath, [join(dir, "validate.mjs")], {
    encoding: "utf8",
  });

const cases = [
  {
    name: "duplicate-sourceIds",
    expect: "duplicate sourceId",
    mutate({ inventory }) {
      byId(inventory, "microsd-slot").sourceIds = [
        "sch-v111-p16",
        "sch-v111-p16",
      ];
    },
  },
  {
    name: "core-wrong-side",
    expect: "side must be top",
    mutate({ inventory }) {
      byId(inventory, "rk3566").side = "bottom";
    },
  },
  {
    name: "core-wrong-refdes",
    expect: "refdes must be U10",
    mutate({ inventory }) {
      byId(inventory, "lpddr4").refdes = "J6";
    },
  },
  {
    name: "position-out-of-board",
    expect: "is outside",
    mutate({ inventory }) {
      byId(inventory, "lpddr4").positionMm = { x: 100, y: 30 };
    },
  },
  {
    name: "missing-source-reference",
    expect: "unknown sourceId sch-v111-does-not-exist",
    mutate({ inventory }) {
      const slot = byId(inventory, "microsd-slot");
      slot.sourceIds = slot.sourceIds.map((sid) =>
        sid === "sch-v111-p16" ? "sch-v111-does-not-exist" : sid,
      );
    },
  },
  {
    name: "core-missing-placement-source",
    expect: "missing bottom-side placement source bottom-smb-v111",
    mutate({ inventory }) {
      const slot = byId(inventory, "microsd-slot");
      slot.sourceIds = slot.sourceIds.filter((sid) => sid !== "bottom-smb-v111");
    },
  },
  {
    name: "core-missing-v111-schematic-source",
    expect: "missing a V1.11 schematic source",
    mutate({ inventory }) {
      const slot = byId(inventory, "microsd-slot");
      const v111Schematic = baseSources.find((s) => s.id === "sch-v111-p16").url;
      slot.sourceIds = slot.sourceIds.filter(
        (sid) =>
          baseSources.find((s) => s.id === sid)?.url !== v111Schematic,
      );
    },
  },
];

let failed = false;
const printOutcome = (prefix, name, result, expected) => {
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  const firstFail = output
    .split(/\r?\n/)
    .find((line) => line.startsWith("FAIL "));
  const ok = result.status !== 0 && output.includes(expected);
  console.log(
    `${ok ? "PASS" : "FAIL"} ${prefix} ${name}: exit ${result.status}; expected nonzero with "${expected}"`,
  );
  if (firstFail) console.log("  " + firstFail);
  if (!ok) {
    failed = true;
    if (!firstFail) console.log(output);
  }
};

const baseline = spawnSync(process.execPath, [validatorPath], { encoding: "utf8" });
if (baseline.status !== 0) {
  failed = true;
  console.log(`FAIL baseline validator: exit ${baseline.status}`);
  console.log(`${baseline.stdout ?? ""}${baseline.stderr ?? ""}`);
} else {
  console.log("PASS baseline validator: exit 0");
}

const tempRoot = mkdtempSync(join(tmpdir(), "board-anatomy-t01-"));
try {
  for (const testCase of cases) {
    const caseDir = mkdtempSync(join(tempRoot, `${testCase.name}-`));
    const data = {
      sources: clone(baseSources),
      inventory: clone(baseInventory),
    };
    testCase.mutate(data);
    copyFileSync(validatorPath, join(caseDir, "validate.mjs"));
    writeFileSync(
      join(caseDir, "sources.json"),
      JSON.stringify(data.sources, null, 2),
    );
    writeFileSync(
      join(caseDir, "inventory.json"),
      JSON.stringify(data.inventory, null, 2),
    );
    const result = runValidator(caseDir);
    printOutcome("negative", testCase.name, result, testCase.expect);
  }
} finally {
  rmSync(tempRoot, { recursive: true, force: true });
}

if (failed) {
  console.error(`T01 negative cases: FAIL (${cases.length} cases not satisfied)`);
  process.exit(1);
}
console.log(
  `T01 negative cases: PASS (${cases.length}/${cases.length} rejected; baseline exit 0)`,
);
