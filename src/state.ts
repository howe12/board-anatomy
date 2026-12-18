import type {
  AppState,
  BoardEntry,
  BoardFrame,
  BoardSide,
  InventoryItem,
  Lesson,
  LessonStep,
  PointMm,
  RevisionData,
  RevisionEntry,
  SceneNode,
  VariantOption,
} from "./types";
import { isItemListed, isValidVariantValue } from "./validate";

export function findBoard(
  index: { boards: BoardEntry[] },
  boardId: string,
): BoardEntry | undefined {
  return index.boards.find((board) => board.id === boardId);
}

export function findRevision(
  board: BoardEntry,
  revisionId: string,
): RevisionEntry | undefined {
  return board.revisions.find((revision) => revision.id === revisionId);
}

export function getVariantOption(
  data: RevisionData,
  value: string,
): VariantOption {
  return (
    data.revision.variantConfig.options.find((option) => option.value === value) ??
    data.revision.variantConfig.options.find(
      (option) => option.value === data.revision.variantConfig.defaultValue,
    ) ??
    data.revision.variantConfig.options[0]
  );
}

export function getLesson(data: RevisionData, lessonId: string): Lesson {
  return (
    data.lessons.find((lesson) => lesson.id === lessonId) ??
    data.lessons.find((lesson) => lesson.id === data.revision.defaultLessonId) ??
    data.lessons[0]
  );
}

export function getActiveStep(
  data: RevisionData,
  state: AppState,
): LessonStep | null {
  if (state.mode !== "lesson") return null;
  const lesson = getLesson(data, state.lesson);
  return lesson.steps[state.t] ?? null;
}

export function getSelectedItem(
  data: RevisionData,
  state: AppState,
): InventoryItem {
  return (
    data.inventory.find((item) => item.id === state.selection) ??
    data.inventory.find((item) => item.id === data.revision.defaultSelectionId) ??
    data.inventory[0]
  );
}

export function getSelectedNode(
  data: RevisionData,
  state: AppState,
): SceneNode | null {
  return data.scene.nodes.find((node) => node.id === state.selection) ?? null;
}

export function getPrimaryItems(
  data: RevisionData,
  state: AppState,
): InventoryItem[] {
  const byId = new Map(data.inventory.map((item) => [item.id, item]));
  return data.scene.nodes
    .filter((node) => node.primary)
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map((node) => byId.get(node.id))
    .filter(
      (item): item is InventoryItem =>
        Boolean(item && isItemListed(item, data.revision.variantConfig, state.variant)),
    );
}

export function getListedItems(
  data: RevisionData,
  state: AppState,
): InventoryItem[] {
  const order = new Map(data.scene.nodes.map((node) => [node.id, node.order]));
  return data.inventory
    .filter((item) => isItemListed(item, data.revision.variantConfig, state.variant))
    .slice()
    .sort(
      (a, b) =>
        (order.get(a.id) ?? 1000) - (order.get(b.id) ?? 1000) ||
        a.id.localeCompare(b.id),
    );
}

export function neighborIds(data: RevisionData, id: string): string[] {
  const ids = new Set<string>();
  for (const edge of data.edges) {
    if (edge.from === id) ids.add(edge.to);
    if (edge.to === id) ids.add(edge.from);
  }
  ids.delete(id);
  return [...ids];
}

export function getInitialState(data: RevisionData): AppState {
  return {
    board: data.revision.path.split("/")[0],
    revision: data.revision.id,
    variant: data.revision.variantConfig.defaultValue,
    mode: "lesson",
    selection: data.revision.defaultSelectionId,
    lesson: data.revision.defaultLessonId,
    t: data.revision.defaultStep,
    side: data.revision.defaultSide,
    view: data.revision.defaultView ?? "2d",
    liftedId: null,
    cameraOverride: null,
  };
}

export function selectItem(
  state: AppState,
  data: RevisionData,
  id: string,
): AppState {
  const item = data.inventory.find((candidate) => candidate.id === id);
  if (!item || !isItemListed(item, data.revision.variantConfig, state.variant)) {
    return state;
  }
  const side: BoardSide =
    item.side === "top" || item.side === "bottom" ? item.side : state.side;
  return {
    ...state,
    mode: "free",
    selection: id,
    side,
    liftedId: null,
    cameraOverride: null,
  };
}

export function goToStep(
  state: AppState,
  data: RevisionData,
  stepIndex: number,
): AppState {
  const lesson = getLesson(data, state.lesson);
  const step = lesson.steps[stepIndex];
  if (!step) return state;
  return {
    ...state,
    mode: "lesson",
    t: stepIndex,
    selection: step.focusId,
    side: step.side,
    liftedId: null,
    cameraOverride: null,
  };
}

export function nextStep(state: AppState, data: RevisionData): AppState {
  const lesson = getLesson(data, state.lesson);
  const index = state.mode === "lesson" ? state.t + 1 : 0;
  return index < lesson.steps.length ? goToStep(state, data, index) : state;
}

export function previousStep(state: AppState, data: RevisionData): AppState {
  const lesson = getLesson(data, state.lesson);
  const index = state.mode === "lesson" ? state.t - 1 : 0;
  return index >= 0 ? goToStep(state, data, index) : state;
}

export function canGoNext(state: AppState, data: RevisionData): boolean {
  return state.mode === "lesson" && state.t < getLesson(data, state.lesson).steps.length - 1;
}

export function canGoPrevious(state: AppState, data: RevisionData): boolean {
  return state.mode === "lesson" && state.t > 0;
}

export function enterLessonFromFree(state: AppState, data: RevisionData): AppState {
  return goToStep(state, data, 0);
}

export function setSide(state: AppState, side: BoardSide): AppState {
  return { ...state, side, mode: "free", liftedId: null, cameraOverride: null };
}

export function setView(state: AppState, view: "2d" | "3d"): AppState {
  return { ...state, view, liftedId: null, cameraOverride: null };
}

/**
 * Map a selected inventory id to the scene node that can actually be lifted.
 * T03 only gives liftMm to U1/U10/J6; a logical child such as sdmmc0-host
 * borrows its parent SoC's geometry and does not create a second fake chip.
 */
export function liftTargetNodeId(data: RevisionData, id: string): string | null {
  const node = data.scene.nodes.find((entry) => entry.id === id);
  if (node?.geometry && node.model3d?.liftMm && node.model3d.liftMm > 0) {
    return node.id;
  }
  if (node?.parentId) {
    const parent = data.scene.nodes.find((entry) => entry.id === node.parentId);
    if (parent?.geometry && parent.model3d?.liftMm && parent.model3d.liftMm > 0) {
      return parent.id;
    }
  }
  return null;
}

export function setVariant(
  state: AppState,
  data: RevisionData,
  value: string,
): AppState {
  if (!isValidVariantValue(data.revision.variantConfig, value)) return state;
  const variant = value;
  const current = data.inventory.find((item) => item.id === state.selection);
  if (current && !isItemListed(current, data.revision.variantConfig, variant)) {
    if (state.mode === "lesson") {
      const lesson = getLesson(data, state.lesson);
      const step = lesson.steps[state.t];
      return {
        ...state,
        variant,
        selection: step?.focusId ?? data.revision.defaultSelectionId,
        side: step?.side ?? data.revision.defaultSide,
        liftedId: null,
      };
    }
    return {
      ...state,
      variant,
      selection: data.revision.defaultSelectionId,
      side: data.revision.defaultSide,
      mode: "free",
      liftedId: null,
    };
  }
  return { ...state, variant, liftedId: null };
}

export function resetState(data: RevisionData): AppState {
  return getInitialState(data);
}

export function frameToBackDisplay(
  point: PointMm,
  frame: BoardFrame,
): PointMm {
  return { x: frame.width - point.x, y: point.y };
}

/** The same mirror is its own inverse; split out for intention-revealing tests. */
export function frameFromBackDisplay(
  point: PointMm,
  frame: BoardFrame,
): PointMm {
  return { x: frame.width - point.x, y: point.y };
}

export function framePointForSide(
  point: PointMm,
  side: BoardSide,
  frame: BoardFrame,
): PointMm {
  return side === "bottom" ? frameToBackDisplay(point, frame) : point;
}

export function serializeHash(state: AppState): string {
  const params = new URLSearchParams({
    board: state.board,
    revision: state.revision,
    variant: state.variant,
    mode: state.mode,
    selection: state.selection,
    lesson: state.lesson,
    t: String(state.t),
    side: state.side,
    view: state.view,
  });
  return `#${params.toString()}`;
}

export function stateFromHash(
  hash: string,
  base: AppState,
  data: RevisionData,
): AppState {
  if (!hash || hash === "#") return base;
  const params = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const variant =
    params.get("variant") && isValidVariantValue(data.revision.variantConfig, params.get("variant")!)
      ? params.get("variant")!
      : base.variant;
  const lessonId = data.lessons.some((lesson) => lesson.id === params.get("lesson"))
    ? params.get("lesson")!
    : base.lesson;
  const lesson = getLesson(data, lessonId);
  const sideParam = params.get("side");
  const side: BoardSide =
    sideParam === "top" || sideParam === "bottom" ? sideParam : base.side;
  const mode = params.get("mode") === "free" || params.get("mode") === "lesson"
    ? (params.get("mode") as "free" | "lesson")
    : base.mode;
  const viewParam = params.get("view");
  const view: "2d" | "3d" =
    viewParam === "2d" || viewParam === "3d" ? viewParam : base.view;
  let next: AppState = {
    ...base,
    variant,
    lesson: lessonId,
    mode,
    side,
    view,
    liftedId: null,
  };
  if (mode === "lesson") {
    const rawTParam = params.get("t");
    const rawT =
      rawTParam === null || rawTParam.trim() === "" ? Number.NaN : Number(rawTParam);
    const t = Number.isInteger(rawT) && rawT >= 0 && rawT < lesson.steps.length
      ? rawT
      : base.t < lesson.steps.length
        ? base.t
        : 0;
    const step = lesson.steps[t];
    next = { ...next, t, selection: step.focusId, side: step.side };
  } else {
    const sel = params.get("selection");
    const item = data.inventory.find((candidate) => candidate.id === sel);
    if (item && isItemListed(item, data.revision.variantConfig, variant)) {
      next = { ...next, selection: item.id };
    } else {
      const fallback = data.inventory.find(
        (candidate) => candidate.id === data.revision.defaultSelectionId,
      );
      next = { ...next, selection: fallback?.id ?? data.inventory[0].id };
    }
    if (params.get("t")) {
      const rawT = Number(params.get("t"));
      if (Number.isInteger(rawT) && rawT >= 0 && rawT < lesson.steps.length) next.t = rawT;
    }
  }
  return next;
}
