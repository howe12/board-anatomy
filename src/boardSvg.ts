import type {
  AppState,
  BoardEdge,
  BoardFrame,
  InventoryItem,
  LessonStep,
  RevisionData,
  SceneCallout,
  SceneGeometry,
  SceneNode,
} from "./types";
import {
  getActiveStep,
  getSelectedItem,
  getSelectedNode,
} from "./state";
import { isSceneNodeDrawable } from "./validate";

export function escapeXml(value: unknown): string {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

const n = (value: number): string => {
  const rounded = Math.round(value * 1000) / 1000;
  return String(Object.is(rounded, -0) ? 0 : rounded);
};

function isCalloutActive(
  id: string,
  selectedDisplayId: string | null,
  pathIds: Set<string>,
): "is-selected" | "is-path" | "" {
  if (id === selectedDisplayId) return "is-selected";
  if (pathIds.has(id)) return "is-path";
  return "";
}

export function activePathIds(data: RevisionData, state: AppState): Set<string> {
  const step: LessonStep | null = getActiveStep(data, state);
  return new Set(step?.highlightIds ?? []);
}

/**
 * Which drawn node carries the selection ring. A function node such as
 * sdmmc0-host has no package of its own and borrows its parent SoC outline.
 */
export function selectedDisplayNodeId(
  data: RevisionData,
  state: AppState,
): string | null {
  const node = getSelectedNode(data, state);
  if (!node) return null;
  if (node.geometry) return node.id;
  return node.parentId ?? null;
}

function renderNode(
  node: SceneNode,
  item: InventoryItem,
  frame: BoardFrame,
  side: "top" | "bottom",
  selectedDisplayId: string | null,
  pathIds: Set<string>,
): string {
  const geometry = node.geometry;
  if (!geometry) return "";
  const mirrored = side === "bottom";
  const x = mirrored
    ? frame.width - geometry.x - geometry.width
    : geometry.x;
  const y = geometry.y;
  const w = geometry.width;
  const h = geometry.height;
  const radius = Math.min(geometry.radius ?? 0.4, w / 2, h / 2);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const classes = ["node", `node-${geometry.kind}`];
  if (node.primary) classes.push("is-interactive");
  const stateClass = isCalloutActive(node.id, selectedDisplayId, pathIds);
  if (stateClass) classes.push(stateClass);
  const interactive = node.primary
    ? ` data-action="select" data-id="${escapeXml(node.id)}" tabindex="0" role="button" aria-label="选择 ${escapeXml(node.catalogLabel ?? item.refdes ?? item.name)}" aria-pressed="${stateClass === "is-selected" ? "true" : "false"}"`
    : "";
  const ringPad = geometry.kind === "region" ? 0.12 : 0.42;
  const hitW = Math.max(w, 8.6);
  const hitH = Math.max(h, 8.6);
  const hit = node.primary
    ? `<rect class="node-hit" x="${n(cx - hitW / 2)}" y="${n(cy - hitH / 2)}" width="${n(hitW)}" height="${n(hitH)}" rx="${n(radius)}"/>`
    : "";
  const ring = `<rect class="node-ring path-ring" x="${n(x - ringPad)}" y="${n(y - ringPad)}" width="${n(w + ringPad * 2)}" height="${n(h + ringPad * 2)}" rx="${n(radius + ringPad)}"/><rect class="node-ring selection-ring" x="${n(x - ringPad)}" y="${n(y - ringPad)}" width="${n(w + ringPad * 2)}" height="${n(h + ringPad * 2)}" rx="${n(radius + ringPad)}"/>`;
  let body = "";
  if (geometry.kind === "chip") {
    const labelSize = (geometry.label ?? "").length > 7 ? 0.82 : geometry.label === "RAM" ? 1.2 : 1.02;
    const hasSub = Boolean(geometry.sublabel);
    body = `<rect class="chip-body" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(radius)}"/>
      <rect class="chip-inset" x="${n(x + 0.25)}" y="${n(y + 0.25)}" width="${n(w - 0.5)}" height="${n(h - 0.5)}" rx="${n(Math.max(radius - 0.18, 0.1))}"/>
      <text class="chip-label" x="${n(cx)}" y="${n(cy + (hasSub ? -0.2 : 0.35))}" font-size="${labelSize}">${escapeXml(geometry.label ?? "")}</text>
      ${hasSub ? `<text class="chip-sub" x="${n(cx)}" y="${n(cy + 1.02)}">${escapeXml(geometry.sublabel)}</text>` : ""}`;
  } else if (geometry.kind === "connector") {
    const fs = w < 5 ? 0.74 : w > 8.5 ? 0.92 : 0.84;
    body = `<rect class="connector-body" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(radius)}"/>
      <rect class="connector-inset" x="${n(x + 0.28)}" y="${n(y + 0.26)}" width="${n(w - 0.56)}" height="${n(h - 0.56)}" rx="${n(Math.max(radius - 0.15, 0.08))}"/>
      <rect class="connector-lip" x="${n(x + 0.42)}" y="${n(y + h - 0.92)}" width="${n(w - 0.84)}" height="${n(0.38)}" rx="0.16"/>
      <text class="connector-label" x="${n(cx)}" y="${n(cy - 0.22)}" font-size="${fs}">${escapeXml(geometry.label ?? "")}</text>
      ${geometry.sublabel ? `<text class="connector-sub" x="${n(cx)}" y="${n(cy + 0.68)}">${escapeXml(geometry.sublabel)}</text>` : ""}`;
  } else if (geometry.kind === "slot") {
    body = `<rect class="slot-body" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(radius)}"/>
      <rect class="slot-inset" x="${n(x + 0.32)}" y="${n(y + 0.42)}" width="${n(w - 0.64)}" height="${n(h - 1.1)}" rx="0.26"/>
      <line class="slot-finger" x1="${n(x + 0.72)}" y1="${n(y + 1.2)}" x2="${n(x + w - 0.72)}" y2="${n(y + 1.2)}"/>
      <line class="slot-finger" x1="${n(x + 0.72)}" y1="${n(y + 1.55)}" x2="${n(x + w - 0.72)}" y2="${n(y + 1.55)}"/>
      <text class="slot-label" x="${n(cx)}" y="${n(cy + 0.55)}" font-size="0.72">${escapeXml(geometry.label ?? "")}</text>
      ${geometry.sublabel ? `<text class="slot-sub" x="${n(cx)}" y="${n(cy + 1.62)}">${escapeXml(geometry.sublabel)}</text>` : ""}`;
  } else if (geometry.kind === "tag") {
    body = `<rect class="tag-body" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(radius)}"/>
      <text class="tag-label" x="${n(cx)}" y="${n(cy + 0.26)}">${escapeXml(geometry.label ?? "")}</text>`;
  } else if (geometry.kind === "region") {
    body = `<rect class="region-hit" x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(radius)}"/>`;
  }
  return `<g class="${classes.join(" ")}" data-node-id="${escapeXml(node.id)}" data-side="${item.side}"${interactive}>${hit}${ring}${body}</g>`;
}

function renderCallout(
  node: SceneNode,
  callout: SceneCallout,
  frame: BoardFrame,
  side: "top" | "bottom",
  selectedDisplayId: string | null,
  pathIds: Set<string>,
): string {
  const mirrored = side === "bottom";
  const x = mirrored ? frame.width - callout.x : callout.x;
  const ax = mirrored ? frame.width - callout.anchor[0] : callout.anchor[0];
  const y = callout.y;
  const ay = callout.anchor[1];
  const startY = ay > y ? y + 0.5 : y - 1.18;
  const anchor = callout.align ?? "middle";
  const cls = isCalloutActive(node.id, selectedDisplayId, pathIds);
  return `<g class="callout ${cls}" data-callout-id="${escapeXml(node.id)}">
    <line class="callout-line" x1="${n(x)}" y1="${n(startY)}" x2="${n(ax)}" y2="${n(ay)}"/>
    <circle class="callout-dot" cx="${n(ax)}" cy="${n(ay)}" r="0.27"/>
    <text class="callout-text" x="${n(x)}" y="${n(y)}" text-anchor="${anchor}">${escapeXml(callout.text)}</text>
  </g>`;
}

export interface BoardRenderResult {
  svg: string;
  selectedDisplayId: string | null;
  pathIds: Set<string>;
  visibleNodeIds: string[];
}

/**
 * Build the whole 2D board from scene.json + T01 inventory. No board-name
 * branches: every coordinate and label comes from the supplied revision.
 */
export function renderBoardSvg(
  data: RevisionData,
  state: AppState,
): BoardRenderResult {
  const { scene, revision, inventory } = data;
  const frame = revision.boardFrame;
  const { viewBox, artboard, header, mountingHoles, silk } = scene.artwork;
  const side = state.side;
  const mirrored = side === "bottom";
  const byId = new Map(inventory.map((item) => [item.id, item]));
  const selected = getSelectedItem(data, state);
  const selectedDisplayId = selectedDisplayNodeId(data, state);
  const pathIds = activePathIds(data, state);
  const visibleNodes = scene.nodes.filter((node) => {
    const item = byId.get(node.id);
    return (
      item?.side === side &&
      isSceneNodeDrawable(node, inventory, revision.variantConfig, state.variant)
    );
  });
  const visibleNodeIds = visibleNodes.map((node) => node.id);

  const ringCenterX =
    artboard.offsetX + (frame.width * artboard.scale) / 2;
  const ringCenterY =
    artboard.offsetY + (frame.height * artboard.scale) / 2;
  const halos = [0.47, 0.405]
    .map(
      (factor) =>
        `<circle class="halo ${factor < 0.45 ? "halo-inner" : ""}" cx="${n(ringCenterX)}" cy="${n(ringCenterY)}" r="${n(frame.width * artboard.scale * factor)}"/>`,
    )
    .join("");

  const mounts = mountingHoles
    .map((hole) => {
      const cx = mirrored ? frame.width - hole.x : hole.x;
      return `<g class="mount-hole"><circle class="mount-ring" cx="${n(cx)}" cy="${n(hole.y)}" r="${n(hole.radius)}"/><circle class="mount-cut" cx="${n(cx)}" cy="${n(hole.y)}" r="${n(hole.radius - 0.49)}"/></g>`;
    })
    .join("");
  let pins = "";
  for (let k = 0; k < header.count; k += 1) {
    const rawX = header.x0 + header.pitch * k;
    const px = mirrored ? frame.width - rawX : rawX;
    for (const py of header.rowY) {
      pins += `<g class="header-pin"><circle class="pin-ring" cx="${n(px)}" cy="${n(py)}" r="${n(header.radius)}"/><circle class="pin-core" cx="${n(px)}" cy="${n(py)}" r="${n(header.radius - 0.22)}"/></g>`;
    }
  }
  const silkText =
    side === "top"
      ? silk
          .map(
            (entry) =>
              `<text class="silk-text" x="${n(entry.x)}" y="${n(entry.y)}" font-size="${n(entry.size)}" font-weight="${entry.weight ?? 700}" opacity="${entry.opacity ?? 0.9}" transform="${entry.rotate ? `rotate(${entry.rotate} ${n(entry.x)} ${n(entry.y)})` : ""}">${escapeXml(entry.text)}</text>`,
          )
          .join("")
      : "";

  const nodes = visibleNodes
    .map((node) =>
      renderNode(
        node,
        byId.get(node.id) as InventoryItem,
        frame,
        side,
        selectedDisplayId,
        pathIds,
      ),
    )
    .join("");
  const callouts = visibleNodes
    .filter((node) => node.callout)
    .map((node) =>
      renderCallout(
        node,
        node.callout as SceneCallout,
        frame,
        side,
        selectedDisplayId,
        pathIds,
      ),
    )
    .join("");

  const svg = `<svg class="board-svg" viewBox="0 0 ${n(viewBox.width)} ${n(viewBox.height)}" role="group" aria-label="${escapeXml(revision.displayLabel)} 板卡交互图 · ${side === "top" ? "正面" : "背面"}">
  <defs>
    <linearGradient id="board-fill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1b7567"/><stop offset="0.55" stop-color="#146556"/><stop offset="1" stop-color="#0c4c43"/>
    </linearGradient>
    <linearGradient id="chip-fill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1b3d3c"/><stop offset="1" stop-color="#0c292a"/>
    </linearGradient>
    <linearGradient id="metal-fill" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e1e8e5"/><stop offset="0.5" stop-color="#c1cec9"/><stop offset="1" stop-color="#94a5a0"/>
    </linearGradient>
    <linearGradient id="slot-fill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#eadbb5"/><stop offset="1" stop-color="#b59e6d"/>
    </linearGradient>
    <filter id="coral-glow" x="-40%" y="-40%" width="180%" height="180%">
      <feDropShadow dx="0" dy="0" stdDeviation="0.45" flood-color="#ff5a3c" flood-opacity="0.56"/>
    </filter>
    <filter id="board-shadow" x="-20%" y="-20%" width="140%" height="160%">
      <feDropShadow dx="0" dy="1.7" stdDeviation="1.6" flood-color="#0c4e46" flood-opacity="0.23"/>
    </filter>
  </defs>
  <g class="halo-layer" aria-hidden="true">${halos}</g>
  <g class="board-art" transform="translate(${n(artboard.offsetX)} ${n(artboard.offsetY)}) scale(${n(artboard.scale)})">
    <g filter="url(#board-shadow)">
      <rect class="board-body" x="0" y="0" width="${n(frame.width)}" height="${n(frame.height)}" rx="2.4"/>
      <rect class="board-inner-edge" x="0.34" y="0.34" width="${n(frame.width - 0.68)}" height="${n(frame.height - 0.68)}" rx="2.12"/>
    </g>
    <g class="art-fixed" aria-hidden="true">${mounts}${pins}${silkText}</g>
    <g class="nodes" data-side="${side}">${nodes}</g>
    <g class="callouts" data-side="${side}" aria-hidden="true">${callouts}</g>
  </g>
</svg>`;

  return { svg, selectedDisplayId, pathIds, visibleNodeIds };
}

/** Edges touching a node (used in the explanation panel). */
export function edgesForNode(
  data: RevisionData,
  nodeId: string,
): BoardEdge[] {
  return data.edges.filter(
    (edge) => edge.from === nodeId || edge.to === nodeId,
  );
}
