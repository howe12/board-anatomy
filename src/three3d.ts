import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type {
  AppState,
  BoardSide,
  MaterialKey,
  RevisionData,
  SceneNode,
  SceneSmallPart,
  SmallPartKind,
} from "./types";
import { isSceneNodeDrawable, isItemListed } from "./validate";
import { getSelectedNode } from "./state";

export interface Stage3DOptions {
  onSelect: (id: string) => void;
  onSmallPartSelect?: (refdes: string) => void;
}

export interface Stage3DContext {
  data: RevisionData;
  state: AppState;
  annotation?: { beginner: boolean; showRefdes: boolean; suppressSelection?: boolean };
}

type Vec3Tuple = [number, number, number];

interface NodeRuntime {
  node: SceneNode;
  side: BoardSide;
  group: THREE.Group;
  mesh: THREE.Mesh;
  halo: THREE.Mesh;
  width: number;
  height: number;
  depth: number;
  cx: number;
  cy: number;
  baseZ: number;
  sign: 1 | -1;
  liftMm: number | null;
  label: HTMLDivElement | null;
  probe: HTMLSpanElement | null;
  outline: THREE.LineSegments;
  baseOutline: THREE.LineLoop | null;
  labelAnchorLocalZ: number;
}

interface LiftTransition {
  from: number;
  to: number;
  start: number;
  duration: number;
}

interface FlipTransition {
  from: number;
  to: number;
  start: number;
  duration: number;
}

const MATERIAL_DEFS: Record<
  MaterialKey,
  { color: number; roughness: number; metalness: number }
> = {
  pcbMask: { color: 0x0f5148, roughness: 0.58, metalness: 0.0 },
  pcbEdge: { color: 0x0a3934, roughness: 0.72, metalness: 0.0 },
  chipEpoxy: { color: 0x143b3a, roughness: 0.62, metalness: 0.05 },
  connectorMetal: { color: 0xc1cec9, roughness: 0.32, metalness: 0.78 },
  goldContact: { color: 0xc9a55f, roughness: 0.28, metalness: 0.88 },
  solderMaskDark: { color: 0x163b37, roughness: 0.62, metalness: 0.05 },
};

const FOCUS_COLOR = 0xff5a3c;
const FLIP_DURATION_MS = 420;
const LIFT_UP_DURATION_MS = 260;
const LIFT_DOWN_DURATION_MS = 200;

const SMALL_PART_LABELS: Record<SmallPartKind, string> = {
  resistor: "电阻",
  capacitor: "电容",
  inductor: "电感",
  diode: "二极管",
  transistor: "晶体管",
  ferriteBead: "磁珠",
  led: "LED",
  crystal: "晶振",
  ic: "小芯片",
  connector: "连接器",
  antenna: "印刷天线",
};

const SMALL_PART_COLORS: Record<SmallPartKind, number> = {
  resistor: 0x202624,
  capacitor: 0xb39a72,
  inductor: 0x8d9691,
  diode: 0x1f2825,
  transistor: 0x202826,
  ferriteBead: 0x8b9891,
  led: 0xd8d9c9,
  crystal: 0xc4cfcb,
  ic: 0x1b2423,
  connector: 0xaebbb6,
  antenna: 0xb5934c,
};

const SMALL_PART_TERMINALS: ReadonlySet<SmallPartKind> = new Set([
  "resistor",
  "capacitor",
  "inductor",
  "diode",
  "ferriteBead",
  "led",
]);

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function easeInOutCubic(value: number): number {
  const x = clamp01(value);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(value: number): number {
  const x = clamp01(value);
  return 1 - Math.pow(1 - x, 3);
}

function roundedRectShape(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): THREE.Shape {
  const shape = new THREE.Shape();
  const r = Math.min(radius, width / 2, height / 2);
  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.absarc(x + width - r, y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x + width, y + height - r);
  shape.absarc(x + width - r, y + height - r, r, 0, Math.PI / 2, false);
  shape.lineTo(x + r, y + height);
  shape.absarc(x + r, y + height - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(x, y + r);
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  shape.closePath();
  return shape;
}

function roundedRectPoints(
  width: number,
  height: number,
  radius: number,
): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  const r = Math.min(radius, width / 2, height / 2);
  const corners: [number, number, number][] = [
    [width / 2 - r, height / 2 - r, 0],
    [-width / 2 + r, height / 2 - r, Math.PI / 2],
    [-width / 2 + r, -height / 2 + r, Math.PI],
    [width / 2 - r, -height / 2 + r, Math.PI * 1.5],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= 6; i += 1) {
      const a = start + (i / 6) * (Math.PI / 2);
      points.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0));
    }
  }
  return points;
}

function rectOutline(
  width: number,
  height: number,
  radius: number,
  material: THREE.LineBasicMaterial,
): THREE.LineLoop {
  const geometry = new THREE.BufferGeometry().setFromPoints(
    roundedRectPoints(width, height, radius),
  );
  return new THREE.LineLoop(geometry, material);
}

function createContactShadow(width: number, height: number): THREE.Mesh {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const gradient = ctx.createRadialGradient(256, 128, 10, 256, 128, 250);
    gradient.addColorStop(0, "rgba(4, 44, 39, 0.46)");
    gradient.addColorStop(0.48, "rgba(4, 44, 39, 0.20)");
    gradient.addColorStop(1, "rgba(4, 44, 39, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 1.45, height * 1.85),
    material,
  );
  mesh.position.set(0, -0.8, -1.2);
  mesh.renderOrder = -2;
  return mesh;
}

function createSilkPlane(
  text: string,
  xMm: number,
  yMm: number,
  sizeMm: number,
  frameWidth: number,
  frameHeight: number,
  z: number,
  options: { side?: BoardSide; weight?: number } = {},
): { mesh: THREE.Mesh; texture: THREE.Texture; dispose: () => void } {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // A bottom-face decal is seen through the flipped root; mirroring the
    // glyphs here keeps it readable from the physical bottom view.
    if (options.side === "bottom") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.font = `${options.weight ?? 700} 132px Inter, 'Segoe UI', Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#c7e7dd";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });
  const width = Math.max(2, text.length * sizeMm * 0.68);
  const height = sizeMm * 1.55;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  // artwork.silk x/y is a baseline/start point in the top-view frame.
  // A bottom decal starts at x in the physical bottom view, so its design-frame
  // centre has to be reflected before the root is rotated.
  const x =
    options.side === "bottom"
      ? frameWidth / 2 - xMm - width / 2
      : xMm + width / 2 - frameWidth / 2;
  mesh.position.set(
    x,
    frameHeight / 2 - (yMm - sizeMm * 0.38),
    z,
  );
  mesh.renderOrder = 1;
  return {
    mesh,
    texture,
    dispose: () => {
      mesh.geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}

function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function setPlanarUvs(geometry: THREE.BufferGeometry, widthMm: number, heightMm: number): void {
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(
      i,
      (position.getX(i) + widthMm / 2) / widthMm,
      (position.getY(i) + heightMm / 2) / heightMm,
    );
  }
  uv.needsUpdate = true;
}

/**
 * A clearly decorative solder-mask/trace texture. Component positions and the
 * R/C pad silhouettes come from the parsed small-part layer; the meandering
 * traces and vias are seeded procedural decoration, never a routing claim.
 */
function createPcbMaskTexture(
  widthMm: number,
  heightMm: number,
  side: BoardSide,
  parts: SceneSmallPart[],
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  const px = 1280 / widthMm;
  canvas.width = Math.round(widthMm * px);
  canvas.height = Math.round(heightMm * px);
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const cw = canvas.width;
    const ch = canvas.height;
    const rng = mulberry32(side === "top" ? 0x1a2b3c4d : 0x5e6f7a8b);
    const gradient = ctx.createLinearGradient(0, 0, cw, ch);
    if (side === "top") {
      gradient.addColorStop(0, "#0d5e4b");
      gradient.addColorStop(0.52, "#0f6450");
      gradient.addColorStop(1, "#0b4e40");
    } else {
      gradient.addColorStop(0, "#0c5546");
      gradient.addColorStop(0.5, "#0d5b49");
      gradient.addColorStop(1, "#0b4b3e");
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, cw, ch);

    const sheen = ctx.createRadialGradient(cw * 0.45, ch * 0.36, 16, cw * 0.45, ch * 0.36, cw * 0.62);
    sheen.addColorStop(0, "rgba(149, 232, 192, 0.11)");
    sheen.addColorStop(0.55, "rgba(15, 100, 78, 0.04)");
    sheen.addColorStop(1, "rgba(2, 32, 26, 0.18)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, cw, ch);

    // Fine solder-mask grain.
    for (let i = 0; i < 7600; i += 1) {
      const light = rng() > 0.5;
      ctx.fillStyle = light
        ? `rgba(176, 231, 194, ${0.012 + rng() * 0.032})`
        : `rgba(1, 28, 23, ${0.014 + rng() * 0.036})`;
      const size = rng() > 0.82 ? 2 : 1;
      ctx.fillRect(rng() * cw, rng() * ch, size, size);
    }

    // Solder-mask-covered copper traces: deliberately generic decoration.
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let route = 0; route < 62; route += 1) {
      let x = 1.5 + rng() * (widthMm - 3);
      let y = 1.1 + rng() * (heightMm - 2.2);
      let angle = Math.round(rng() * 7) * (Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(x * px, y * px);
      const segments = 2 + Math.floor(rng() * 4);
      for (let segment = 0; segment < segments; segment += 1) {
        const length = 0.5 + rng() * 2.8;
        x += Math.cos(angle) * length;
        y += Math.sin(angle) * length;
        if (x < 1 || x > widthMm - 1 || y < 1 || y > heightMm - 1) break;
        ctx.lineTo(x * px, y * px);
        if (rng() < 0.33) angle += (rng() < 0.5 ? -1 : 1) * (Math.PI / 4);
      }
      ctx.strokeStyle = "rgba(2, 32, 27, 0.26)";
      ctx.lineWidth = Math.max(1, 0.22 * px);
      ctx.stroke();
      ctx.strokeStyle = "rgba(99, 190, 151, 0.4)";
      ctx.lineWidth = Math.max(1, 0.12 * px);
      ctx.stroke();
    }

    // Small plated vias.
    for (let i = 0; i < 96; i += 1) {
      const x = 1.2 + rng() * (widthMm - 2.4);
      const y = 1.2 + rng() * (heightMm - 2.4);
      const r = (0.11 + rng() * 0.15) * px;
      ctx.beginPath();
      ctx.arc(x * px, y * px, r, 0, Math.PI * 2);
      ctx.fillStyle = "#092f29";
      ctx.fill();
      ctx.strokeStyle = "rgba(218, 185, 109, 0.66)";
      ctx.lineWidth = Math.max(0.8, 0.055 * px);
      ctx.stroke();
    }

    // Small-part landing pads and thin silkscreen footprints.
    for (const part of parts) {
      if (part.side !== side) continue;
      const width = part.widthMm * px;
      const length = part.lengthMm * px;
      ctx.save();
      ctx.translate(part.x * px, part.y * px);
      // Canvas y points down while the design frame y points down too; a
      // +Z rotation in the 3D frame therefore needs a negative canvas angle.
      ctx.rotate((-part.rotationDeg * Math.PI) / 180);
      ctx.fillStyle = "rgba(196, 164, 90, 0.66)";
      if (SMALL_PART_TERMINALS.has(part.kind)) {
        const padWidth = Math.max(1, width * 0.31);
        const padLength = length * 1.08;
        ctx.fillRect(-width / 2 - padWidth * 0.25, -padLength / 2, padWidth, padLength);
        ctx.fillRect(width / 2 - padWidth * 0.75, -padLength / 2, padWidth, padLength);
      } else {
        ctx.fillStyle = "rgba(192, 160, 88, 0.24)";
        ctx.fillRect(-width * 0.56, -length * 0.56, width * 1.12, length * 1.12);
      }
      ctx.strokeStyle = "rgba(224, 242, 228, 0.42)";
      ctx.lineWidth = Math.max(0.8, Math.min(1.4, 0.05 * px));
      ctx.strokeRect(
        -width * 0.57,
        -length * 0.57,
        width * 1.14,
        length * 1.14,
      );
      ctx.restore();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * A single generic Three.js presentation of a revision. Geometry and labels are
 * built from scene/inventory/frame data only; no board name is checked here.
 */
export class BoardStage3D {
  readonly host: HTMLDivElement;
  readonly canvas: HTMLCanvasElement;

  private readonly options: Stage3DOptions;
  private readonly labelLayer: HTMLDivElement;
  private readonly leaderSvg: SVGSVGElement;
  private readonly leaderLine: SVGLineElement;
  private readonly leaderDot: SVGCircleElement;
  private readonly tooltipEl: HTMLDivElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly root = new THREE.Group();
  private readonly world = new THREE.Group();
  private readonly nodes = new Map<string, NodeRuntime>();
  private readonly materials = new Map<MaterialKey, THREE.Material>();
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private readonly pointerState = { active: false, id: -1, x: 0, y: 0, time: 0 };
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly resizeObserver: ResizeObserver;
  private readonly reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private readonly listenerController = new AbortController();
  private readonly controlsHandlers: {
    change: () => void;
    start: () => void;
    end: () => void;
  };
  private data: RevisionData | null = null;
  private state: AppState | null = null;
  private annotation: {
    beginner: boolean;
    showRefdes: boolean;
    suppressSelection?: boolean;
  } = {
    beginner: false,
    showRefdes: false,
  };
  private active = false;
  private becameActive = false;
  private rafId = 0;
  private width = 1;
  private height = 1;
  private boardThickness = 1.6;
  private boardSidePresent = false;
  private currentPath = "";
  private flipAngle = 0;
  private targetFlipAngle = 0;
  private flipTransition: FlipTransition | null = null;
  private flipTargetSide: BoardSide = "top";
  private liftProgress = new Map<string, number>();
  private liftTransitions = new Map<string, LiftTransition>();
  private circleGeometry: THREE.CircleGeometry | null = null;
  private headerRings: THREE.InstancedMesh | null = null;
  private headerBores: THREE.InstancedMesh | null = null;
  private mountingRings: THREE.InstancedMesh | null = null;
  private shadowMesh: THREE.Mesh | null = null;
  private environmentTarget: THREE.WebGLRenderTarget | null = null;
  private hoverId: string | null = null;
  private selectedVisualId: string | null = null;
  private smallPartsData: SceneSmallPart[] = [];
  private smallBodyMesh: THREE.InstancedMesh | null = null;
  private destroyed = false;
  private lastLiftedId: string | null = null;
  private cameraSnapshot: { position: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private cameraTransition: {
    fromPosition: THREE.Vector3;
    toPosition: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toTarget: THREE.Vector3;
    start: number;
    duration: number;
  } | null = null;

  constructor(
    host: HTMLDivElement,
    ctx: Stage3DContext,
    options: Stage3DOptions,
  ) {
    this.host = host;
    this.options = options;
    host.classList.add("stage3d-host");
    host.dataset.nodeCount = "0";

    this.canvas = document.createElement("canvas");
    this.canvas.className = "stage3d-canvas";
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute("role", "img");
    this.canvas.setAttribute(
      "aria-label",
      "三维板卡视图。拖动旋转，滚轮或双指缩放；键盘可用方向键旋转、加减号缩放。选择器件请用模块目录或点击板上器件。",
    );
    host.appendChild(this.canvas);

    this.labelLayer = document.createElement("div");
    this.labelLayer.className = "stage3d-label-layer";
    this.labelLayer.setAttribute("aria-hidden", "true");
    host.appendChild(this.labelLayer);

    this.leaderSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    this.leaderSvg.setAttribute("class", "stage3d-leaders");
    this.leaderSvg.setAttribute("aria-hidden", "true");
    this.leaderLine = document.createElementNS("http://www.w3.org/2000/svg", "line");
    this.leaderLine.setAttribute("class", "stage3d-leader-line");
    this.leaderDot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    this.leaderDot.setAttribute("class", "stage3d-leader-dot");
    this.leaderDot.setAttribute("r", "3");
    this.leaderSvg.append(this.leaderLine, this.leaderDot);
    host.appendChild(this.leaderSvg);

    this.tooltipEl = document.createElement("div");
    this.tooltipEl.className = "stage3d-tooltip";
    this.tooltipEl.setAttribute("aria-hidden", "true");
    host.appendChild(this.tooltipEl);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;

    this.camera = new THREE.PerspectiveCamera(32, 1.6, 0.1, 1000);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.085;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.82;
    this.controls.minPolarAngle = 0.14;
    this.controls.maxPolarAngle = Math.PI - 0.14;

    this.scene.add(this.world);
    this.world.add(this.root);

    this.controlsHandlers = {
      change: () => this.requestFrame(),
      start: () => {
        this.cameraTransition = null;
        this.requestFrame();
      },
      end: () => this.requestFrame(),
    };
    this.controls.addEventListener("change", this.controlsHandlers.change);
    this.controls.addEventListener("start", this.controlsHandlers.start);
    this.controls.addEventListener("end", this.controlsHandlers.end);

    const signal = this.listenerController.signal;
    this.canvas.addEventListener("pointerdown", (event) => this.onPointerDown(event), { signal });
    this.canvas.addEventListener("pointerup", (event) => this.onPointerUp(event), { signal });
    this.canvas.addEventListener("pointercancel", (event) => this.onPointerCancel(event), { signal });
    this.canvas.addEventListener("pointermove", (event) => this.onPointerMove(event), { signal });
    this.canvas.addEventListener(
      "pointerleave",
      () => {
        this.setHover(null);
        this.hideSmallTooltip();
      },
      { signal },
    );
    this.canvas.addEventListener("keydown", (event) => this.onKeyDown(event), { signal });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.host);

    this.update(ctx);
  }

  setActive(active: boolean): void {
    if (this.destroyed) return;
    if (this.active === active) return;
    this.active = active;
    this.becameActive = active;
    if (!active) {
      if (this.rafId) cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.cameraTransition = null;
      this.cameraSnapshot = null;
      this.lastLiftedId = null;
      this.setHover(null);
      this.hideSmallTooltip();
      return;
    }
    this.resize();
    this.requestFrame();
  }

  resetView(): void {
    this.resetCamera();
  }

  update(ctx: Stage3DContext): void {
    if (this.destroyed) return;
    const path = ctx.data.revision.path;
    if (path !== this.currentPath) {
      this.disposeContent();
      this.data = ctx.data;
      this.buildContent(ctx.data);
      this.currentPath = path;
    }
    this.data = ctx.data;
    this.state = ctx.state;
    this.annotation = ctx.annotation ?? { beginner: false, showRefdes: false };
    this.applyState(ctx.state);
    this.requestFrame();
  }

  dispose(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.active = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.listenerController.abort();
    this.resizeObserver.disconnect();
    this.controls.removeEventListener("change", this.controlsHandlers.change);
    this.controls.removeEventListener("start", this.controlsHandlers.start);
    this.controls.removeEventListener("end", this.controlsHandlers.end);
    this.controls.dispose();
    this.disposeContent();
    this.environmentTarget?.dispose();
    this.environmentTarget = null;
    this.renderer.dispose();
    this.labelLayer.remove();
    this.leaderSvg.remove();
    this.tooltipEl.remove();
    this.canvas.remove();
  }

  // ---------------------------------------------------------------------
  // Scene construction
  // ---------------------------------------------------------------------

  private buildContent(data: RevisionData): void {
    const frame = data.revision.boardFrame;
    const artwork = data.scene.artwork;
    this.boardThickness = data.scene.view3d?.boardThicknessMm ?? 1.6;
    this.boardSidePresent = Boolean(data.scene.view3d);
    this.nodes.clear();
    this.liftProgress.clear();
    this.liftTransitions.clear();
    this.cameraSnapshot = null;
    this.cameraTransition = null;
    this.lastLiftedId = null;
    this.flipTransition = null;
    this.flipAngle = 0;
    this.flipTargetSide = "top";

    // Neutral studio reflections without fetching an HDR file.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.environmentTarget = pmrem.fromScene(room, 0.04);
    this.scene.environment = this.environmentTarget.texture;
    this.scene.environmentIntensity = 0.36;
    room.dispose();
    pmrem.dispose();
    this.scene.add(new THREE.HemisphereLight(0xf2fffc, 0x103c3a, 0.65));
    const key = new THREE.DirectionalLight(0xfffaf3, 1.25);
    key.position.set(-42, 58, 96);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xa9e5dc, 0.35);
    fill.position.set(48, 16, 34);
    this.scene.add(fill);

    const w = frame.width;
    const h = frame.height;
    const radius = data.scene.view3d?.boardCornerRadiusMm ?? 2.4;
    const thickness = this.boardThickness;
    const half = thickness / 2;
    this.boardThickness = thickness;

    const boardShape = roundedRectShape(-w / 2, -h / 2, w, h, radius);
    for (const hole of artwork.mountingHoles) {
      const path = new THREE.Path();
      path.absarc(hole.x - w / 2, h / 2 - hole.y, hole.radius, 0, Math.PI * 2, true);
      boardShape.holes.push(path);
    }
    const boardGeometry = new THREE.ExtrudeGeometry(boardShape, {
      depth: thickness,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.13,
      bevelSegments: 2,
      steps: 1,
      curveSegments: 10,
    });
    boardGeometry.translate(0, 0, -half);
    this.disposables.push(boardGeometry);
    const boardMesh = new THREE.Mesh(boardGeometry, [
      this.material("pcbMask"),
      this.material("pcbEdge"),
    ]);
    boardMesh.name = "boardSubstrate";
    this.root.add(boardMesh);

    // A separately mapped board face gives the mask its green grain, soft
    // pad shadows, decorative traces and tiny component landing pads.
    // Both use the same generic part data; no board name is involved.
    const maskGeometry = new THREE.ShapeGeometry(boardShape, 10);
    setPlanarUvs(maskGeometry, w, h);
    this.disposables.push(maskGeometry);
    for (const face of ["top", "bottom"] as const) {
      const texture = createPcbMaskTexture(
        w,
        h,
        face,
        data.scene.smallParts ?? [],
      );
      texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
      this.disposables.push(texture);
      const material = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: face === "top" ? 0.5 : 0.55,
        metalness: 0.08,
        side: face === "bottom" ? THREE.DoubleSide : THREE.FrontSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      this.disposables.push(material);
      const faceMesh = new THREE.Mesh(maskGeometry, material);
      faceMesh.name = `pcbMask:${face}`;
      faceMesh.position.z = face === "top" ? half + 0.012 : -half - 0.012;
      this.root.add(faceMesh);
    }

    const silkZ = half + 0.24;
    for (const entry of artwork.silk) {
      const silk = createSilkPlane(
        entry.text,
        entry.x,
        entry.y,
        entry.size,
        w,
        h,
        silkZ,
        { side: "top", weight: entry.weight },
      );
      this.root.add(silk.mesh);
      this.disposables.push(silk);
    }
    for (const entry of data.scene.view3d?.silk ?? []) {
      const silk = createSilkPlane(
        entry.text,
        entry.x,
        entry.y,
        entry.size,
        w,
        h,
        entry.side === "top" ? silkZ : -half - 0.24,
        { side: entry.side, weight: entry.weight },
      );
      this.root.add(silk.mesh);
      this.disposables.push(silk);
    }

    // Header through-hole rings / dark bores, mirrored to both surfaces.
    const ringGeometry = new THREE.TorusGeometry(
      artwork.header.radius * 0.72,
      artwork.header.radius * 0.26,
      6,
      18,
    );
    const boreGeometry = new THREE.CircleGeometry(artwork.header.radius * 0.47, 18);
    this.disposables.push(ringGeometry, boreGeometry);
    const pinPositions: Array<{ x: number; y: number; z: number; flip: boolean }> = [];
    for (let k = 0; k < artwork.header.count; k += 1) {
      const x = artwork.header.x0 + artwork.header.pitch * k - w / 2;
      for (const py of artwork.header.rowY) {
        const y = h / 2 - py;
        pinPositions.push({ x, y, z: half + 0.012, flip: false });
        pinPositions.push({ x, y, z: -half - 0.012, flip: true });
      }
    }
    const rings = new THREE.InstancedMesh(
      ringGeometry,
      this.material("goldContact"),
      pinPositions.length,
    );
    const bores = new THREE.InstancedMesh(
      boreGeometry,
      new THREE.MeshStandardMaterial({
        color: 0x163b37,
        roughness: 0.8,
        metalness: 0,
        side: THREE.DoubleSide,
      }),
      pinPositions.length,
    );
    this.disposables.push(bores.material);
    const dummy = new THREE.Object3D();
    pinPositions.forEach((position, index) => {
      dummy.position.set(position.x, position.y, position.z);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      rings.setMatrixAt(index, dummy.matrix);
      dummy.rotation.set(0, position.flip ? Math.PI : 0, 0);
      dummy.updateMatrix();
      bores.setMatrixAt(index, dummy.matrix);
    });
    rings.instanceMatrix.needsUpdate = true;
    bores.instanceMatrix.needsUpdate = true;
    this.headerRings = rings;
    this.headerBores = bores;
    this.root.add(rings, bores);

    // Mounting-hole trim rings on both faces.
    if (artwork.mountingHoles.length > 0) {
      const first = artwork.mountingHoles[0];
      const trim = new THREE.TorusGeometry(
        first.radius * 0.77,
        first.radius * 0.23,
        6,
        24,
      );
      this.disposables.push(trim);
      const mounting = new THREE.InstancedMesh(
        trim,
        this.material("goldContact"),
        artwork.mountingHoles.length * 2,
      );
      artwork.mountingHoles.forEach((hole, index) => {
        const x = hole.x - w / 2;
        const y = h / 2 - hole.y;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(x, y, half + 0.02);
        dummy.updateMatrix();
        mounting.setMatrixAt(index * 2, dummy.matrix);
        dummy.position.set(x, y, -half - 0.02);
        dummy.updateMatrix();
        mounting.setMatrixAt(index * 2 + 1, dummy.matrix);
      });
      mounting.instanceMatrix.needsUpdate = true;
      this.mountingRings = mounting;
      this.root.add(mounting);
    }

    this.shadowMesh = createContactShadow(w, h);
    this.scene.add(this.shadowMesh);

    for (const node of data.scene.nodes) {
      const geometry = node.geometry;
      const item = data.inventory.find((candidate) => candidate.id === node.id);
      if (
        !geometry ||
        !node.model3d ||
        !item ||
        (item.side !== "top" && item.side !== "bottom") ||
        (geometry.kind !== "chip" &&
          geometry.kind !== "connector" &&
          geometry.kind !== "slot")
      ) {
        continue;
      }
      const sign: 1 | -1 = item.side === "top" ? 1 : -1;
      const depth = node.model3d.heightMm ?? 0.5;
      const side = item.side;
      const group = new THREE.Group();
      group.name = `node:${node.id}`;
      group.userData.inventoryId = node.id;
      group.userData.side = side;

      const cx = geometry.x + geometry.width / 2 - w / 2;
      const cy = h / 2 - (geometry.y + geometry.height / 2);
      const baseZ = sign * (half + depth / 2);
      group.position.set(cx, cy, baseZ);

      const bodyGeometry = new RoundedBoxGeometry(
        geometry.width,
        geometry.height,
        depth,
        3,
        Math.min(0.42, depth * 0.35, geometry.width * 0.22, geometry.height * 0.22),
      );
      this.disposables.push(bodyGeometry);
      const mesh = new THREE.Mesh(bodyGeometry, this.material(node.model3d.materialKey));
      mesh.name = node.id;
      mesh.userData.inventoryId = node.id;
      mesh.userData.side = side;
      group.add(mesh);
      const haloMaterial = new THREE.MeshBasicMaterial({
        color: FOCUS_COLOR,
        side: THREE.BackSide,
        transparent: true,
        opacity: 0.98,
      });
      this.disposables.push(haloMaterial);
      const halo = new THREE.Mesh(bodyGeometry, haloMaterial);
      halo.scale.set(1.035, 1.035, 1.13);
      halo.visible = false;
      halo.renderOrder = 2;
      group.add(halo);

      const outlineGeometry = new THREE.EdgesGeometry(bodyGeometry, 24);
      this.disposables.push(outlineGeometry);
      const outline = new THREE.LineSegments(
        outlineGeometry,
        new THREE.LineBasicMaterial({ color: FOCUS_COLOR }),
      );
      outline.visible = false;
      outline.renderOrder = 3;
      group.add(outline);

      let baseOutline: THREE.LineLoop | null = null;
      if (node.model3d.liftMm) {
        const mat = new THREE.LineBasicMaterial({
          color: FOCUS_COLOR,
          transparent: true,
          opacity: 0.48,
        });
        baseOutline = rectOutline(geometry.width, geometry.height, 0.45, mat);
        baseOutline.position.set(cx, cy, sign * (half + 0.035));
        baseOutline.visible = false;
        baseOutline.renderOrder = 2;
        this.root.add(baseOutline);
      }

      this.root.add(group);
      this.nodes.set(node.id, {
        node,
        side,
        group,
        mesh,
        halo,
        width: geometry.width,
        height: geometry.height,
        depth,
        cx,
        cy,
        baseZ,
        sign,
        liftMm: node.model3d.liftMm && node.model3d.liftMm > 0 ? node.model3d.liftMm : null,
        label: null,
        probe: null,
        outline,
        baseOutline,
        labelAnchorLocalZ: sign * (depth / 2 + 0.25),
      });
    }

    this.buildSmallParts(data.scene.smallParts ?? [], half, w, h);

    // DOM labels and probe points stay outside WebGL so they are crisp.
    for (const [id, runtime] of this.nodes) {
      const label = document.createElement("div");
      label.className = "stage3d-label";
      label.dataset.labelId = id;
      label.style.display = "none";
      this.labelLayer.appendChild(label);
      runtime.label = label;
      const probe = document.createElement("span");
      probe.className = "stage3d-probe";
      probe.dataset.probeId = id;
      probe.style.display = "none";
      this.labelLayer.appendChild(probe);
      runtime.probe = probe;
    }
    this.host.dataset.nodeCount = String(this.nodes.size);
    this.host.dataset.smallPartCount = String(data.scene.smallParts?.length ?? 0);
    this.scene.updateMatrixWorld(true);
    this.resize();
    this.resetCamera();
  }

  private buildSmallParts(
    parts: SceneSmallPart[],
    half: number,
    frameWidth: number,
    frameHeight: number,
  ): void {
    this.smallPartsData = parts;
    this.smallBodyMesh = null;
    if (parts.length === 0) return;

    const geometry = new THREE.BoxGeometry(1, 1, 1);
    this.disposables.push(geometry);
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.5,
      metalness: 0.1,
    });
    const terminalMaterial = new THREE.MeshStandardMaterial({
      color: 0xd7dfda,
      roughness: 0.3,
      metalness: 0.84,
    });
    this.disposables.push(bodyMaterial, terminalMaterial);
    const terminalCount = parts.reduce(
      (total, part) => total + (SMALL_PART_TERMINALS.has(part.kind) ? 2 : 0),
      0,
    );
    const bodies = new THREE.InstancedMesh(geometry, bodyMaterial, parts.length);
    bodies.name = "smallPartBodies";
    bodies.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    const terminals =
      terminalCount > 0
        ? new THREE.InstancedMesh(geometry, terminalMaterial, terminalCount)
        : null;
    if (terminals) {
      terminals.name = "smallPartTerminals";
      terminals.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    }
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let terminalIndex = 0;
    parts.forEach((part, index) => {
      const theta = (part.rotationDeg * Math.PI) / 180;
      const sign = part.side === "top" ? 1 : -1;
      const cx = part.x - frameWidth / 2;
      const cy = frameHeight / 2 - part.y;
      const z = sign * (half + part.thicknessMm / 2 + 0.012);
      dummy.position.set(cx, cy, z);
      dummy.rotation.set(0, 0, theta);
      dummy.scale.set(part.widthMm, part.lengthMm, part.thicknessMm);
      dummy.updateMatrix();
      bodies.setMatrixAt(index, dummy.matrix);
      color.setHex(SMALL_PART_COLORS[part.kind]);
      bodies.setColorAt(index, color);

      if (!terminals || !SMALL_PART_TERMINALS.has(part.kind)) return;
      const terminalWidth = Math.min(0.3, part.widthMm * 0.25);
      const offset = part.widthMm / 2 - terminalWidth / 2;
      for (const direction of [-1, 1]) {
        dummy.position.set(
          cx + Math.cos(theta) * direction * offset,
          cy + Math.sin(theta) * direction * offset,
          z,
        );
        dummy.rotation.set(0, 0, theta);
        dummy.scale.set(
          terminalWidth,
          part.lengthMm * 1.02,
          part.thicknessMm * 1.12 + 0.012,
        );
        dummy.updateMatrix();
        terminals.setMatrixAt(terminalIndex, dummy.matrix);
        terminalIndex += 1;
      }
    });
    bodies.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    bodies.computeBoundingBox();
    bodies.computeBoundingSphere();
    this.root.add(bodies);
    if (terminals) {
      terminals.instanceMatrix.needsUpdate = true;
      terminals.computeBoundingBox();
      terminals.computeBoundingSphere();
      this.root.add(terminals);
    }
    this.smallBodyMesh = bodies;
  }

  private disposeContent(): void {
    for (const runtime of this.nodes.values()) {
      runtime.label?.remove();
      runtime.probe?.remove();
      (runtime.outline.material as THREE.Material).dispose();
    }
    this.nodes.clear();
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    if (this.shadowMesh) {
      this.scene.remove(this.shadowMesh);
      this.shadowMesh.geometry.dispose();
      (this.shadowMesh.material as THREE.Material).dispose();
      const map = (this.shadowMesh.material as THREE.MeshBasicMaterial).map;
      map?.dispose();
      this.shadowMesh = null;
    }
    this.headerRings = null;
    this.headerBores = null;
    this.mountingRings = null;
    this.smallPartsData = [];
    this.smallBodyMesh = null;
    this.circleGeometry = null;
    for (const item of this.disposables) {
      try {
        item.dispose();
      } catch {
        // Disposal is best-effort; a disposed geometry is harmless.
      }
    }
    this.disposables.length = 0;
    for (const material of this.materials.values()) material.dispose();
    this.materials.clear();
    this.scene.environment = null;
    this.environmentTarget?.dispose();
    this.environmentTarget = null;
  }

  private material(key: MaterialKey): THREE.Material {
    const existing = this.materials.get(key);
    if (existing) return existing;
    const def = MATERIAL_DEFS[key];
    const mat = new THREE.MeshStandardMaterial({
      color: def.color,
      roughness: def.roughness,
      metalness: def.metalness,
    });
    this.materials.set(key, mat);
    return mat;
  }

  private resize(): void {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (w < 2 || h < 2) return;
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.leaderSvg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    this.requestFrame();
  }

  private requestFrame(): void {
    if (!this.active || this.destroyed || this.rafId) return;
    this.rafId = requestAnimationFrame((time) => this.tick(time));
  }

  private tick(time: number): void {
    this.rafId = 0;
    if (!this.active || this.destroyed) return;
    this.advanceAnimations(time);
    this.controls.update();
    this.root.rotation.y = this.flipAngle;
    this.scene.updateMatrixWorld(true);
    this.updateLabels();
    this.renderer.render(this.scene, this.camera);
    this.host.dataset.camera = this.camera.position
      .toArray()
      .map((value) => value.toFixed(2))
      .join(",");
    this.host.dataset.drawCalls = String(this.renderer.info.render.calls);
    this.host.dataset.triangles = String(this.renderer.info.render.triangles);
    this.host.dataset.memoryGeometries = String(this.renderer.info.memory.geometries);
    if (this.hasRunningAnimation()) this.requestFrame();
  }

  private hasRunningAnimation(): boolean {
    return (
      Boolean(this.flipTransition) ||
      Boolean(this.cameraTransition) ||
      this.liftTransitions.size > 0
    );
  }

  // ---------------------------------------------------------------------
  // State interpretation
  // ---------------------------------------------------------------------

  private applyState(state: AppState): void {
    if (!this.data) return;
    const now = performance.now();
    const config = this.data.revision.variantConfig;
    const first = this.becameActive;
    if (first) {
      this.cameraTransition = null;
    }
    if (first) {
      this.lastLiftedId = null;
    }
    for (const runtime of this.nodes.values()) {
      const visible = isSceneNodeDrawable(
        runtime.node,
        this.data.inventory,
        config,
        state.variant,
      );
      runtime.group.visible = visible;
    }
    this.selectedVisualId = this.resolveSelectedVisualId(state);
    const liftTargetId = this.resolveLiftVisualId(state.liftedId);
    for (const [id, runtime] of this.nodes) {
      const selected = !this.annotation.suppressSelection && id === this.selectedVisualId;
      runtime.outline.visible = selected;
      runtime.halo.visible = selected;
      const target = selected ? 1 : 0;
      const desiredSide = state.side === runtime.side;
      if (runtime.label) {
        let showLabel = Boolean(
          isSceneNodeDrawable(runtime.node, this.data.inventory, config, state.variant) &&
          desiredSide &&
          runtime.node.geometry?.label,
        );
        let labelText =
          selected && runtime.node.callout
            ? runtime.node.callout.text
            : runtime.node.geometry?.label ?? "";
        if (this.annotation.beginner) {
          const item = this.data.inventory.find((candidate) => candidate.id === id);
          if (this.annotation.showRefdes) {
            labelText = item?.refdes ?? runtime.node.geometry?.label ?? "";
          } else {
            // Guided mode first shows one Chinese role for the current focus,
            // not a wall of model/designator strings. The toggle reveals all.
            showLabel = Boolean(showLabel && selected);
            labelText =
              runtime.node.catalogLabel ??
              runtime.node.callout?.text ??
              runtime.node.geometry?.label ??
              "";
          }
        }
        runtime.label.dataset.enabled = showLabel ? "1" : "0";
        runtime.label.style.display = showLabel ? "block" : "none";
        runtime.label.textContent = labelText;
        runtime.label.classList.toggle("is-selected", selected);
        runtime.label.classList.toggle("is-hovered", this.hoverId === id);
      }
      if (runtime.probe) {
        runtime.probe.dataset.enabled = selected || this.hoverId === id ? "1" : "0";
      }
      if (runtime.liftMm) {
        const desired = liftTargetId === id ? 1 : 0;
        if (first) {
          this.liftProgress.set(id, desired);
          this.liftTransitions.delete(id);
        } else {
          this.startLiftTransition(id, desired, now);
        }
        void target;
      }
    }
    const targetSide = state.side;
    const targetAngle = targetSide === "bottom" ? Math.PI : 0;
    if (first || this.reduceMotion) {
      this.flipAngle = targetAngle;
      this.targetFlipAngle = targetAngle;
      this.flipTargetSide = targetSide;
      this.flipTransition = null;
    } else if (this.flipTargetSide !== targetSide) {
      this.flipTargetSide = targetSide;
      this.flipTransition = {
        from: this.flipAngle,
        to: targetAngle,
        start: now,
        duration: FLIP_DURATION_MS,
      };
      this.targetFlipAngle = targetAngle;
    }
    this.becameActive = false;
    if (this.lastLiftedId === null && state.liftedId !== null) {
      this.cameraSnapshot = {
        position: this.camera.position.clone(),
        target: this.controls.target.clone(),
      };
    } else if (this.lastLiftedId !== null && state.liftedId === null && this.cameraSnapshot) {
      this.stopOrbitInertia();
      if (this.reduceMotion) {
        this.camera.position.copy(this.cameraSnapshot.position);
        this.controls.target.copy(this.cameraSnapshot.target);
        this.cameraTransition = null;
      } else {
        this.cameraTransition = {
          fromPosition: this.camera.position.clone(),
          toPosition: this.cameraSnapshot.position.clone(),
          fromTarget: this.controls.target.clone(),
          toTarget: this.cameraSnapshot.target.clone(),
          start: now,
          duration: 300,
        };
      }
      this.cameraSnapshot = null;
    }
    this.lastLiftedId = state.liftedId;
    this.host.dataset.side = state.side;
    this.host.dataset.liftedId = state.liftedId ?? "";
    this.host.dataset.selection = state.selection;
    this.host.dataset.view = state.view;
    this.host.dataset.ready = "true";
  }

  private resolveSelectedVisualId(state: AppState): string | null {
    if (!this.data) return null;
    const selected = getSelectedNode(this.data, state);
    if (!selected) return null;
    if (this.nodes.has(selected.id)) return selected.id;
    if (selected.parentId && this.nodes.has(selected.parentId)) return selected.parentId;
    return null;
  }

  private resolveLiftVisualId(id: string | null): string | null {
    if (!id || !this.data) return null;
    const direct = this.nodes.get(id);
    if (direct?.liftMm) return id;
    const node = this.data.scene.nodes.find((entry) => entry.id === id);
    if (node?.parentId) {
      const parent = this.nodes.get(node.parentId);
      if (parent?.liftMm) return node.parentId;
    }
    return null;
  }

  private startLiftTransition(id: string, desired: number, now: number): void {
    if (this.reduceMotion) {
      this.liftProgress.set(id, desired);
      this.liftTransitions.delete(id);
      return;
    }
    const current = this.liftProgress.get(id) ?? 0;
    const active = this.liftTransitions.get(id);
    if (!active && current === desired) return;
    if (active) {
      if (active.to === desired) return;
      this.liftTransitions.set(id, {
        from: this.sampleTransition(active, now),
        to: desired,
        start: now,
        duration: desired === 1 ? LIFT_UP_DURATION_MS : LIFT_DOWN_DURATION_MS,
      });
      return;
    }
    this.liftTransitions.set(id, {
      from: current,
      to: desired,
      start: now,
      duration: desired === 1 ? LIFT_UP_DURATION_MS : LIFT_DOWN_DURATION_MS,
    });
  }

  private sampleTransition(transition: LiftTransition, now: number): number {
    const u = clamp01((now - transition.start) / transition.duration);
    const eased = transition.to > transition.from ? easeOutCubic(u) : easeInOutCubic(u);
    return transition.from + (transition.to - transition.from) * eased;
  }

  private advanceAnimations(now: number): void {
    if (this.flipTransition) {
      const t = this.flipTransition;
      const u = clamp01((now - t.start) / t.duration);
      this.flipAngle = t.from + (t.to - t.from) * easeInOutCubic(u);
      if (u >= 1) {
        this.flipAngle = t.to;
        this.flipTransition = null;
      }
    }
    for (const [id, transition] of this.liftTransitions) {
      const u = clamp01((now - transition.start) / transition.duration);
      const eased =
        transition.to > transition.from ? easeOutCubic(u) : easeInOutCubic(u);
      const value = transition.from + (transition.to - transition.from) * eased;
      this.liftProgress.set(id, value);
      if (u >= 1) {
        this.liftProgress.set(id, transition.to);
        this.liftTransitions.delete(id);
      }
    }
    if (this.cameraTransition) {
      const camera = this.cameraTransition;
      const u = clamp01((now - camera.start) / camera.duration);
      const eased = easeInOutCubic(u);
      this.camera.position.lerpVectors(camera.fromPosition, camera.toPosition, eased);
      this.controls.target.lerpVectors(camera.fromTarget, camera.toTarget, eased);
      if (u >= 1) {
        this.camera.position.copy(camera.toPosition);
        this.controls.target.copy(camera.toTarget);
        this.cameraTransition = null;
      }
    }
    for (const [id, runtime] of this.nodes) {
      const lift = this.liftProgress.get(id) ?? 0;
      runtime.group.position.z = runtime.baseZ + runtime.sign * (runtime.liftMm ?? 0) * lift;
      if (runtime.baseOutline) {
        runtime.baseOutline.visible = id === this.selectedVisualId && lift > 0.01;
        (runtime.baseOutline.material as THREE.LineBasicMaterial).opacity =
          0.22 + 0.26 * (1 - lift);
      }
    }
  }

  // ---------------------------------------------------------------------
  // Projection / labels
  // ---------------------------------------------------------------------

  private projectWorld(worldPoint: THREE.Vector3): { x: number; y: number; visible: boolean } {
    const vector = worldPoint.clone().project(this.camera);
    const visible = vector.z > -1 && vector.z < 1;
    return {
      x: (vector.x * 0.5 + 0.5) * this.width,
      y: (-vector.y * 0.5 + 0.5) * this.height,
      visible,
    };
  }

  private updateLabels(): void {
    if (!this.data) return;
    let selectedLabel: { runtime: NodeRuntime; screen: { x: number; y: number } } | null = null;
    for (const runtime of this.nodes.values()) {
      if (
        !runtime.label ||
        !runtime.probe ||
        runtime.label.dataset.enabled !== "1" ||
        !runtime.group.visible
      ) {
        if (runtime.label) runtime.label.style.display = "none";
        if (runtime.probe) runtime.probe.style.display = "none";
        continue;
      }
      const anchorWorld = runtime.mesh.localToWorld(
        new THREE.Vector3(0, 0, runtime.labelAnchorLocalZ),
      );
      const screen = this.projectWorld(anchorWorld);
      if (!screen.visible) {
        runtime.label.style.display = "none";
        runtime.probe.style.display = "none";
        continue;
      }
      const isSelected = runtime.node.id === this.selectedVisualId;
      const top = isSelected ? screen.y - 28 : screen.y;
      runtime.label.style.display = "block";
      runtime.label.style.left = `${screen.x}px`;
      runtime.label.style.top = `${top}px`;
      runtime.label.style.transform = "translate(-50%, -100%)";
      const centerWorld = runtime.mesh.localToWorld(new THREE.Vector3(0, 0, 0));
      const center = this.projectWorld(centerWorld);
      runtime.probe.style.left = `${center.x}px`;
      runtime.probe.style.top = `${center.y}px`;
      runtime.probe.style.display =
        isSelected || runtime.node.id === this.hoverId ? "block" : "none";
      if (isSelected) selectedLabel = { runtime, screen };
    }
    if (selectedLabel) {
      const label = selectedLabel.runtime.label;
      const top = selectedLabel.screen.y - 28;
      this.leaderLine.style.display = "block";
      this.leaderDot.style.display = "block";
      this.leaderLine.setAttribute("x1", String(selectedLabel.screen.x));
      this.leaderLine.setAttribute("y1", String(selectedLabel.screen.y));
      this.leaderLine.setAttribute("x2", String(selectedLabel.screen.x));
      this.leaderLine.setAttribute("y2", String(top));
      this.leaderDot.setAttribute("cx", String(selectedLabel.screen.x));
      this.leaderDot.setAttribute("cy", String(selectedLabel.screen.y));
      void label;
    } else {
      this.leaderLine.style.display = "none";
      this.leaderDot.style.display = "none";
    }
  }

  // ---------------------------------------------------------------------
  // Picking + input
  // ---------------------------------------------------------------------

  private pickNode(event: PointerEvent): string | null {
    if (!this.data || !this.state) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.pointerNdc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const pickables = [...this.nodes.values()]
      .filter(
        (runtime) =>
          runtime.group.visible &&
          runtime.side === this.state?.side &&
          isItemListed(
            this.data!.inventory.find((item) => item.id === runtime.node.id)!,
            this.data!.revision.variantConfig,
            this.state!.variant,
          ),
      )
      .map((runtime) => runtime.mesh);
    const hits = this.raycaster.intersectObjects(pickables, false);
    if (hits.length === 0) return null;
    return (hits[0].object.userData.inventoryId as string | undefined) ?? null;
  }

  private pickSmallPart(event: PointerEvent): SceneSmallPart | null {
    if (!this.smallBodyMesh || !this.state) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.pointerNdc.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.smallBodyMesh, false);
    for (const hit of hits) {
      if (hit.instanceId === undefined) continue;
      const part = this.smallPartsData[hit.instanceId];
      if (part && part.side === this.state.side) return part;
    }
    return null;
  }

  private showSmallTooltip(part: SceneSmallPart, event: PointerEvent): void {
    this.tooltipEl.textContent = `${part.refdes} · ${SMALL_PART_LABELS[part.kind]}`;
    this.tooltipEl.style.display = "block";
    const rect = this.host.getBoundingClientRect();
    const maxX = Math.max(8, this.width - this.tooltipEl.offsetWidth - 8);
    const maxY = Math.max(8, this.height - this.tooltipEl.offsetHeight - 8);
    const x = Math.min(maxX, Math.max(8, event.clientX - rect.left + 14));
    const y = Math.min(maxY, Math.max(8, event.clientY - rect.top - 38));
    this.tooltipEl.style.left = `${x}px`;
    this.tooltipEl.style.top = `${y}px`;
    this.canvas.style.cursor = "help";
    this.host.dataset.smallPartHover = part.refdes;
  }

  private hideSmallTooltip(): void {
    this.tooltipEl.style.display = "none";
    if (this.host.dataset.smallPartHover) delete this.host.dataset.smallPartHover;
    this.canvas.style.cursor = this.hoverId ? "pointer" : "grab";
  }

  private onPointerDown(event: PointerEvent): void {
    if (event.pointerType === "mouse" && event.button !== 0) {
      this.pointerState.active = false;
      return;
    }
    this.pointerState.active = true;
    this.pointerState.id = event.pointerId;
    this.pointerState.x = event.clientX;
    this.pointerState.y = event.clientY;
    this.pointerState.time = performance.now();
    this.setHover(null);
    this.hideSmallTooltip();
  }

  private onPointerMove(event: PointerEvent): void {
    if (this.pointerState.active && event.pointerId === this.pointerState.id) {
      const moved = Math.hypot(
        event.clientX - this.pointerState.x,
        event.clientY - this.pointerState.y,
      );
      if (moved > 6) {
        this.setHover(null);
        this.hideSmallTooltip();
      }
      return;
    }
    if (event.pointerType === "touch") {
      this.hideSmallTooltip();
      return;
    }
    const id = this.pickNode(event);
    this.setHover(id);
    if (id) {
      this.hideSmallTooltip();
      return;
    }
    const part = this.pickSmallPart(event);
    if (part) this.showSmallTooltip(part, event);
    else this.hideSmallTooltip();
  }

  private onPointerUp(event: PointerEvent): void {
    if (!this.pointerState.active || event.pointerId !== this.pointerState.id) return;
    const distance = Math.hypot(
      event.clientX - this.pointerState.x,
      event.clientY - this.pointerState.y,
    );
    const elapsed = performance.now() - this.pointerState.time;
    this.pointerState.active = false;
    if (distance <= 6 && elapsed <= 600) {
      const id = this.pickNode(event);
      if (id) {
        this.options.onSelect(id);
        this.hideSmallTooltip();
      } else {
        const part = this.pickSmallPart(event);
        if (part) {
          this.showSmallTooltip(part, event);
          this.options.onSmallPartSelect?.(part.refdes);
        } else this.hideSmallTooltip();
      }
    } else {
      this.hideSmallTooltip();
    }
    this.requestFrame();
  }

  private onPointerCancel(event: PointerEvent): void {
    if (event.pointerId === this.pointerState.id) this.pointerState.active = false;
    this.hideSmallTooltip();
  }

  private setHover(id: string | null): void {
    if (id === this.hoverId) return;
    this.hoverId = id;
    this.canvas.style.cursor = id ? "pointer" : "grab";
    for (const runtime of this.nodes.values()) {
      runtime.label?.classList.toggle("is-hovered", runtime.node.id === id);
      if (runtime.probe && runtime.probe.dataset.enabled === "1") {
        runtime.probe.style.display = id === runtime.node.id || runtime.node.id === this.selectedVisualId ? "block" : "none";
      }
    }
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (!this.controls) return;
    const step = 0.16;
    if (event.key === "ArrowLeft") {
      this.controls.rotateLeft(step);
    } else if (event.key === "ArrowRight") {
      this.controls.rotateLeft(-step);
    } else if (event.key === "ArrowUp") {
      this.controls.rotateUp(step);
    } else if (event.key === "ArrowDown") {
      this.controls.rotateUp(-step);
    } else if (event.key === "+" || event.key === "=") {
      const offset = this.camera.position.clone().sub(this.controls.target).multiplyScalar(0.9);
      this.camera.position.copy(this.controls.target).add(offset);
    } else if (event.key === "-" || event.key === "_") {
      const offset = this.camera.position.clone().sub(this.controls.target).multiplyScalar(1.1);
      this.camera.position.copy(this.controls.target).add(offset);
    } else if (event.key === "Home") {
      this.resetCamera();
    } else {
      return;
    }
    event.preventDefault();
    this.controls.update();
    this.requestFrame();
  }

  private resetCamera(): void {
    this.cameraSnapshot = null;
    this.cameraTransition = null;
    this.lastLiftedId = null;
    const damping = this.controls.enableDamping;
    this.controls.enableDamping = false;
    this.controls.target.set(0, 0, 0);
    this.camera.position.copy(this.defaultCameraPosition());
    this.controls.update();
    this.controls.enableDamping = damping;
    this.requestFrame();
  }

  private stopOrbitInertia(): void {
    const damping = this.controls.enableDamping;
    if (!damping) return;
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = true;
  }

  private defaultCameraPosition(): THREE.Vector3 {
    const fov = (this.camera.fov * Math.PI) / 180;
    const frame = this.data?.revision.boardFrame;
    const w = frame?.width ?? 65;
    const h = frame?.height ?? 30;
    const aspect = this.camera.aspect || 1.6;
    const distV = h / 2 / Math.tan(fov / 2);
    const distH = w / 2 / (Math.tan(fov / 2) * aspect);
    const distance = Math.max(distV, distH) * 1.16;
    return new THREE.Vector3(0.11, 0.52, 0.85)
      .normalize()
      .multiplyScalar(distance);
  }
}
