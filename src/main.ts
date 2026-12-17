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
  dialog.classList.toggle("is-sheet", kind === "detail" || kind === "catalog");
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
    const close = dialog.querySelector<HTMLElement>(".dialog-close");
    close?.focus({ preventScroll: true });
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
    stage3d.update({ data: currentData(), state });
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
        { data: currentData(), state: state as AppState },
        { onSelect: (id) => handleSelect(id, false, null) },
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

function handleSelect(id: string, fromOverlay: boolean, sourceEl: Element | null): void {
  if (!state) return;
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
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener("close", () => {
    // A close event can be queued just before a new sheet (for example the
    // detail drawer after choosing a catalog item) is opened again.
    if (dialog.open) return;
    const opener = dialogOpener;
    const hadOverlay = overlay !== null;
    overlay = null;
    dialogOpener = null;
    dialog.innerHTML = "";
    dialog.removeAttribute("aria-label");
    setDialogKind("");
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
    if (dialog.open || overlay) dismissOverlay();
    state = next;
    renderAll(false);
  });
  mobileQuery.addEventListener("change", () => {
    if (!isMobile() && dialog.open && overlay?.type === "detail") dialog.close();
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
  if (isMobile()) {
    // Mobile: the selected explanation is a bottom sheet on first open.
    showOverlay({ type: "detail" }, null);
  }
}

boot().catch((error) => {
  console.error(error);
  showBootError(error);
});
