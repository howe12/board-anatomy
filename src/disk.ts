import { readFileSync } from "node:fs";
import { isAbsolute, join, normalize, relative, resolve } from "node:path";
import type {
  BoardsIndex,
  BeginnerGuideFile,
  EdgesFile,
  KnowledgeFile,
  LessonsFile,
  RevisionData,
  RevisionEntry,
  SceneFile,
  SourceRecord,
  InventoryItem,
} from "./types";
import { validateLoadedCatalog } from "./validate";

export interface DiskCatalog {
  index: BoardsIndex;
  revisions: RevisionData[];
  errors: string[];
}

function readJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, "utf8")) as T;
}

function safeDataPath(root: string, relativePath: string): string {
  const target = resolve(root, relativePath);
  if (isAbsolute(relativePath)) {
    throw new Error(`data path must be relative: ${relativePath}`);
  }
  const rel = relative(root, target);
  if (rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(`data path escapes boards/: ${relativePath}`);
  }
  return normalize(target);
}

export function loadRevisionFromDisk(
  boardsRoot: string,
  revision: RevisionEntry,
): RevisionData {
  const dir = safeDataPath(boardsRoot, revision.path);
  const inventory = readJson<InventoryItem[]>(join(dir, revision.files.inventory));
  const sources = readJson<SourceRecord[]>(join(dir, revision.files.sources));
  const scene = readJson<SceneFile>(join(dir, revision.files.scene));
  const edges = readJson<EdgesFile>(join(dir, revision.files.edges)).edges;
  const lessons = readJson<LessonsFile>(join(dir, revision.files.lessons)).lessons;
  const cards = readJson<KnowledgeFile>(
    join(dir, revision.files.knowledge),
  ).cards;
  const beginner = revision.files.beginner
    ? readJson<BeginnerGuideFile>(join(dir, revision.files.beginner))
    : undefined;
  return {
    revision,
    inventory,
    sources,
    scene,
    edges,
    lessons,
    cards,
    ...(beginner ? { beginner } : {}),
  };
}

export function loadCatalogFromDisk(root: string): DiskCatalog {
  const boardsRoot = join(root, "boards");
  const index = readJson<BoardsIndex>(join(boardsRoot, "index.json"));
  const revisions: RevisionData[] = [];
  for (const board of index.boards ?? []) {
    for (const revision of board.revisions ?? []) {
      revisions.push(loadRevisionFromDisk(boardsRoot, revision));
    }
  }
  return { index, revisions, errors: validateLoadedCatalog(index, revisions) };
}
