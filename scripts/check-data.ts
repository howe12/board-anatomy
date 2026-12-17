import process from "node:process";
import { loadCatalogFromDisk } from "../src/disk.ts";

const catalog = loadCatalogFromDisk(process.cwd());
if (catalog.errors.length > 0) {
  for (const error of catalog.errors) console.error("FAIL " + error);
  console.error(
    `Board data validation: FAIL (${catalog.errors.length} error(s))`,
  );
  process.exit(1);
}

for (const data of catalog.revisions) {
  console.log(
    `PASS ${data.revision.path}: ${data.inventory.length} inventory items, ${data.sources.length} sources, ${data.scene.nodes.length} scene nodes, ${data.edges.length} edges, ${data.lessons.length} lesson(s), ${data.cards.length} knowledge card(s)`,
  );
}
console.log(
  `Board data validation: PASS (${catalog.revisions.length} revision(s), 0 errors)`,
);
