import type {
  AppState,
  BoardEdge,
  BoardFrame,
  BoardsIndex,
  BeginnerGuideFile,
  CoreIdentity,
  InventoryItem,
  KnowledgeCard,
  Lesson,
  RevisionData,
  RevisionEntry,
  SceneFile,
  SceneNode,
  SourceRecord,
  VariantConfig,
} from "./types";
import { MATERIAL_KEYS } from "./types";
import {
  BEGINNER_TERM_BY_ID,
  BEGINNER_TERMS,
  BEGINNER_STEP_IDS,
  GUIDE_INLINE_TERM_IDS,
  normalizeLookupQuery,
  type GlossaryTerm,
} from "./beginner";

const EDGE_KINDS = new Set(["power", "control", "data"]);
const EDGE_SCOPES = new Set(["physical", "logical"]);
const SIDES = new Set(["top", "bottom", "external", "unknown"]);
const POPULATIONS = new Set([
  "fitted",
  "optional",
  "not-fitted",
  "external",
  "on-chip",
  "unknown",
]);
const STATUSES = new Set(["verified", "inferred", "unknown"]);
const GEOMETRY_KINDS = new Set([
  "chip",
  "connector",
  "slot",
  "region",
  "tag",
]);
const BLOCK_KEYS = new Set(["purpose", "missing", "io", "collaborators"]);
const MODEL_STATUSES = new Set(["verified", "inferred", "teaching", "unknown"]);
const MATERIAL_KEY_SET = new Set<string>(MATERIAL_KEYS);
const SMALL_PART_KINDS = new Set([
  "resistor",
  "capacitor",
  "inductor",
  "diode",
  "transistor",
  "ferriteBead",
  "led",
  "crystal",
  "ic",
  "connector",
  "antenna",
]);

const nonEmpty = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function duplicates<T>(values: T[]): T[] {
  const seen = new Set<T>();
  const repeated = new Set<T>();
  for (const value of values) {
    if (seen.has(value)) repeated.add(value);
    seen.add(value);
  }
  return [...repeated];
}

export function validateSources(sources: SourceRecord[]): string[] {
  const errors: string[] = [];
  if (!Array.isArray(sources)) return ["sources: must be an array"];
  const ids = sources.map((source) => source?.id);
  for (const duplicate of duplicates(ids)) {
    errors.push(`source id duplicated: ${String(duplicate)}`);
  }
  for (const source of sources) {
    if (!record(source)) {
      errors.push("source: must be an object");
      continue;
    }
    for (const key of [
      "id",
      "title",
      "url",
      "revision",
      "accessed",
      "locator",
      "rights",
    ] as const) {
      if (!nonEmpty(source[key])) {
        errors.push(`source ${source.id}: missing ${key}`);
      }
    }
    if (nonEmpty(source.url) && !/^https:\/\//.test(source.url)) {
      errors.push(`source ${source.id}: url must use https`);
    }
    if (
      nonEmpty(source.accessed) &&
      !/^\d{4}-\d{2}-\d{2}$/.test(source.accessed)
    ) {
      errors.push(`source ${source.id}: accessed must be YYYY-MM-DD`);
    }
    if (source.sha256 !== undefined && !/^[0-9a-f]{64}$/.test(source.sha256)) {
      errors.push(`source ${source.id}: bad sha256`);
    }
  }
  return errors;
}

export function validateInventory(
  inventory: InventoryItem[],
  sourceIds: Set<string>,
  frame: BoardFrame,
): string[] {
  const errors: string[] = [];
  if (!Array.isArray(inventory)) return ["inventory: must be an array"];
  for (const duplicate of duplicates(inventory.map((item) => item?.id))) {
    errors.push(`inventory id duplicated: ${String(duplicate)}`);
  }
  for (const item of inventory) {
    if (!record(item)) {
      errors.push("inventory item: must be an object");
      continue;
    }
    for (const key of [
      "id",
      "name",
      "kind",
      "part",
      "population",
      "note",
    ] as const) {
      if (!nonEmpty(item[key])) {
        errors.push(`inventory ${item.id}: missing ${key}`);
      }
    }
    if (!nonEmpty(item.id)) continue;
    if (!SIDES.has(item.side)) errors.push(`inventory ${item.id}: bad side`);
    if (!POPULATIONS.has(item.population)) {
      errors.push(`inventory ${item.id}: bad population`);
    }
    if (!STATUSES.has(item.status)) errors.push(`inventory ${item.id}: bad status`);
    if (item.refdes !== null && !nonEmpty(item.refdes)) {
      errors.push(`inventory ${item.id}: refdes must be string or null`);
    }
    const itemSources = Array.isArray(item.sourceIds) ? item.sourceIds : [];
    if (itemSources.length === 0) {
      errors.push(`inventory ${item.id}: sourceIds must not be empty`);
    }
    for (const duplicate of duplicates(itemSources)) {
      errors.push(`inventory ${item.id}: duplicate sourceId ${duplicate}`);
    }
    for (const sid of itemSources) {
      if (!sourceIds.has(sid)) {
        errors.push(`inventory ${item.id}: unknown sourceId ${sid}`);
      }
    }
    if (item.positionMm !== null) {
      if (
        !record(item.positionMm) ||
        !finite(item.positionMm.x) ||
        !finite(item.positionMm.y)
      ) {
        errors.push(`inventory ${item.id}: invalid positionMm`);
      } else if (
        item.positionMm.x < 0 ||
        item.positionMm.x > frame.width ||
        item.positionMm.y < 0 ||
        item.positionMm.y > frame.height
      ) {
        errors.push(
          `inventory ${item.id}: position (${item.positionMm.x},${item.positionMm.y}) outside board frame`,
        );
      }
    }
  }
  return errors;
}

export function validateVariants(
  config: VariantConfig,
  inventory: InventoryItem[],
): string[] {
  const errors: string[] = [];
  if (!config || !nonEmpty(config.id)) errors.push("variantConfig: missing id");
  const values = (config?.options ?? []).map((option) => option.value);
  for (const duplicate of duplicates(values)) {
    errors.push(`variant option value duplicated: ${duplicate}`);
  }
  if (!values.includes(config?.defaultValue)) {
    errors.push("variantConfig: defaultValue not found in options");
  }
  const optionalIds = new Set(
    inventory.filter((item) => item.population === "optional").map((item) => item.id),
  );
  for (const option of config?.options ?? []) {
    if (typeof option.enabled !== "boolean") {
      errors.push(
        `variant option ${String(option.value)}: enabled must be a boolean`,
      );
    }
    for (const id of option.includes ?? []) {
      if (!optionalIds.has(id)) {
        errors.push(
          `variant option ${option.value}: included id ${id} is not optional`,
        );
      }
    }
  }
  return errors;
}

export function validateCoreIdentity(
  expected: CoreIdentity[],
  inventory: InventoryItem[],
  cards: KnowledgeCard[],
): string[] {
  const errors: string[] = [];
  for (const entry of expected ?? []) {
    const item = inventory.find((candidate) => candidate.id === entry.id);
    if (!item) {
      errors.push(`core id missing: ${entry.id}`);
      continue;
    }
    if (item.refdes !== entry.refdes) {
      errors.push(`core ${entry.id}: refdes must be ${entry.refdes}`);
    }
    if (item.side !== entry.side) {
      errors.push(`core ${entry.id}: side must be ${entry.side}`);
    }
    if (!cards.some((card) => card.id === entry.id)) {
      errors.push(`core ${entry.id}: missing complete knowledge card`);
    }
  }
  return errors;
}

export function validateScene(
  scene: SceneFile,
  inventory: InventoryItem[],
  frame: BoardFrame,
  sourceIds?: Set<string>,
): string[] {
  const errors: string[] = [];
  if (!scene || !Array.isArray(scene.nodes)) return ["scene: nodes missing"];
  const itemIds = new Set(inventory.map((item) => item.id));
  const nodeIds = scene.nodes.map((node) => node.id);
  for (const duplicate of duplicates(nodeIds)) {
    errors.push(`scene node id duplicated: ${duplicate}`);
  }
  for (const node of scene.nodes) {
    if (!itemIds.has(node.id)) errors.push(`scene node: unknown inventory id ${node.id}`);
    if (!Number.isFinite(node.order)) errors.push(`scene node ${node.id}: bad order`);
    if (node.primary && !nonEmpty(node.catalogLabel)) {
      errors.push(`scene node ${node.id}: primary needs catalogLabel`);
    }
    if (node.parentId !== undefined) {
      if (!nodeIds.includes(node.parentId) || node.parentId === node.id) {
        errors.push(`scene node ${node.id}: bad parentId ${node.parentId}`);
      }
      const parentItem = inventory.find((item) => item.id === node.parentId);
      const item = inventory.find((candidate) => candidate.id === node.id);
      if (parentItem && item && parentItem.refdes !== item.refdes) {
        errors.push(
          `scene node ${node.id}: parent ${node.parentId} does not share a refdes`,
        );
      }
    }
    if (node.geometry !== null && node.geometry !== undefined) {
      const geometry = node.geometry;
      if (!GEOMETRY_KINDS.has(geometry.kind)) {
        errors.push(`scene node ${node.id}: bad geometry kind ${geometry.kind}`);
      }
      for (const key of ["x", "y", "width", "height"] as const) {
        if (!finite(geometry[key])) {
          errors.push(`scene node ${node.id}: geometry.${key} is not finite`);
        }
      }
      if (
        finite(geometry.x) &&
        finite(geometry.y) &&
        finite(geometry.width) &&
        finite(geometry.height) &&
        (geometry.x < 0 ||
          geometry.y < 0 ||
          geometry.width <= 0 ||
          geometry.height <= 0 ||
          geometry.x + geometry.width > frame.width ||
          geometry.y + geometry.height > frame.height)
      ) {
        errors.push(`scene node ${node.id}: geometry outside board frame`);
      }
      const item = inventory.find((candidate) => candidate.id === node.id);
      if (item && item.positionMm === null) {
        errors.push(
          `scene node ${node.id}: geometry exists but inventory position is null`,
        );
      }
    }
    if (node.callout) {
      const [ax, ay] = node.callout.anchor;
      if (!finite(ax) || !finite(ay) || ax < 0 || ax > frame.width || ay < 0 || ay > frame.height) {
        errors.push(`scene node ${node.id}: callout anchor outside board frame`);
      }
      if (!finite(node.callout.x) || !finite(node.callout.y) || !nonEmpty(node.callout.text)) {
        errors.push(`scene node ${node.id}: invalid callout`);
      }
    }
    if (node.model3d) {
      const model = node.model3d;
      if (!node.geometry) {
        errors.push(`scene node ${node.id}: model3d exists but geometry is null`);
      }
      if (
        model.heightMm !== null &&
        (!finite(model.heightMm) || model.heightMm <= 0)
      ) {
        errors.push(`scene node ${node.id}: bad 3D heightMm`);
      }
      if (!MODEL_STATUSES.has(model.heightStatus)) {
        errors.push(`scene node ${node.id}: bad 3D heightStatus`);
      }
      if (!MATERIAL_KEY_SET.has(model.materialKey)) {
        errors.push(`scene node ${node.id}: unknown 3D materialKey ${String(model.materialKey)}`);
      }
      if (
        model.liftMm !== undefined &&
        model.liftMm !== null &&
        (!finite(model.liftMm) || model.liftMm <= 0)
      ) {
        errors.push(`scene node ${node.id}: bad 3D liftMm`);
      }
      if (model.liftStatus !== undefined && !MODEL_STATUSES.has(model.liftStatus)) {
        errors.push(`scene node ${node.id}: bad 3D liftStatus`);
      }
      if (model.liftMm !== undefined && model.liftMm !== null && !model.liftStatus) {
        errors.push(`scene node ${node.id}: liftMm needs liftStatus`);
      }
      for (const sid of model.sourceIds ?? []) {
        if (sourceIds && !sourceIds.has(sid)) {
          errors.push(`scene node ${node.id}: unknown 3D sourceId ${sid}`);
        }
      }
    }
  }
  const art = scene.artwork;
  if (!art || !art.viewBox || !art.artboard) {
    errors.push("scene: artwork missing");
  } else {
    if (
      !finite(art.viewBox.width) ||
      !finite(art.viewBox.height) ||
      art.viewBox.width <= 0 ||
      art.viewBox.height <= 0
    ) {
      errors.push("scene: bad viewBox");
    }
    if (
      !art.header ||
      !finite(art.header.x0) ||
      !finite(art.header.pitch) ||
      !Number.isInteger(art.header.count) ||
      !Array.isArray(art.header.rowY)
    ) {
      errors.push("scene: bad header artwork");
    }
    for (const hole of art.mountingHoles ?? []) {
      if (!finite(hole.x) || !finite(hole.y) || !finite(hole.radius) || hole.radius <= 0) {
        errors.push("scene: bad mounting hole artwork");
      }
    }
  }
  if (scene.view3d) {
    if (!finite(scene.view3d.boardThicknessMm) || scene.view3d.boardThicknessMm <= 0) {
      errors.push("scene: bad 3D board thickness");
    }
    if (!finite(scene.view3d.boardCornerRadiusMm) || scene.view3d.boardCornerRadiusMm < 0) {
      errors.push("scene: bad 3D board corner radius");
    }
    if (!MODEL_STATUSES.has(scene.view3d.boardThicknessStatus)) {
      errors.push("scene: bad 3D board thickness status");
    }
    if (scene.view3d.silk !== undefined) {
      if (!Array.isArray(scene.view3d.silk)) {
        errors.push("scene: view3d.silk must be an array");
      } else {
        for (const entry of scene.view3d.silk) {
          if (!nonEmpty(entry.text)) errors.push("scene: 3D silk text empty");
          if (
            !finite(entry.x) ||
            !finite(entry.y) ||
            entry.x < 0 ||
            entry.x > frame.width ||
            entry.y < 0 ||
            entry.y > frame.height
          ) {
            errors.push(`scene: 3D silk ${entry.text} outside board frame`);
          }
          if (!finite(entry.size) || entry.size <= 0) {
            errors.push(`scene: 3D silk ${entry.text} has bad size`);
          }
          if (entry.side !== "top" && entry.side !== "bottom") {
            errors.push(`scene: 3D silk ${entry.text} has bad side`);
          }
          if (entry.rotate !== undefined && !finite(entry.rotate)) {
            errors.push(`scene: 3D silk ${entry.text} has bad rotate`);
          }
        }
      }
    }
  }
  if (scene.smallParts !== undefined) {
    if (!Array.isArray(scene.smallParts)) {
      errors.push("scene: smallParts must be an array");
    } else {
      const refs = new Set<string>();
      const modeledRefs = new Set(
        inventory
          .filter((item) => {
            const node = scene.nodes.find((candidate) => candidate.id === item.id);
            return Boolean(node?.geometry && node.model3d && item.refdes);
          })
          .map((item) => item.refdes),
      );
      for (const part of scene.smallParts) {
        if (!nonEmpty(part.refdes)) {
          errors.push("scene: small part missing refdes");
          continue;
        }
        if (refs.has(part.refdes)) {
          errors.push(`scene: small part refdes duplicated: ${part.refdes}`);
        }
        refs.add(part.refdes);
        if (modeledRefs.has(part.refdes)) {
          errors.push(`scene: small part refdes duplicates a modeled node: ${part.refdes}`);
        }
        if (part.side !== "top" && part.side !== "bottom") {
          errors.push(`scene small part ${part.refdes}: bad side`);
        }
        if (
          !finite(part.x) ||
          !finite(part.y) ||
          part.x < 0 ||
          part.x > frame.width ||
          part.y < 0 ||
          part.y > frame.height
        ) {
          errors.push(`scene small part ${part.refdes}: anchor outside board frame`);
        }
        for (const key of ["widthMm", "lengthMm", "thicknessMm"] as const) {
          if (!finite(part[key]) || part[key] <= 0) {
            errors.push(`scene small part ${part.refdes}: bad ${key}`);
          }
        }
        if (!finite(part.rotationDeg)) {
          errors.push(`scene small part ${part.refdes}: bad rotationDeg`);
        }
        if (!SMALL_PART_KINDS.has(part.kind)) {
          errors.push(`scene small part ${part.refdes}: bad kind ${String(part.kind)}`);
        }
        if (!MODEL_STATUSES.has(part.sizeStatus)) {
          errors.push(`scene small part ${part.refdes}: bad sizeStatus`);
        }
        if (!Array.isArray(part.sourceIds) || part.sourceIds.length === 0) {
          errors.push(`scene small part ${part.refdes}: sourceIds empty`);
        }
        for (const sid of part.sourceIds ?? []) {
          if (sourceIds && !sourceIds.has(sid)) {
            errors.push(`scene small part ${part.refdes}: unknown sourceId ${sid}`);
          }
        }
      }
    }
  }
  for (const item of inventory) {
    if (!nodeIds.includes(item.id)) {
      errors.push(`scene: inventory id has no scene node: ${item.id}`);
    }
  }
  return errors;
}

export function validateEdges(
  edges: BoardEdge[],
  inventory: InventoryItem[],
  sourceIds: Set<string>,
): string[] {
  const errors: string[] = [];
  if (!Array.isArray(edges)) return ["edges: must be an array"];
  const itemIds = new Set(inventory.map((item) => item.id));
  for (const duplicate of duplicates(edges.map((edge) => edge?.id))) {
    errors.push(`edge id duplicated: ${String(duplicate)}`);
  }
  for (const edge of edges) {
    for (const key of ["id", "from", "to", "protocol", "note"] as const) {
      if (!nonEmpty(edge[key])) errors.push(`edge ${edge.id}: missing ${key}`);
    }
    if (!EDGE_KINDS.has(edge.kind)) errors.push(`edge ${edge.id}: bad kind`);
    if (!EDGE_SCOPES.has(edge.scope)) errors.push(`edge ${edge.id}: bad scope`);
    if (!itemIds.has(edge.from)) errors.push(`edge ${edge.id}: unknown from ${edge.from}`);
    if (!itemIds.has(edge.to)) errors.push(`edge ${edge.id}: unknown to ${edge.to}`);
    if (edge.from === edge.to) errors.push(`edge ${edge.id}: self edge`);
    if (!Array.isArray(edge.sourceIds) || edge.sourceIds.length === 0) {
      errors.push(`edge ${edge.id}: sourceIds empty`);
    }
    for (const sid of edge.sourceIds ?? []) {
      if (!sourceIds.has(sid)) errors.push(`edge ${edge.id}: unknown sourceId ${sid}`);
    }
    for (const duplicate of duplicates(edge.sourceIds ?? [])) {
      errors.push(`edge ${edge.id}: duplicate sourceId ${duplicate}`);
    }
  }
  return errors;
}

export function validateLessons(
  lessons: Lesson[],
  edges: BoardEdge[],
  inventory: InventoryItem[],
  defaultLessonId: string,
): string[] {
  const errors: string[] = [];
  if (!Array.isArray(lessons) || lessons.length === 0) {
    return ["lessons: must contain at least one lesson"];
  }
  for (const duplicate of duplicates(lessons.map((lesson) => lesson?.id))) {
    errors.push(`lesson id duplicated: ${String(duplicate)}`);
  }
  const edgeIds = new Set(edges.map((edge) => edge.id));
  const itemIds = new Set(inventory.map((item) => item.id));
  if (!lessons.some((lesson) => lesson.id === defaultLessonId)) {
    errors.push(`defaultLessonId not found: ${defaultLessonId}`);
  }
  for (const lesson of lessons) {
    for (const key of ["id", "title", "question", "intro", "disclaimer"] as const) {
      if (!nonEmpty(lesson[key])) errors.push(`lesson ${lesson.id}: missing ${key}`);
    }
    if (!Array.isArray(lesson.assumptions) || lesson.assumptions.length === 0) {
      errors.push(`lesson ${lesson.id}: assumptions empty`);
    }
    if (!finite(lesson.totalMs) || lesson.totalMs <= 0) {
      errors.push(`lesson ${lesson.id}: bad totalMs`);
    }
    if (!Array.isArray(lesson.steps) || lesson.steps.length === 0) {
      errors.push(`lesson ${lesson.id}: no steps`);
      continue;
    }
    let previousEnd = 0;
    const stepIds = new Set<string>();
    for (const [i, step] of lesson.steps.entries()) {
      if (stepIds.has(step.id)) errors.push(`lesson ${lesson.id}: duplicate step ${step.id}`);
      stepIds.add(step.id);
      if (step.index !== i + 1) errors.push(`step ${step.id}: index should be ${i + 1}`);
      if (
        !finite(step.startMs) ||
        !finite(step.endMs) ||
        step.startMs >= step.endMs ||
        step.startMs !== previousEnd
      ) {
        errors.push(`step ${step.id}: time range is not contiguous`);
      }
      previousEnd = step.endMs;
      for (const key of ["label", "title", "body", "technical"] as const) {
        if (!nonEmpty(step[key])) errors.push(`step ${step.id}: missing ${key}`);
      }
      if (!itemIds.has(step.focusId)) errors.push(`step ${step.id}: unknown focusId ${step.focusId}`);
      if (step.side !== "top" && step.side !== "bottom") {
        errors.push(`step ${step.id}: bad side`);
      }
      for (const eid of step.edgeIds ?? []) {
        if (!edgeIds.has(eid)) errors.push(`step ${step.id}: unknown edgeId ${eid}`);
      }
      for (const id of step.highlightIds ?? []) {
        if (!itemIds.has(id)) errors.push(`step ${step.id}: unknown highlightId ${id}`);
      }
    }
    if (previousEnd !== lesson.totalMs) {
      errors.push(`lesson ${lesson.id}: step time does not end at totalMs`);
    }
    for (const sid of lesson.reviewStepIds ?? []) {
      if (!stepIds.has(sid)) errors.push(`lesson ${lesson.id}: review step unknown ${sid}`);
    }
    if (lesson.quiz) {
      if (!stepIds.has(lesson.quiz.wrongStepId)) {
        errors.push(`lesson ${lesson.id}: quiz wrongStepId unknown`);
      }
      if (!lesson.quiz.options.some((option) => option.correct)) {
        errors.push(`lesson ${lesson.id}: quiz has no correct option`);
      }
      for (const duplicate of duplicates(lesson.quiz.options.map((option) => option.id))) {
        errors.push(`lesson ${lesson.id}: quiz option duplicated ${duplicate}`);
      }
    }
  }
  return errors;
}

export function validateKnowledge(
  cards: KnowledgeCard[],
  inventory: InventoryItem[],
): string[] {
  const errors: string[] = [];
  if (!Array.isArray(cards)) return ["knowledge: cards must be an array"];
  const itemIds = new Set(inventory.map((item) => item.id));
  for (const duplicate of duplicates(cards.map((card) => card?.id))) {
    errors.push(`knowledge card id duplicated: ${String(duplicate)}`);
  }
  for (const card of cards) {
    if (!itemIds.has(card.id)) errors.push(`knowledge card: unknown id ${card.id}`);
    for (const key of [
      "title",
      "family",
      "question",
      "lead",
      "powerOffTitle",
      "powerOff",
      "evidence",
    ] as const) {
      if (!nonEmpty(card[key])) errors.push(`knowledge ${card.id}: missing ${key}`);
    }
    const blockKeys = (card.blocks ?? []).map((block) => block.key);
    for (const key of BLOCK_KEYS) {
      if (!blockKeys.includes(key as never)) errors.push(`knowledge ${card.id}: missing block ${key}`);
    }
    for (const block of card.blocks ?? []) {
      for (const key of ["label", "plain", "technical"] as const) {
        if (!nonEmpty(block[key])) errors.push(`knowledge ${card.id}: block ${block.key} missing ${key}`);
      }
    }
  }
  return errors;
}

export function validateIndex(index: BoardsIndex): string[] {
  const errors: string[] = [];
  if (!index || index.schemaVersion !== 1) errors.push("index: schemaVersion must be 1");
  if (!Array.isArray(index.boards) || index.boards.length === 0) {
    errors.push("index: boards empty");
    return errors;
  }
  if (!index.boards.some((board) => board.id === index.defaultBoardId)) {
    errors.push("index: defaultBoardId not found");
  }
  for (const duplicate of duplicates(index.boards.map((board) => board.id))) {
    errors.push(`index: board id duplicated ${duplicate}`);
  }
  for (const board of index.boards) {
    if (!nonEmpty(board.id) || !nonEmpty(board.name)) errors.push("index: board missing id/name");
    if (!Array.isArray(board.revisions) || board.revisions.length === 0) {
      errors.push(`index: board ${board.id} has no revisions`);
      continue;
    }
    for (const duplicate of duplicates(board.revisions.map((revision) => revision.id))) {
      errors.push(`index: revision id duplicated ${duplicate}`);
    }
    for (const revision of board.revisions) {
      for (const key of ["id", "label", "displayLabel", "notice", "path"] as const) {
        if (!nonEmpty(revision[key])) errors.push(`index: revision ${revision.id} missing ${key}`);
      }
      if (revision.defaultSide !== "top" && revision.defaultSide !== "bottom") {
        errors.push(`index: revision ${revision.id} bad defaultSide`);
      }
      if (
        revision.defaultView !== undefined &&
        revision.defaultView !== "2d" &&
        revision.defaultView !== "3d"
      ) {
        errors.push(`index: revision ${revision.id} bad defaultView`);
      }
      if (!Number.isInteger(revision.defaultStep) || revision.defaultStep < 0) {
        errors.push(`index: revision ${revision.id} bad defaultStep`);
      }
      const frame = revision.boardFrame;
      if (!frame) {
        errors.push(`index: revision ${revision.id} missing boardFrame`);
      } else {
        if (frame.unit !== "mm") errors.push(`boardFrame ${revision.id}: unit must be mm`);
        for (const key of ["width", "height", "precisionMm"] as const) {
          if (!finite(frame[key]) || frame[key] <= 0) errors.push(`boardFrame ${revision.id}: bad ${key}`);
        }
        for (const value of [frame.nominal?.width, frame.nominal?.height, frame.dxfOutline?.width, frame.dxfOutline?.height]) {
          if (!finite(value) || value <= 0) errors.push(`boardFrame ${revision.id}: bad nominal/dxf size`);
        }
        if (frame.axes?.x !== "right" || frame.axes?.y !== "down") {
          errors.push(`boardFrame ${revision.id}: axes must be x right / y down`);
        }
        if (!Array.isArray(frame.sources) || frame.sources.length === 0) {
          errors.push(`boardFrame ${revision.id}: sources empty`);
        }
      }
      if (!revision.variantConfig || !Array.isArray(revision.variantConfig.options)) {
        errors.push(`index: revision ${revision.id} missing variantConfig`);
      }
      for (const key of ["inventory", "sources", "scene", "edges", "lessons", "knowledge"] as const) {
        if (!nonEmpty(revision.files?.[key])) errors.push(`index: revision ${revision.id} missing file ${key}`);
      }
      if (
        revision.files?.beginner !== undefined &&
        !nonEmpty(revision.files.beginner)
      ) {
        errors.push(`index: revision ${revision.id} has an empty beginner file`);
      }
      for (const entry of revision.coreIdentity ?? []) {
        if (!nonEmpty(entry.id) || !nonEmpty(entry.refdes)) {
          errors.push(`index: revision ${revision.id} bad coreIdentity`);
        }
      }
    }
  }
  return errors;
}

/** Validate one loaded revision. */
export function validateRevision(
  revision: RevisionEntry,
  data: RevisionData,
): string[] {
  const errors: string[] = [];
  const sourceIds = new Set((data.sources ?? []).map((source) => source.id));
  errors.push(...validateSources(data.sources));
  errors.push(...validateInventory(data.inventory, sourceIds, revision.boardFrame));
  errors.push(...validateVariants(revision.variantConfig, data.inventory));
  errors.push(...validateScene(data.scene, data.inventory, revision.boardFrame, sourceIds));
  errors.push(...validateEdges(data.edges, data.inventory, sourceIds));
  errors.push(...validateKnowledge(data.cards, data.inventory));
  errors.push(...validateCoreIdentity(revision.coreIdentity, data.inventory, data.cards));
  errors.push(
    ...validateLessons(data.lessons, data.edges, data.inventory, revision.defaultLessonId),
  );
  for (const sid of revision.boardFrame?.sources ?? []) {
    if (!sourceIds.has(sid)) errors.push(`boardFrame: unknown sourceId ${sid}`);
  }
  const defaultItem = data.inventory.find((item) => item.id === revision.defaultSelectionId);
  if (!defaultItem) errors.push(`defaultSelectionId not found: ${revision.defaultSelectionId}`);
  const defaultLesson = data.lessons.find((lesson) => lesson.id === revision.defaultLessonId);
  if (defaultLesson && revision.defaultStep >= defaultLesson.steps.length) {
    errors.push("defaultStep is outside default lesson");
  }
  if (revision.defaultView === "3d" && !data.scene.view3d) {
    errors.push("defaultView 3d requires scene.view3d");
  }
  if (data.beginner) {
    errors.push(...validateBeginnerData(data.beginner, data));
    errors.push(...validateBeginnerGlossary());
  }
  return errors;
}

function checkSourceRefs(
  ids: unknown,
  label: string,
  known: Set<string>,
  errors: string[],
): void {
  if (!Array.isArray(ids) || ids.length === 0) {
    errors.push(`${label}: sourceIds empty`);
    return;
  }
  for (const id of ids) {
    if (typeof id !== "string" || !known.has(id)) {
      errors.push(`${label}: unknown sourceId ${String(id)}`);
    }
  }
}

/**
 * T03A content checks. References stay as IDs only; all human text comes from
 * the per-revision beginner file, while generic terms live in beginner.ts.
 */
export function validateBeginnerData(
  beginner: BeginnerGuideFile,
  data: RevisionData,
): string[] {
  const errors: string[] = [];
  const sourceIds = new Set(data.sources.map((source) => source.id));
  const inventoryIds = new Set(data.inventory.map((item) => item.id));
  const smallParts = new Map(
    (data.scene.smallParts ?? []).map((part) => [part.refdes, part]),
  );
  if (beginner.schemaVersion !== 1) errors.push("beginner: schemaVersion must be 1");
  for (const key of ["id", "title", "kicker", "intro", "disclaimer"] as const) {
    if (!nonEmpty(beginner[key])) errors.push(`beginner: missing ${key}`);
  }
  if (!Array.isArray(beginner.roles) || beginner.roles.length === 0) {
    errors.push("beginner: roles empty");
  } else {
    const seen = new Set<string>();
    beginner.roles.forEach((role, index) => {
      const label = `beginner role[${index}]`;
      if (!nonEmpty(role.id)) errors.push(`${label}: missing id`);
      if (seen.has(role.id)) errors.push(`${label}: duplicate id ${role.id}`);
      seen.add(role.id);
      for (const key of ["label", "body"] as const) {
        if (!nonEmpty(role[key])) errors.push(`${label}: missing ${key}`);
      }
      if (!inventoryIds.has(role.focusId)) {
        errors.push(`${label}: unknown focusId ${String(role.focusId)}`);
      }
      checkSourceRefs(role.sourceIds, `${label} ${role.id ?? ""}`, sourceIds, errors);
    });
  }

  const steps = beginner.steps as Partial<BeginnerGuideFile["steps"]> | undefined;
  for (const stepId of BEGINNER_STEP_IDS) {
    const step = steps?.[stepId];
    if (!step) {
      errors.push(`beginner: missing step ${stepId}`);
      continue;
    }
    if (!nonEmpty(step.question)) errors.push(`beginner step ${stepId}: missing question`);
    if (!nonEmpty(step.lead)) errors.push(`beginner step ${stepId}: missing lead`);
    checkSourceRefs(step.sourceIds, `beginner step ${stepId}`, sourceIds, errors);
    for (const key of [
      "actionLabel",
      "successTitle",
      "success",
      "deep",
      "powerOff",
    ] as const) {
      if (step[key] !== undefined && !nonEmpty(step[key])) {
        errors.push(`beginner step ${stepId}: empty ${key}`);
      }
    }
    if (step.answerFocusId !== undefined) {
      if (!inventoryIds.has(step.answerFocusId)) {
        errors.push(`beginner step ${stepId}: unknown answerFocusId ${step.answerFocusId}`);
      }
    }
    if (step.wrong !== undefined) {
      for (const [id, explanation] of Object.entries(step.wrong)) {
        if (!inventoryIds.has(id)) {
          errors.push(`beginner step ${stepId}: unknown wrong id ${id}`);
        }
        if (!nonEmpty(explanation)) {
          errors.push(`beginner step ${stepId}: empty wrong explanation for ${id}`);
        }
      }
    }
  }

  if (!Array.isArray(beginner.socInternal) || beginner.socInternal.length === 0) {
    errors.push("beginner: socInternal empty");
  } else {
    const seen = new Set<string>();
    for (const part of beginner.socInternal) {
      if (!nonEmpty(part.id) || !nonEmpty(part.label) || !nonEmpty(part.text)) {
        errors.push("beginner: invalid socInternal part");
      }
      if (seen.has(part.id)) errors.push(`beginner: duplicate socInternal id ${part.id}`);
      seen.add(part.id);
    }
  }

  if (
    !beginner.smallPartCopy ||
    !nonEmpty(beginner.smallPartCopy.whyMany) ||
    !nonEmpty(beginner.smallPartCopy.missingOne)
  ) {
    errors.push("beginner: smallPartCopy incomplete");
  }
  if (!Array.isArray(beginner.smallPartSamples)) {
    errors.push("beginner: smallPartSamples must be an array");
  } else {
    const seen = new Set<string>();
    for (const sample of beginner.smallPartSamples) {
      const label = `beginner small sample ${sample.refdes}`;
      if (seen.has(sample.refdes)) errors.push(`${label}: duplicate refdes`);
      seen.add(sample.refdes);
      const part = smallParts.get(sample.refdes);
      if (!part) errors.push(`${label}: refdes not in scene.smallParts`);
      if (part && part.kind !== sample.kind) errors.push(`${label}: kind mismatch`);
      if (sample.evidenceLevel !== "verified" && sample.evidenceLevel !== "category-only") {
        errors.push(`${label}: bad evidenceLevel`);
      }
      for (const key of [
        "categoryLabel",
        "commonPurpose",
        "evidence",
      ] as const) {
        if (!nonEmpty(sample[key])) errors.push(`${label}: missing ${key}`);
      }
      checkSourceRefs(sample.sourceIds, label, sourceIds, errors);
    }
  }

  const targets = beginner.quiz?.targets;
  const prompts = beginner.quiz?.prompts;
  if (!Array.isArray(targets) || targets.length === 0) {
    errors.push("beginner: quiz targets empty");
  } else {
    const ids = new Set(targets.map((target) => target.id));
    for (const target of targets) {
      const label = `beginner quiz target ${target.id}`;
      if (!nonEmpty(target.id) || !nonEmpty(target.label) || !nonEmpty(target.short)) {
        errors.push(`${label}: incomplete target`);
      }
      if (target.focusId !== null && !inventoryIds.has(target.focusId)) {
        errors.push(`${label}: unknown focusId ${String(target.focusId)}`);
      }
      checkSourceRefs(target.sourceIds, label, sourceIds, errors);
    }
    if (!Array.isArray(prompts) || prompts.length === 0) {
      errors.push("beginner: quiz prompts empty");
    } else {
      const promptIds = new Set<string>();
      for (const prompt of prompts) {
        const label = `beginner quiz prompt ${prompt.id}`;
        if (!nonEmpty(prompt.id) || !nonEmpty(prompt.prompt) || !nonEmpty(prompt.success)) {
          errors.push(`${label}: incomplete prompt`);
        }
        if (promptIds.has(prompt.id)) errors.push(`${label}: duplicate id`);
        promptIds.add(prompt.id);
        if (!ids.has(prompt.answerId)) errors.push(`${label}: unknown answerId ${prompt.answerId}`);
        for (const targetId of ids) {
          if (targetId === prompt.answerId) continue;
          if (!nonEmpty(prompt.wrong?.[targetId])) {
            errors.push(`${label}: missing wrong explanation for ${targetId}`);
          }
        }
        checkSourceRefs(prompt.sourceIds, label, sourceIds, errors);
      }
    }
  }

  if (!Array.isArray(beginner.aliases)) {
    errors.push("beginner: aliases must be an array");
  } else {
    const owners = new Map<string, string>();
    for (const entry of beginner.aliases) {
      if (!inventoryIds.has(entry.id)) {
        errors.push(`beginner alias: unknown id ${entry.id}`);
      }
      if (!Array.isArray(entry.aliases) || entry.aliases.length === 0) {
        errors.push(`beginner alias ${entry.id}: empty aliases`);
        continue;
      }
      for (const raw of entry.aliases) {
        const alias = normalizeLookupQuery(raw);
        if (!alias) {
          errors.push(`beginner alias ${entry.id}: empty alias`);
          continue;
        }
        const owner = owners.get(alias);
        if (owner && owner !== entry.id) {
          errors.push(`beginner alias conflict: ${raw} (${owner} vs ${entry.id})`);
        }
        owners.set(alias, entry.id);
      }
    }
  }
  return errors;
}

/** Generic dictionary checks: unique aliases, required terms and valid inline references. */
export function validateGlossaryTerms(terms: readonly GlossaryTerm[]): string[] {
  const errors: string[] = [];
  const seen = new Map<string, string>();
  const ids = new Set<string>();
  for (const term of terms) {
    if (!nonEmpty(term.id) || !nonEmpty(term.label)) {
      errors.push("glossary: term missing id/label");
    }
    if (ids.has(term.id)) errors.push(`glossary: duplicate id ${term.id}`);
    ids.add(term.id);
    for (const key of ["chinese", "plain", "example", "confused"] as const) {
      if (!nonEmpty(term[key])) errors.push(`glossary ${term.id}: missing ${key}`);
    }
    const names = [term.label, ...(term.aliases ?? [])];
    for (const raw of names) {
      const alias = normalizeLookupQuery(raw);
      if (!alias) {
        errors.push(`glossary ${term.id}: empty alias`);
        continue;
      }
      const owner = seen.get(alias);
      if (owner && owner !== term.id) {
        errors.push(`glossary alias conflict: ${raw} (${owner} vs ${term.id})`);
      }
      seen.set(alias, term.id);
    }
  }
  return errors;
}

export function validateBeginnerGlossary(): string[] {
  const errors = validateGlossaryTerms(BEGINNER_TERMS);
  for (const id of GUIDE_INLINE_TERM_IDS) {
    if (!BEGINNER_TERM_BY_ID.has(id)) errors.push(`glossary: inline reference unknown: ${id}`);
  }
  return errors;
}

export function validateLoadedCatalog(
  index: BoardsIndex,
  revisions: RevisionData[],
): string[] {
  const errors = validateIndex(index);
  for (const board of index.boards ?? []) {
    for (const revision of board.revisions ?? []) {
      const data = revisions.find(
        (candidate) => candidate.revision.path === revision.path,
      );
      if (!data) {
        errors.push(`index: revision data not loaded: ${revision.path}`);
        continue;
      }
      errors.push(...validateRevision(revision, data));
    }
  }
  return errors;
}

export function validateState(state: AppState, data: RevisionData): string[] {
  const errors: string[] = [];
  if (!isValidVariantValue(data.revision.variantConfig, state.variant)) {
    errors.push(`state: unknown variant ${state.variant}`);
  }
  const selected = data.inventory.find((item) => item.id === state.selection);
  if (!selected) {
    errors.push(`state: unknown selection ${state.selection}`);
  } else if (!isItemListed(selected, data.revision.variantConfig, state.variant)) {
    errors.push(`state: selection ${state.selection} is not listed in variant ${state.variant}`);
  }
  const lesson = data.lessons.find((entry) => entry.id === state.lesson);
  if (!lesson) {
    errors.push(`state: unknown lesson ${state.lesson}`);
  }
  if (!Number.isInteger(state.t) || state.t < 0) errors.push("state: t must be step index");
  if (lesson && (state.t >= lesson.steps.length || state.t < 0)) {
    errors.push("state: t is outside lesson");
  }
  if (state.mode === "lesson" && lesson) {
    const step = lesson.steps[state.t];
    if (step && state.selection !== step.focusId) {
      errors.push("state: lesson selection must match the active step focusId");
    }
    if (step && state.side !== step.side) {
      errors.push("state: lesson side must match the active step side");
    }
  }
  if (state.side !== "top" && state.side !== "bottom") errors.push("state: bad side");
  if (state.view !== "2d" && state.view !== "3d") errors.push("state: bad view");
  if (state.liftedId !== null) {
    const lifted = data.inventory.find((item) => item.id === state.liftedId);
    if (!lifted) errors.push(`state: unknown liftedId ${state.liftedId}`);
    if (state.view === "2d") errors.push("state: a 2D view cannot have a liftedId");
  }
  return errors;
}

export function isValidVariantValue(config: VariantConfig, value: string): boolean {
  return config.options.some((option) => option.value === value);
}

export function isItemListed(
  item: InventoryItem,
  config: VariantConfig,
  value: string,
): boolean {
  if (item.population !== "optional") return true;
  const option = config.options.find((entry) => entry.value === value);
  return Boolean(option?.includes.includes(item.id));
}

/** A visible, physically mounted board part (external media and DNP are not). */
export function isItemInstalled(
  item: InventoryItem,
  config: VariantConfig,
  value: string,
): boolean {
  if (item.population === "not-fitted" || item.population === "external") return false;
  if (item.population === "optional") return isItemListed(item, config, value);
  return true;
}

export function isSceneNodeDrawable(
  node: SceneNode,
  inventory: InventoryItem[],
  config: VariantConfig,
  value: string,
): boolean {
  if (node.geometry === null) return false;
  const item = inventory.find((candidate) => candidate.id === node.id);
  return Boolean(item && isItemInstalled(item, config, value));
}
