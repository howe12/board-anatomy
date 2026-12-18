export type Side = "top" | "bottom" | "external" | "unknown";
export type Status = "verified" | "inferred" | "unknown";
export type ModelStatus = "verified" | "inferred" | "teaching" | "unknown";
export type ViewMode = "2d" | "3d";
export type MaterialKey =
  | "pcbMask"
  | "pcbEdge"
  | "chipEpoxy"
  | "connectorMetal"
  | "goldContact"
  | "solderMaskDark";

export const MATERIAL_KEYS: readonly MaterialKey[] = [
  "pcbMask",
  "pcbEdge",
  "chipEpoxy",
  "connectorMetal",
  "goldContact",
  "solderMaskDark",
];
export type Population =
  | "fitted"
  | "optional"
  | "not-fitted"
  | "external"
  | "on-chip"
  | "unknown";

export interface PointMm {
  x: number;
  y: number;
}

export interface InventoryItem {
  id: string;
  name: string;
  kind: string;
  refdes: string | null;
  side: Side;
  part: string;
  population: Population;
  positionMm: PointMm | null;
  sourceIds: string[];
  status: Status;
  note: string;
}

export interface SourceRecord {
  id: string;
  title: string;
  url: string;
  revision: string;
  accessed: string;
  locator: string;
  rights: string;
  sha256?: string;
}

export interface BoardFrame {
  unit: "mm";
  width: number;
  height: number;
  nominal: { width: number; height: number };
  dxfOutline: { width: number; height: number };
  origin: { corner: "top-left"; description: string };
  axes: { x: "right"; y: "down" };
  precisionMm: number;
  backMirror: { axis: "x"; formula: string };
  sources: string[];
  notes: string;
}

export interface VariantOption {
  value: string;
  label: string;
  description?: string;
  includes: string[];
  enabled: boolean;
}

export interface VariantConfig {
  id: string;
  label: string;
  description?: string;
  defaultValue: string;
  options: VariantOption[];
}

export interface CoreIdentity {
  id: string;
  refdes: string;
  side: "top" | "bottom";
}

export interface RevisionFiles {
  inventory: string;
  sources: string;
  scene: string;
  edges: string;
  lessons: string;
  knowledge: string;
  /** Optional T03A zero-background guide facts for this revision. */
  beginner?: string;
}

export interface RevisionEntry {
  id: string;
  label: string;
  displayLabel: string;
  notice: string;
  path: string;
  files: RevisionFiles;
  defaultLessonId: string;
  defaultSelectionId: string;
  defaultStep: number;
  defaultSide: "top" | "bottom";
  defaultView?: ViewMode;
  coreIdentity: CoreIdentity[];
  variantConfig: VariantConfig;
  boardFrame: BoardFrame;
}

export interface BoardEntry {
  id: string;
  name: string;
  manufacturer: string;
  revisions: RevisionEntry[];
}

export interface BoardsIndex {
  schemaVersion: 1;
  defaultBoardId: string;
  boards: BoardEntry[];
}

export type GeometryKind =
  | "chip"
  | "connector"
  | "slot"
  | "region"
  | "tag";

export interface SceneGeometry {
  kind: GeometryKind;
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number;
  label?: string;
  sublabel?: string;
  rotate?: number;
}

export interface SceneCallout {
  text: string;
  /** Point on the device the leader line touches (T01 front-frame mm). */
  anchor: [number, number];
  /** Label centre in the board art frame (mm; negative y is above the board). */
  x: number;
  y: number;
  align?: "start" | "middle" | "end";
}

export interface SceneNode {
  id: string;
  parentId?: string;
  primary: boolean;
  order: number;
  catalogLabel?: string;
  geometry: SceneGeometry | null;
  callout?: SceneCallout;
  geometrySourceIds?: string[];
  model3d?: SceneNode3D;
}

export interface SceneNode3D {
  heightMm: number | null;
  heightStatus: ModelStatus;
  liftMm?: number | null;
  liftStatus?: ModelStatus;
  materialKey: MaterialKey;
  group?: string;
  sourceIds?: string[];
  note?: string;
}

export interface HeaderArt {
  x0: number;
  rowY: [number, number];
  count: number;
  pitch: number;
  radius: number;
}

export interface HoleArt {
  x: number;
  y: number;
  radius: number;
}

export interface SilkTextArt {
  text: string;
  x: number;
  y: number;
  size: number;
  rotate?: number;
  weight?: number;
  opacity?: number;
}

export interface SceneArtwork {
  viewBox: { width: number; height: number };
  artboard: { offsetX: number; offsetY: number; scale: number };
  header: HeaderArt;
  mountingHoles: HoleArt[];
  silk: SilkTextArt[];
}

export interface SceneFile {
  schemaVersion: 1;
  boardId: string;
  revisionId: string;
  nodes: SceneNode[];
  artwork: SceneArtwork;
  view3d?: SceneView3D;
  /** Optional fine-pitch display-only parts (R/C/L/D/Q/Y/U/J/ANT). */
  smallParts?: SceneSmallPart[];
}

export interface SceneView3D {
  boardThicknessMm: number;
  boardThicknessStatus: ModelStatus;
  boardCornerRadiusMm: number;
  /** Extra 3D-only silkscreen, e.g. the bottom-side connector labels. */
  silk?: View3DSilkText[];
  note?: string;
}

export type SmallPartKind =
  | "resistor"
  | "capacitor"
  | "inductor"
  | "diode"
  | "transistor"
  | "ferriteBead"
  | "led"
  | "crystal"
  | "ic"
  | "connector"
  | "antenna";

export interface SceneSmallPart {
  refdes: string;
  side: "top" | "bottom";
  /** Top-view (design) frame centre in mm, derived from the V1.11 SMB label. */
  x: number;
  y: number;
  kind: SmallPartKind;
  widthMm: number;
  lengthMm: number;
  thicknessMm: number;
  /** Orientation hint from the SMB text box; 0 or 90 degrees, not a CAD pose. */
  rotationDeg: number;
  /** Footprint size/orientation are teaching approximations, not measurements. */
  sizeStatus: ModelStatus;
  sourceIds: string[];
  note?: string;
}

export interface View3DSilkText {
  text: string;
  x: number;
  y: number;
  size: number;
  side: "top" | "bottom";
  rotate?: number;
  weight?: number;
}

export type EdgeKind = "power" | "control" | "data";
export type EdgeScope = "physical" | "logical";

export interface BoardEdge {
  id: string;
  from: string;
  to: string;
  kind: EdgeKind;
  protocol: string;
  sourceIds: string[];
  scope: EdgeScope;
  note: string;
}

export interface EdgesFile {
  schemaVersion: 1;
  edges: BoardEdge[];
}

export interface LessonStep {
  id: string;
  index: number;
  label: string;
  title: string;
  startMs: number;
  endMs: number;
  focusId: string;
  side: "top" | "bottom";
  edgeIds: string[];
  highlightIds: string[];
  body: string;
  technical: string;
}

export interface LessonQuizOption {
  id: string;
  label: string;
  correct: boolean;
}

export interface LessonQuiz {
  question: string;
  options: LessonQuizOption[];
  correctExplanation: string;
  wrongStepId: string;
}

export interface Lesson {
  id: string;
  title: string;
  question: string;
  intro: string;
  assumptions: string[];
  disclaimer: string;
  totalMs: number;
  steps: LessonStep[];
  reviewStepIds: string[];
  quiz?: LessonQuiz;
}

export interface LessonsFile {
  schemaVersion: 1;
  lessons: Lesson[];
}

export interface KnowledgeBlock {
  key: "purpose" | "missing" | "io" | "collaborators";
  label: string;
  plain: string;
  technical: string;
}

export interface KnowledgeCard {
  id: string;
  title: string;
  family: string;
  question: string;
  lead: string;
  powerOffTitle: string;
  powerOff: string;
  blocks: KnowledgeBlock[];
  evidence: string;
  roles?: { label: string; note: string }[];
}

export interface KnowledgeFile {
  schemaVersion: 1;
  cards: KnowledgeCard[];
}

export interface RevisionData {
  revision: RevisionEntry;
  inventory: InventoryItem[];
  sources: SourceRecord[];
  scene: SceneFile;
  edges: BoardEdge[];
  lessons: Lesson[];
  cards: KnowledgeCard[];
  beginner?: BeginnerGuideFile;
}

export type BeginnerStepId =
  | "scene"
  | "card-slot"
  | "requester"
  | "runtime"
  | "small-parts"
  | "quiz";

export interface BeginnerRoleFact {
  id: string;
  label: string;
  body: string;
  focusId: string;
  sourceIds: string[];
}

export interface BeginnerStepFact {
  question: string;
  lead: string;
  sourceIds: string[];
  actionLabel?: string;
  /** The inventory item the guide asks the learner to select, if any. */
  answerFocusId?: string;
  /** Explanations keyed by the wrongly selected inventory id. */
  wrong?: Record<string, string>;
  successTitle?: string;
  success?: string;
  deep?: string;
  powerOff?: string;
}

export interface BeginnerSocPart {
  id: string;
  label: string;
  text: string;
}

export interface BeginnerSmallPartSample {
  refdes: string;
  kind: SmallPartKind;
  categoryLabel: string;
  evidenceLevel: "verified" | "category-only";
  commonPurpose: string;
  evidence: string;
  sourceIds: string[];
}

export interface BeginnerSmallPartCopy {
  whyMany: string;
  missingOne: string;
}

export interface BeginnerQuizTarget {
  id: string;
  label: string;
  short: string;
  focusId: string | null;
  sourceIds: string[];
}

export interface BeginnerQuizPrompt {
  id: string;
  prompt: string;
  answerId: string;
  success: string;
  wrong: Record<string, string>;
  sourceIds: string[];
}

export interface BeginnerAlias {
  id: string;
  aliases: string[];
}

/** Optional per-revision T03A content. Generic terms/examples live outside board data. */
export interface BeginnerGuideFile {
  schemaVersion: 1;
  id: string;
  title: string;
  kicker: string;
  intro: string;
  disclaimer: string;
  roles: BeginnerRoleFact[];
  steps: Record<BeginnerStepId, BeginnerStepFact>;
  socInternal: BeginnerSocPart[];
  smallPartSamples: BeginnerSmallPartSample[];
  smallPartCopy: BeginnerSmallPartCopy;
  quiz: {
    targets: BeginnerQuizTarget[];
    prompts: BeginnerQuizPrompt[];
  };
  aliases: BeginnerAlias[];
}

export interface CatalogData {
  index: BoardsIndex;
  revisions: Map<string, RevisionData>;
}

export type AppMode = "lesson" | "free";
export type BoardSide = "top" | "bottom";

/** The single application state. T02 uses t as a discrete step index (0-based). */
export interface AppState {
  board: string;
  revision: string;
  variant: string;
  mode: AppMode;
  selection: string;
  lesson: string;
  t: number;
  side: BoardSide;
  view: ViewMode;
  /** Transient 3D presentation state; not written to the URL hash. */
  liftedId: string | null;
  cameraOverride: null;
}

export interface ResolvedRevision {
  board: BoardEntry;
  revision: RevisionEntry;
  data: RevisionData;
  variantOption: VariantOption;
  lesson: Lesson;
  step: LessonStep;
  selectedItem: InventoryItem;
  selectedNode: SceneNode | null;
  selectedCard: KnowledgeCard | null;
}
