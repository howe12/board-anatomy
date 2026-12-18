import "./styles.css";
import { loadCatalog, loadedRevision, type BrowserCatalog } from "./data";
import type {
  AppState,
  BoardEntry,
  RevisionData,
} from "./types";
import {
  canGoNext,
  canGoPrevious,
  findBoard,
  getInitialState,
  resetState,
  selectItem,
  serializeHash,
  setSide,
  setVariant,
  setView,
  liftTargetNodeId,
  stateFromHash,
  goToStep,
  nextStep,
  previousStep,
} from "./state";
import {
  overlayLabel,
  renderApp,
  renderOverlay,
  type Overlay,
  type RenderContext,
} from "./render";
import { validateState } from "./validate";
import {
  BEGINNER_TERM_BY_ID,
  advanceBeginnerSession,
  beginnerStepId,
  canBeginnerAdvance,
  createBeginnerSession,
  guideQuizPrompt,
  guideSuppressesSelection,
  isBeginnerQuizComplete,
  previousBeginnerSession,
  skipBeginnerStep,
  type BeginnerSession,
} from "./beginner";
import { filterSearchOverlay } from "./beginnerRender";

const appRoot = document.querySelector<HTMLDivElement>("#app")!;
const dialog = document.querySelector<HTMLDialogElement>("#overlay")!;

let catalog: BrowserCatalog | null = null;
let state: AppState | null = null;
let overlay: Overlay | null = null;
let dialogOpener: HTMLElement | null = null;
let webgl2Available = false;
let threeError: string | null = null;
let stage3d: import("./three3d").BoardStage3D | null = null;
let stage3dLoading = false;
let beginnerSession: BeginnerSession | null = null;
let guideReturnState: AppState | null = null;

const mobileQuery = window.matchMedia("(max-width: 1020px)");

function currentData(): RevisionData {
  if (!catalog || !state) throw new Error("App is not loaded");
  const data = loadedRevision(catalog, state.board, state.revision);
  if (!data) throw new Error(`Missing revision ${state.board}/${state.revision}`);
  return data;
}

function currentBoard(): BoardEntry {
  if (!catalog || !state) throw new Error("App is not loaded");
  const board = findBoard(catalog.index, state.board);
  if (!board) throw new Error(`Missing board ${state.board}`);
  return board;
}

function context(): RenderContext {
  return {
    board: currentBoard(),
    data: currentData(),
    state: state as AppState,
    webglAvailable: webgl2Available,
    threeError,
    beginner: beginnerSession,
  };
}

function isMobile(): boolean {
  return mobileQuery.matches;
}

function writeHash(replace = true): void {
  if (!state) return;
  const next = serializeHash(state);
  if (location.hash === next) return;
  if (replace) history.replaceState(null, "", next);
  else location.hash = next;
}

function setDialogKind(kind: string): void {
  dialog.dataset.kind = kind;
  dialog.classList.toggle("is-sheet", kind === "detail" || kind === "catalog" || kind === "beginner");
}

function updateOverlay(show: boolean): void {
  if (!overlay) {
    dialog.innerHTML = "";
    dialog.removeAttribute("aria-label");
    setDialogKind("");
    return;
  }
  const ctx = context();
  dialog.innerHTML = renderOverlay(overlay, ctx);
  dialog.setAttribute("aria-label", overlayLabel(overlay, ctx));
  setDialogKind(overlay.type);
  if (show && !dialog.open) {
    dialog.showModal();
  }
}

function showOverlay(next: Overlay, opener?: HTMLElement | null): void {
  overlay = next;
  if (opener) dialogOpener = opener;
  else if (!dialog.open && document.activeElement instanceof HTMLElement) {
    dialogOpener = document.activeElement;
  }
  updateOverlay(true);
  if (dialog.open) {
    const preferred = dialog.querySelector<HTMLElement>("[data-autofocus]");
    const close = dialog.querySelector<HTMLElement>(".dialog-close");
    (preferred ?? close)?.focus({ preventScroll: true });
  }
}

function dismissOverlay(): void {
  // Suppress the close-event focus restoration when state is about to re-render.
  dialogOpener = null;
  overlay = null;
  if (dialog.open) dialog.close();
  dialog.innerHTML = "";
  dialog.removeAttribute("aria-label");
  setDialogKind("");
}

function renderAll(keepOverlay: boolean): void {
  if (!state) return;
  appRoot.innerHTML = renderApp(context());
  if (keepOverlay && overlay) {
    updateOverlay(false);
  } else if (overlay) {
    updateOverlay(false);
  }
  writeHash();
  syncStage3D();
}

function supportsWebGL2(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

function normalizeStateForBrowser(next: AppState): AppState {
  if (next.view === "3d" && (!webgl2Available || threeError)) {
    return { ...next, view: "2d", liftedId: null };
  }
  return next;
}

function stageAnnotation():
  | { beginner: boolean; showRefdes: boolean; suppressSelection: boolean }
  | undefined {
  if (!beginnerSession) return undefined;
  const guide = currentData().beginner;
  return {
    beginner: true,
    showRefdes: beginnerSession.showRefdes,
    suppressSelection: Boolean(
      guide && guideSuppressesSelection(beginnerSession, guide),
    ),
  };
}

function syncStage3D(): void {
  if (!state) return;
  const slot = appRoot.querySelector<HTMLElement>("[data-stage3d-slot]");
  if (state.view !== "3d" || !slot) {
    stage3d?.setActive(false);
    return;
  }
  if (stage3d) {
    if (stage3d.host.parentElement !== slot) slot.replaceChildren(stage3d.host);
    stage3d.setActive(true);
    stage3d.update({ data: currentData(), state, annotation: stageAnnotation() });
    return;
  }
  if (stage3dLoading) return;
  if (threeError) {
    state = { ...state, view: "2d", liftedId: null };
    renderAll(false);
    return;
  }
  stage3dLoading = true;
  void (async () => {
    try {
      const module = await import("./three3d");
      const host = document.createElement("div");
      const created = new module.BoardStage3D(
        host,
        { data: currentData(), state: state as AppState, annotation: stageAnnotation() },
        {
          onSelect: (id) => handleSelect(id, false, null),
          onSmallPartSelect: (refdes) => handleSmallPartSelect(refdes),
        },
      );
      stage3d = created;
      stage3dLoading = false;
      if (state?.view === "3d") syncStage3D();
      else created.setActive(false);
    } catch (error) {
      console.error(error);
      stage3dLoading = false;
      threeError = "三维视图加载失败，已显示二维图解。";
      if (state?.view === "3d") {
        state = { ...state, view: "2d", liftedId: null };
        renderAll(false);
      }
    }
  })();
}

function focusSnapshot(): string | null {
  const active = document.activeElement;
  if (!(active instanceof Element) || active === document.body) return null;
  const styleScope = active.closest("#overlay")
    ? "#overlay "
    : active.closest(".board-svg")
      ? ".board-svg "
      : "";
  const action = active.getAttribute("data-action");
  if (!action) return null;
  if (action === "select") {
    const id = active.getAttribute("data-id");
    return id
      ? `${styleScope}[data-action="select"][data-id="${CSS.escape(id)}"]`
      : null;
  }
  if (action === "set-side") {
    const side = active.getAttribute("data-side");
    return side ? `[data-action="set-side"][data-side="${CSS.escape(side)}"]` : null;
  }
  if (action === "set-view") {
    const view = active.getAttribute("data-view");
    return view ? `[data-action="set-view"][data-view="${CSS.escape(view)}"]` : null;
  }
  if (action === "goto-step") {
    const step = active.getAttribute("data-step");
    return step ? `[data-action="goto-step"][data-step="${CSS.escape(step)}"]` : null;
  }
  if (action === "toggle-variant") return `${styleScope}[data-action="toggle-variant"]`;
  return `${styleScope}[data-action="${CSS.escape(action)}"]`;
}

function restoreFocus(selector: string | null, fallback = ".detail-title"): void {
  if (!selector) return;
  const target = document.querySelector<HTMLElement>(selector);
  if (target && !("disabled" in target && (target as HTMLButtonElement).disabled)) {
    target.focus({ preventScroll: true });
  } else {
    const fallbackTarget = domFocusable(fallback);
    fallbackTarget?.focus({ preventScroll: true });
  }
}

function domFocusable(selector: string): HTMLElement | null {
  if (selector === ".detail-title") {
    return (
      dialog.querySelector<HTMLElement>(".detail-title") ??
      appRoot?.querySelector<HTMLElement>(".detail-title") ??
      null
    );
  }
  return document.querySelector<HTMLElement>(selector);
}

function updateAfterStateChange(options: {
  keepOverlay?: boolean;
  focusSelector?: string | null;
} = {}): void {
  const { keepOverlay = false, focusSelector = null } = options;
  renderAll(keepOverlay);
  if (keepOverlay && overlay && dialog.open) {
    if (focusSelector) restoreFocus(focusSelector);
    else dialog.querySelector<HTMLElement>(".dialog-close")?.focus();
  } else if (focusSelector) {
    restoreFocus(focusSelector);
  }
}

function openDetailAfterRender(opener: HTMLElement | null): void {
  if (!isMobile()) return;
  showOverlay({ type: "detail" }, opener);
}

function withLiftFor3D(next: AppState): AppState {
  if (next.view !== "3d") return next;
  return { ...next, liftedId: liftTargetNodeId(currentData(), next.selection) };
}

function guideScope(): HTMLElement {
  return dialog.open ? dialog : appRoot;
}

function focusGuideElement(selectors: string[]): void {
  const scope = guideScope();
  for (const selector of selectors) {
    const element = scope.querySelector<HTMLElement>(selector);
    if (
      element &&
      !("disabled" in element && (element as HTMLButtonElement).disabled)
    ) {
      element.focus({ preventScroll: true });
      return;
    }
  }
  const heading = scope.querySelector<HTMLElement>(".beginner-question");
  heading?.focus({ preventScroll: true });
}

function focusGuideHeading(): void {
  guideScope().querySelector<HTMLElement>(".beginner-question")?.focus({ preventScroll: true });
}

function revealGuideResult(): void {
  guideScope()
    .querySelector<HTMLElement>(".guide-feedback, .guide-success")
    ?.scrollIntoView({ block: "nearest" });
}

function focusGuideTerm(termId: string): void {
  const target = guideScope().querySelector<HTMLElement>(
    `[data-action="open-term"][data-term="${CSS.escape(termId)}"]`,
  );
  if (!target) return;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "nearest" });
}

function closeBeginnerTerm(): void {
  if (!beginnerSession?.termId) return;
  const termId = beginnerSession.termId;
  beginnerSession = { ...beginnerSession, termId: null };
  renderAll(false);
  focusGuideTerm(termId);
}

function startBeginnerGuide(): void {
  if (!state || beginnerSession) return;
  if (!currentData().beginner) return;
  guideReturnState = { ...state };
  beginnerSession = createBeginnerSession();
  if (overlay?.type === "welcome") dismissOverlay();
  renderAll(false);
  if (isMobile()) showOverlay({ type: "beginner" }, null);
  focusGuideElement(['[data-action="guide-start-scene"]']);
}

function exitBeginnerGuide(): void {
  if (!beginnerSession) return;
  const restore = guideReturnState;
  beginnerSession = null;
  guideReturnState = null;
  if (restore) state = { ...restore };
  if (dialog.open || overlay) dismissOverlay();
  renderAll(false);
  const entry = appRoot.querySelector<HTMLElement>('[data-action="open-welcome"]');
  entry?.focus({ preventScroll: true });
}

function guideFocusIdForSession(
  session: BeginnerSession,
  guide: NonNullable<RevisionData["beginner"]>,
): string | null {
  const stepId = beginnerStepId(session);
  if (stepId === "scene") {
    return session.roleIndex >= 0 ? guide.roles[session.roleIndex]?.focusId ?? null : null;
  }
  if (stepId === "card-slot") {
    return session.cardSlotSeen ? guide.steps["card-slot"].answerFocusId ?? null : null;
  }
  if (stepId === "requester") {
    return session.requesterCorrect ? guide.steps.requester.answerFocusId ?? null : null;
  }
  if (stepId === "runtime") {
    return session.runtimeCorrect ? guide.steps.runtime.answerFocusId ?? null : null;
  }
  if (stepId === "quiz") {
    const target = guide.quiz.targets.find((entry) => entry.id === session.quizSelected);
    return target?.focusId ?? null;
  }
  return null;
}

function focusGuideForSession(session: BeginnerSession, guide: NonNullable<RevisionData["beginner"]>): void {
  if (!state) return;
  const id = guideFocusIdForSession(session, guide);
  if (!id) return;
  const next = selectItem(state, currentData(), id);
  if (next !== state) state = next;
}

function applyGuideSelectOnly(id: string): void {
  if (!state) return;
  const next = selectItem(state, currentData(), id);
  if (next === state) return;
  state = next;
  renderAll(false);
}

function handleGuideAnswer(id: string): void {
  if (!state || !beginnerSession) return;
  const data = currentData();
  const guide = data.beginner;
  if (!guide) return;
  const stepId = beginnerStepId(beginnerSession);
  if (stepId !== "card-slot" && stepId !== "requester" && stepId !== "runtime") {
    applyGuideSelectOnly(id);
    return;
  }
  const next = selectItem(state, data, id);
  if (next === state) return;
  state = next;
  if (stepId === "card-slot") {
    if (id === guide.steps["card-slot"].answerFocusId) {
      beginnerSession = { ...beginnerSession, cardSlotSeen: true };
    }
  } else if (stepId === "requester") {
    beginnerSession = {
      ...beginnerSession,
      requesterAttempt: id,
      requesterCorrect: id === guide.steps.requester.answerFocusId,
    };
  } else {
    beginnerSession = {
      ...beginnerSession,
      runtimeAttempt: id,
      runtimeCorrect: id === guide.steps.runtime.answerFocusId,
    };
  }
  renderAll(false);
  const scope = guideScope();
  const sameOption = scope.querySelector<HTMLElement>(
    `[data-action="guide-answer"][data-id="${CSS.escape(id)}"]`,
  );
  if (sameOption && !("disabled" in sameOption && (sameOption as HTMLButtonElement).disabled)) {
    sameOption.focus({ preventScroll: true });
  } else {
    focusGuideElement(['[data-action="guide-next"]']);
  }
  revealGuideResult();
}

function handleGuideQuizAnswer(targetId: string): void {
  if (!state || !beginnerSession) return;
  const data = currentData();
  const guide = data.beginner;
  if (!guide || beginnerStepId(beginnerSession) !== "quiz") return;
  if (isBeginnerQuizComplete(beginnerSession, guide)) return;
  const target = guide.quiz.targets.find((entry) => entry.id === targetId);
  if (!target) return;
  beginnerSession = { ...beginnerSession, quizSelected: targetId };
  if (target.focusId) {
    const next = selectItem(state, data, target.focusId);
    if (next !== state) state = next;
  }
  renderAll(false);
  const option = guideScope().querySelector<HTMLElement>(
    `[data-action="guide-quiz-answer"][data-target="${CSS.escape(targetId)}"]`,
  );
  option?.focus({ preventScroll: true });
  revealGuideResult();
}

function handleSmallPartSelect(refdes: string): void {
  if (!state || !beginnerSession) return;
  const data = currentData();
  const guide = data.beginner;
  if (!guide || beginnerStepId(beginnerSession) !== "small-parts") return;
  const part = data.scene.smallParts?.find((entry) => entry.refdes === refdes);
  if (!part || (part.kind !== "capacitor" && part.kind !== "resistor")) return;
  beginnerSession = {
    ...beginnerSession,
    smallPicks: { ...beginnerSession.smallPicks, [part.kind]: refdes },
    termId: null,
  };
  renderAll(false);
  focusGuideHeading();
  guideScope()
    .querySelector<HTMLElement>(
      `.small-pick-card[data-small-refdes="${CSS.escape(refdes)}"]`,
    )
    ?.scrollIntoView({ block: "nearest" });
}

function handleGuideNext(): void {
  if (!state || !beginnerSession) return;
  const guide = currentData().beginner;
  if (!guide || !canBeginnerAdvance(beginnerSession, guide)) return;
  beginnerSession = advanceBeginnerSession(beginnerSession, guide);
  focusGuideForSession(beginnerSession, guide);
  renderAll(false);
  const scope = guideScope();
  const next = scope.querySelector<HTMLElement>('[data-action="guide-next"]');
  if (next && !("disabled" in next && (next as HTMLButtonElement).disabled)) {
    next.focus({ preventScroll: true });
  } else {
    focusGuideHeading();
  }
}

function handleGuidePrev(): void {
  if (!state || !beginnerSession) return;
  const guide = currentData().beginner;
  if (!guide) return;
  beginnerSession = previousBeginnerSession(beginnerSession, guide);
  focusGuideForSession(beginnerSession, guide);
  renderAll(false);
  focusGuideElement(['[data-action="guide-next"]', '[data-action="guide-answer"]']);
}

function handleGuideSkip(): void {
  if (!state || !beginnerSession) return;
  const guide = currentData().beginner;
  if (!guide) return;
  beginnerSession = skipBeginnerStep(beginnerSession, guide);
  focusGuideForSession(beginnerSession, guide);
  renderAll(false);
  focusGuideHeading();
}

function handleGuideRestart(): void {
  if (!beginnerSession) return;
  if (guideReturnState) state = { ...guideReturnState };
  beginnerSession = createBeginnerSession();
  renderAll(false);
  focusGuideElement(['[data-action="guide-start-scene"]']);
}

function handleGuideContinueLesson(): void {
  if (!state || !beginnerSession) return;
  const data = currentData();
  const base = guideReturnState ? { ...guideReturnState } : state;
  beginnerSession = null;
  guideReturnState = null;
  if (dialog.open || overlay) dismissOverlay();
  let next = goToStep(base, data, 0);
  if (next.view === "3d") next = withLiftFor3D(next);
  state = next;
  renderAll(false);
  if (isMobile()) showOverlay({ type: "detail" }, null);
  else focusGuideElement(['.detail-title']);
}

function handleSelect(id: string, fromOverlay: boolean, sourceEl: Element | null): void {
  if (!state) return;
  if (beginnerSession) {
    const data = currentData();
    const guide = data.beginner;
    if (!guide) return;
    const stepId = beginnerStepId(beginnerSession);
    if (stepId === "card-slot" || stepId === "requester" || stepId === "runtime") {
      handleGuideAnswer(id);
      return;
    }
    if (stepId === "quiz") {
      const target = guide.quiz.targets.find((entry) => entry.focusId === id);
      if (target) handleGuideQuizAnswer(target.id);
      else applyGuideSelectOnly(id);
      return;
    }
    const next = selectItem(state, data, id);
    if (next === state) return;
    state = next;
    if (stepId === "scene") {
      const roleIndex = guide.roles.findIndex((role) => role.focusId === id);
      if (roleIndex >= 0) beginnerSession = { ...beginnerSession, roleIndex };
    }
    renderAll(false);
    return;
  }
  const previousOverlay = dialog.dataset.kind;
  const focusSel = fromOverlay ? null : focusSnapshot();
  const canvasHadFocus = document.activeElement === stage3d?.canvas;
  let next = selectItem(state, currentData(), id);
  if (next.view === "3d") next = withLiftFor3D(next);
  if (fromOverlay) dismissOverlay();
  state = next;
  renderAll(false);
  if (isMobile()) {
    openDetailAfterRender(
      fromOverlay
        ? document.querySelector<HTMLElement>('[data-action="open-catalog"]')
        : (document.querySelector<HTMLElement>(
            `.board-svg [data-action="select"][data-id="${CSS.escape(id)}"]`,
          ) ??
            document.querySelector<HTMLElement>('[data-action="open-detail"]') ??
            (sourceEl as HTMLElement | null)),
    );
  } else if (fromOverlay) {
    if (previousOverlay === "all") {
      document
        .querySelector<HTMLElement>('.catalog-panel [data-action="open-all"]')
        ?.focus({ preventScroll: true });
    }
  } else {
    if (canvasHadFocus) stage3d?.canvas.focus({ preventScroll: true });
    else restoreFocus(focusSel);
  }
}

function handleAction(target: HTMLElement, event: Event): void {
  if (!state) return;
  const action = target.getAttribute("data-action");
  const data = currentData();
  const fromOverlay = Boolean(target.closest("#overlay"));

  if (action === "open-welcome") {
    if (!data.beginner || beginnerSession) return;
    showOverlay({ type: "welcome", screen: "home" }, target);
    return;
  }

  if (action === "open-search") {
    showOverlay({ type: "search" }, target);
    return;
  }

  if (action === "welcome-start") {
    startBeginnerGuide();
    return;
  }

  if (action === "welcome-free") {
    if (overlay?.type !== "welcome") return;
    dismissOverlay();
    state = selectItem(state, data, state.selection);
    renderAll(false);
    return;
  }

  if (action === "welcome-future" || action === "welcome-home") {
    if (overlay?.type !== "welcome") return;
    overlay = {
      type: "welcome",
      screen: action === "welcome-future" ? "future" : "home",
    };
    updateOverlay(false);
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus({ preventScroll: true });
    return;
  }

  if (action === "guide-start-scene") {
    if (!beginnerSession || !data.beginner) return;
    beginnerSession = { ...beginnerSession, roleIndex: 0, termId: null };
    focusGuideForSession(beginnerSession, data.beginner);
    renderAll(false);
    focusGuideElement(['[data-action="guide-next"]']);
    return;
  }

  if (action === "guide-role") {
    if (!beginnerSession || !data.beginner) return;
    const index = Number(target.getAttribute("data-role-index"));
    if (!Number.isInteger(index) || !data.beginner.roles[index]) return;
    beginnerSession = { ...beginnerSession, roleIndex: index, termId: null };
    focusGuideForSession(beginnerSession, data.beginner);
    renderAll(false);
    focusGuideElement([
      `[data-action="guide-role"][data-role-index="${index}"]`,
      '[data-action="guide-next"]',
    ]);
    return;
  }

  if (action === "guide-answer") {
    const id = target.getAttribute("data-id");
    if (id) handleGuideAnswer(id);
    return;
  }

  if (action === "guide-quiz-answer") {
    const targetId = target.getAttribute("data-target");
    if (targetId) handleGuideQuizAnswer(targetId);
    return;
  }

  if (action === "guide-pick-small") {
    if (!beginnerSession || !data.beginner) return;
    const kind = target.getAttribute("data-kind");
    const refdes = target.getAttribute("data-refdes");
    const part = data.scene.smallParts?.find((entry) => entry.refdes === refdes);
    if (!part || (kind !== "capacitor" && kind !== "resistor") || part.kind !== kind) return;
    handleSmallPartSelect(part.refdes);
    return;
  }

  if (action === "guide-next") {
    handleGuideNext();
    return;
  }
  if (action === "guide-prev") {
    handleGuidePrev();
    return;
  }
  if (action === "guide-skip") {
    handleGuideSkip();
    return;
  }
  if (action === "guide-restart") {
    handleGuideRestart();
    return;
  }
  if (action === "guide-exit") {
    exitBeginnerGuide();
    return;
  }
  if (action === "guide-continue-lesson") {
    handleGuideContinueLesson();
    return;
  }

  if (action === "toggle-refdes") {
    if (!beginnerSession) return;
    beginnerSession = { ...beginnerSession, showRefdes: !beginnerSession.showRefdes };
    renderAll(false);
    focusGuideElement(['[data-action="toggle-refdes"]']);
    return;
  }

  if (action === "open-term") {
    if (!beginnerSession) return;
    const termId = target.getAttribute("data-term");
    if (!termId || !BEGINNER_TERM_BY_ID.has(termId)) return;
    beginnerSession = { ...beginnerSession, termId };
    renderAll(false);
    focusGuideElement(['[data-action="close-term"]']);
    return;
  }

  if (action === "close-term") {
    closeBeginnerTerm();
    return;
  }

  if (action === "select") {
    const id = target.getAttribute("data-id");
    if (id) handleSelect(id, fromOverlay, target);
    return;
  }

  if (action === "toggle-variant") {
    const input = target as HTMLInputElement;
    const option = data.revision.variantConfig.options.find(
      (entry) => entry.enabled === input.checked,
    );
    if (!option) return;
    const focusSel = focusSnapshot();
    state = setVariant(state, data, option.value);
    renderAll(fromOverlay);
    if (fromOverlay) restoreFocus(focusSel);
    else restoreFocus(focusSel);
    return;
  }

  if (action === "set-side") {
    const side = target.getAttribute("data-side");
    if (side !== "top" && side !== "bottom") return;
    const focusSel = focusSnapshot();
    state = setSide(state, side);
    renderAll(false);
    restoreFocus(focusSel);
    return;
  }

  if (action === "set-view") {
    const view = target.getAttribute("data-view");
    if (view !== "2d" && view !== "3d") return;
    if (view === "3d" && (!webgl2Available || threeError)) return;
    const focusSel = focusSnapshot();
    state = setView(state, view);
    renderAll(false);
    restoreFocus(focusSel);
    return;
  }

  if (action === "return-lift") {
    if (!state.liftedId) return;
    const focusSel = focusSnapshot();
    state = { ...state, liftedId: null };
    renderAll(false);
    restoreFocus(focusSel, '[data-action="set-view"][data-view="3d"]');
    return;
  }

  if (action === "reset-view") {
    stage3d?.resetView();
    restoreFocus('[data-action="reset-view"]');
    return;
  }

  if (action === "open-all") {
    if (fromOverlay) {
      overlay = { type: "all" };
      updateOverlay(false);
      dialog.querySelector<HTMLElement>(".dialog-close")?.focus();
    } else {
      showOverlay({ type: "all" }, target);
    }
    return;
  }

  if (action === "open-catalog") {
    showOverlay({ type: "catalog" }, target);
    return;
  }

  if (action === "open-detail") {
    showOverlay({ type: "detail" }, target);
    return;
  }

  if (action === "open-sources") {
    showOverlay({ type: "sources", id: state.selection });
    return;
  }

  if (action === "close-overlay") {
    dialog.close();
    return;
  }

  if (action === "goto-step") {
    const step = Number(target.getAttribute("data-step"));
    if (!Number.isInteger(step)) return;
    const focusSel = focusSnapshot();
    state = goToStep(state, data, step);
    if (state.view === "3d") state = withLiftFor3D(state);
    updateAfterStateChange({ keepOverlay: fromOverlay && overlay?.type === "detail", focusSelector: focusSel });
    return;
  }

  if (action === "next-step") {
    if (!canGoNext(state, data)) return;
    const focusSel = focusSnapshot();
    state = nextStep(state, data);
    if (state.view === "3d") state = withLiftFor3D(state);
    updateAfterStateChange({ keepOverlay: fromOverlay && overlay?.type === "detail", focusSelector: focusSel });
    return;
  }

  if (action === "prev-step") {
    if (!canGoPrevious(state, data)) return;
    const focusSel = focusSnapshot();
    state = previousStep(state, data);
    if (state.view === "3d") state = withLiftFor3D(state);
    updateAfterStateChange({ keepOverlay: fromOverlay && overlay?.type === "detail", focusSelector: focusSel });
    return;
  }

  if (action === "start-lesson") {
    const focusSel = focusSnapshot();
    state = goToStep(state, data, 0);
    if (state.view === "3d") state = withLiftFor3D(state);
    updateAfterStateChange({ keepOverlay: fromOverlay && overlay?.type === "detail", focusSelector: focusSel });
    return;
  }

  if (action === "reset") {
    if (overlay) dismissOverlay();
    beginnerSession = null;
    guideReturnState = null;
    state = normalizeStateForBrowser(resetState(data));
    stage3d?.resetView();
    const focusSel = focusSnapshot();
    renderAll(false);
    if (isMobile()) {
      openDetailAfterRender(null);
    } else {
      restoreFocus(focusSel ?? '[data-action="reset"]');
    }
    return;
  }
}

function handleClick(event: MouseEvent): void {
  const target = (event.target as Element | null)?.closest?.("[data-action]") as HTMLElement | null;
  if (!target) return;
  if (target.getAttribute("data-noop")) return;
  // Native buttons/checkboxes handle their own keyboard activation. SVG
  // role=button groups are activated in keydown below.
  handleAction(target, event);
}

function handleKeydown(event: KeyboardEvent): void {
  if (
    state &&
    event.key === "Escape" &&
    beginnerSession?.termId &&
    (!dialog.open || overlay?.type === "beginner")
  ) {
    event.preventDefault();
    closeBeginnerTerm();
    return;
  }
  if (state && event.key === "Escape" && !dialog.open && beginnerSession) {
    exitBeginnerGuide();
    return;
  }
  if (state && event.key === "Escape" && !dialog.open && state.mode === "free") {
    const keptView = state.view;
    state = normalizeStateForBrowser({ ...resetState(currentData()), view: keptView });
    renderAll(false);
    restoreFocus('[data-action="reset"]', ".detail-title");
    return;
  }
  if (event.key !== "Enter" && event.key !== " ") return;
  const target = event.target as Element | null;
  const control = target?.closest?.('[data-action="select"]');
  if (!control || control.tagName.toLowerCase() !== "g") return;
  event.preventDefault();
  const id = control.getAttribute("data-id");
  if (id) handleSelect(id, false, control);
}

function attachListeners(): void {
  document.addEventListener("click", handleClick);
  document.addEventListener("keydown", handleKeydown);
  document.addEventListener("change", (event) => {
    const input = event.target;
    if (input instanceof HTMLInputElement && input.matches('[data-action="toggle-variant"]')) {
      handleAction(input, event);
    }
  });
  document.addEventListener("input", (event) => {
    const input = event.target;
    if (
      input instanceof HTMLInputElement &&
      input.matches('[data-action="search-input"]') &&
      dialog.open &&
      overlay?.type === "search"
    ) {
      filterSearchOverlay(dialog, input.value);
    }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    // A close event can be queued just before a new sheet (for example the
    // detail drawer after choosing a catalog item) is opened again.
    if (dialog.open) return;
    const opener = dialogOpener;
    const hadOverlay = overlay !== null;
    const wasGuide = overlay?.type === "beginner" && beginnerSession !== null;
    overlay = null;
    dialogOpener = null;
    dialog.innerHTML = "";
    dialog.removeAttribute("aria-label");
    setDialogKind("");
    if (wasGuide) {
      const restore = guideReturnState;
      beginnerSession = null;
      guideReturnState = null;
      if (restore) state = { ...restore };
      renderAll(false);
      const entry = appRoot.querySelector<HTMLElement>('[data-action="open-welcome"]');
      entry?.focus({ preventScroll: true });
      return;
    }
    if (hadOverlay && opener?.isConnected) {
      opener.focus({ preventScroll: true });
    }
  });
  window.addEventListener("hashchange", () => {
    if (!catalog || !state) return;
    const data = currentData();
    const base = getInitialState(data);
    let next = stateFromHash(location.hash, base, data);
    next = normalizeStateForBrowser(next);
    if (validateState(next, data).length > 0) next = normalizeStateForBrowser(base);
    if (JSON.stringify(next) === JSON.stringify(state)) return;
    beginnerSession = null;
    guideReturnState = null;
    if (dialog.open || overlay) dismissOverlay();
    state = next;
    renderAll(false);
  });
  mobileQuery.addEventListener("change", () => {
    if (isMobile()) {
      if (beginnerSession && !dialog.open) showOverlay({ type: "beginner" }, null);
    } else if (dialog.open && overlay?.type === "beginner") {
      dismissOverlay();
      renderAll(false);
    } else if (dialog.open && overlay?.type === "detail") {
      dialog.close();
    }
  });
}

function showBootError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  appRoot.innerHTML = `<div class="boot-error" role="alert"><p class="kicker">BOARD ANATOMY</p><h1>台账未能通过校验</h1><p>页面没有用猜测数据继续渲染。请查看下面的失败项：</p><pre>${escapeText(message)}</pre></div>`;
}

function escapeText(value: string): string {
  const p = document.createElement("p");
  p.textContent = value;
  return p.innerHTML;
}

async function boot(): Promise<void> {
  appRoot.innerHTML = `<div class="boot"><div class="boot-mark" aria-hidden="true"></div><p>正在读取板卡台账…</p></div>`;
  const hadInitialDeepLink = location.hash !== "" && location.hash !== "#";
  webgl2Available = supportsWebGL2();
  catalog = await loadCatalog();
  const { index } = catalog;
  const board = findBoard(index, index.defaultBoardId) ?? index.boards[0];
  if (!board) throw new Error("boards/index.json has no boards");
  const revision = board.revisions[0];
  const data = loadedRevision(catalog, board.id, revision.id);
  if (!data) throw new Error(`Revision data not loaded: ${board.id}/${revision.id}`);
  const initial = getInitialState(data);
  let restored = stateFromHash(location.hash, initial, data);
  restored = normalizeStateForBrowser(restored);
  if (validateState(restored, data).length > 0) {
    restored = normalizeStateForBrowser(initial);
  }
  state = restored;
  attachListeners();
  renderAll(false);
  writeHash();
  if (!hadInitialDeepLink && data.beginner) {
    // Bare first open offers the three beginner entries. A real state hash is a
    // deep link and always lands directly on the requested board face.
    showOverlay({ type: "welcome", screen: "home" }, null);
  } else if (isMobile()) {
    // Mobile: the selected explanation is a bottom sheet on first open.
    showOverlay({ type: "detail" }, null);
  }
}

boot().catch((error) => {
  console.error(error);
  showBootError(error);
});
