#!/usr/bin/env node
// T01 self-check. No dependencies; run from the repository root with:
//   node boards/radxa-zero-3w/v1.11/validate.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const readJson = (name) => JSON.parse(readFileSync(join(here, name), "utf8"));

// 2D DXF BOARD_GEOMETRY_OUTLINE bbox (mm). The placement PDF's rounded
// outline is 65.014 x 30.006 mm; the DXF is the tighter reference.
const BOARD_WIDTH_MM = 65.001648;
const BOARD_HEIGHT_MM = 30.005528;

const SOURCE_KEYS = [
  "id", "title", "url", "revision", "accessed", "locator", "rights",
];
const ITEM_KEYS = [
  "id", "name", "kind", "refdes", "side", "part", "population",
  "positionMm", "sourceIds", "status", "note",
];
const SIDES = new Set(["top", "bottom", "external", "unknown"]);
const STATUSES = new Set(["verified", "inferred", "unknown"]);
const POPULATIONS = new Set([
  "fitted", "optional", "not-fitted", "external", "on-chip", "unknown",
]);
const V111_SCHEMATIC_URL =
  "https://dl.radxa.com/zero3/docs/hw/3w/radxa_zero_3w_v1110_schematic.pdf";
const CORE_EXPECTED = new Map([
  ["rk3566", { refdes: "U1", side: "top", placement: "top-smb-v111" }],
  ["lpddr4", { refdes: "U10", side: "top", placement: "top-smb-v111" }],
  ["microsd-slot", { refdes: "J6", side: "bottom", placement: "bottom-smb-v111" }],
]);
const CORE_IDS = [...CORE_EXPECTED.keys()];
const REQUIRED_IDS = [
  "rk3566", "lpddr4", "microsd-slot", "microsd-card", "emmc-optional",
  "pmic-rk817", "buck-rk860", "usbc1-otg-power", "usbc2-usb3-host",
  "hdmi-micro", "wifi-bt-ap6212", "antenna-connector", "antenna-onboard",
  "rf-switch", "camera-fpc", "gpio-header", "clock-24mhz", "clock-32khz",
  "clock-wifi-26mhz", "decoupling-soc", "decoupling-ddr", "sdmmc0-host",
  "usb2-gpio-r45", "usb2-gpio-r46",
];

const errors = [];
const check = (condition, message) => {
  if (!condition) errors.push(message);
};
const nonEmptyString = (value) =>
  typeof value === "string" && value.trim().length > 0;
const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const sources = readJson("sources.json");
const inventory = readJson("inventory.json");
const sourceById = new Map(sources.map((source) => [source.id, source]));

check(Array.isArray(sources), "sources.json: top level must be an array");
check(Array.isArray(inventory), "inventory.json: top level must be an array");

const sourceIds = new Set();
for (const source of sources) {
  for (const key of SOURCE_KEYS) {
    check(
      nonEmptyString(source[key]),
      `source ${source.id ?? "<no id>"}: missing/non-string field ${key}`,
    );
  }
  check(nonEmptyString(source.id), "source without id");
  check(!sourceIds.has(source.id), `duplicate source id: ${source.id}`);
  sourceIds.add(source.id);
  if (nonEmptyString(source.url)) {
    check(/^https:\/\//.test(source.url), `source ${source.id}: URL must be https`);
  }
  if (nonEmptyString(source.accessed)) {
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(source.accessed),
      `source ${source.id}: accessed must be YYYY-MM-DD`,
    );
  }
  if (source.sha256 !== undefined) {
    check(
      /^[0-9a-f]{64}$/.test(source.sha256),
      `source ${source.id}: sha256 must be 64 lowercase hex chars`,
    );
  }
}

const itemIds = new Set();
let referencedSourceIds = 0;
let nonNullPositions = 0;
let nullPositions = 0;
for (const item of inventory) {
  for (const key of ITEM_KEYS) {
    check(
      Object.prototype.hasOwnProperty.call(item, key),
      `item ${item.id ?? "<no id>"}: missing field ${key}`,
    );
  }
  check(nonEmptyString(item.id), "inventory item without id");
  check(!itemIds.has(item.id), `duplicate inventory id: ${item.id}`);
  itemIds.add(item.id);
  check(nonEmptyString(item.name), `item ${item.id}: empty name`);
  check(nonEmptyString(item.kind), `item ${item.id}: empty kind`);
  check(nonEmptyString(item.part), `item ${item.id}: empty part (use "unknown")`);
  check(nonEmptyString(item.note), `item ${item.id}: empty note`);
  check(SIDES.has(item.side), `item ${item.id}: invalid side ${item.side}`);
  check(
    STATUSES.has(item.status),
    `item ${item.id}: invalid status ${item.status}`,
  );
  check(
    POPULATIONS.has(item.population),
    `item ${item.id}: invalid population ${item.population}`,
  );
  check(
    item.refdes === null || nonEmptyString(item.refdes),
    `item ${item.id}: refdes must be a non-empty string or null`,
  );
  check(
    item.refdes !== null || item.population === "external",
    `item ${item.id}: null refdes is only allowed for external items`,
  );
  check(
    Array.isArray(item.sourceIds) && item.sourceIds.length > 0,
    `item ${item.id}: sourceIds must be a non-empty array`,
  );
  const seenSourceIds = new Set();
  for (const sid of Array.isArray(item.sourceIds) ? item.sourceIds : []) {
    referencedSourceIds += 1;
    check(nonEmptyString(sid), `item ${item.id}: sourceIds must contain strings`);
    check(
      !seenSourceIds.has(sid),
      `item ${item.id}: duplicate sourceId ${sid}`,
    );
    seenSourceIds.add(sid);
    check(sourceIds.has(sid), `item ${item.id}: unknown sourceId ${sid}`);
  }
  if (item.positionMm === null) {
    nullPositions += 1;
    check(
      item.population === "external" || item.kind === "decoupling",
      `item ${item.id}: null position is only allowed for external/decoupling`,
    );
  } else {
    check(
      isPlainObject(item.positionMm),
      `item ${item.id}: positionMm must be an object or null`,
    );
    const { x, y } = item.positionMm ?? {};
    check(
      Number.isFinite(x) && Number.isFinite(y),
      `item ${item.id}: positionMm.x/y must be finite numbers`,
    );
    check(
      x >= 0 && x <= BOARD_WIDTH_MM && y >= 0 && y <= BOARD_HEIGHT_MM,
      `item ${item.id}: position (${x}, ${y}) is outside ${BOARD_WIDTH_MM} x ${BOARD_HEIGHT_MM} mm`,
    );
    nonNullPositions += 1;
  }
}

for (const id of REQUIRED_IDS) {
  check(itemIds.has(id), `required coverage id missing: ${id}`);
}
for (const id of CORE_IDS) {
  const item = inventory.find((entry) => entry.id === id);
  const expected = CORE_EXPECTED.get(id);
  check(Boolean(item), `core id missing: ${id}`);
  check(
    item && item.refdes === expected.refdes,
    `core ${id}: refdes must be ${expected.refdes} (got ${item?.refdes})`,
  );
  check(
    item && item.side === expected.side,
    `core ${id}: side must be ${expected.side} (got ${item?.side})`,
  );
  const coreSourceIds = Array.isArray(item?.sourceIds) ? item.sourceIds : [];
  check(
    coreSourceIds.includes(expected.placement),
    `core ${id}: missing ${expected.side}-side placement source ${expected.placement}`,
  );
  check(
    coreSourceIds.some(
      (sid) => sourceById.get(sid)?.url === V111_SCHEMATIC_URL,
    ),
    `core ${id}: missing a V1.11 schematic source`,
  );
  check(
    item && isPlainObject(item.positionMm),
    `core item ${id}: positionMm must be non-null`,
  );
  check(
    item && item.status === "verified",
    `core item ${id}: status must be verified`,
  );
}

if (errors.length > 0) {
  for (const error of errors) console.error("FAIL " + error);
  console.error(`T01 validation: FAIL (${errors.length} error(s))`);
  process.exit(1);
}

console.log(
  `PASS json: sources.json (${sources.length} items) and inventory.json (${inventory.length} items) parsed`,
);
console.log(`PASS source ids: ${sourceIds.size} unique, required fields present`);
console.log(`PASS module ids: ${itemIds.size} unique, required fields present`);
console.log(
  `PASS source references: ${referencedSourceIds} refs, all resolve to sources.json`,
);
console.log(
  `PASS positions: ${nonNullPositions} inside 0..${BOARD_WIDTH_MM} x 0..${BOARD_HEIGHT_MM} mm; ${nullPositions} null (external/decoupling groups)`,
);
console.log(
  `PASS core positions + identity: ${CORE_IDS.map((id) => {
    const item = inventory.find((entry) => entry.id === id);
    return `${id}=${item.refdes}/${item.side}`;
  }).join(", ")} (non-null, matching placement + V1.11 schematic)`,
);
console.log(
  `PASS coverage: ${REQUIRED_IDS.length}/${REQUIRED_IDS.length} required ids present`,
);
console.log("T01 validation: PASS (0 errors)");
