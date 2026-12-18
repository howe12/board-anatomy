import type {
  BoardsIndex,
  BeginnerGuideFile,
  EdgesFile,
  KnowledgeFile,
  LessonsFile,
  RevisionData,
  SceneFile,
  SourceRecord,
  InventoryItem,
} from "./types";
import { validateLoadedCatalog } from "./validate";

export interface BrowserCatalog {
  index: BoardsIndex;
  revisions: RevisionData[];
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`Failed to load ${url}: HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

export function dataUrl(relative: string, base?: URL): string {
  const root = base ?? new URL(import.meta.env.BASE_URL, window.location.href);
  return new URL(`boards/${relative}`, root).href;
}

/** Fetch boards/index.json, then each registered revision's JSON on demand. */
export async function loadCatalog(base?: URL): Promise<BrowserCatalog> {
  const index = await fetchJson<BoardsIndex>(dataUrl("index.json", base));
  const revisions: RevisionData[] = [];
  for (const board of index.boards ?? []) {
    for (const revision of board.revisions ?? []) {
      const dir = (name: string) =>
        dataUrl(`${revision.path}/${name}`, base);
      const beginnerPromise = revision.files.beginner
        ? fetchJson<BeginnerGuideFile>(dir(revision.files.beginner))
        : Promise.resolve(undefined);
      const [inventory, sources, scene, edgesFile, lessonsFile, knowledgeFile, beginner] =
        await Promise.all([
          fetchJson<InventoryItem[]>(dir(revision.files.inventory)),
          fetchJson<SourceRecord[]>(dir(revision.files.sources)),
          fetchJson<SceneFile>(dir(revision.files.scene)),
          fetchJson<EdgesFile>(dir(revision.files.edges)),
          fetchJson<LessonsFile>(dir(revision.files.lessons)),
          fetchJson<KnowledgeFile>(dir(revision.files.knowledge)),
          beginnerPromise,
        ]);
      revisions.push({
        revision,
        inventory,
        sources,
        scene,
        edges: edgesFile.edges,
        lessons: lessonsFile.lessons,
        cards: knowledgeFile.cards,
        ...(beginner ? { beginner } : {}),
      });
    }
  }
  const errors = validateLoadedCatalog(index, revisions);
  if (errors.length > 0) {
    throw new Error(errors.join("\n"));
  }
  return { index, revisions };
}

export function loadedRevision(
  catalog: BrowserCatalog,
  boardId: string,
  revisionId: string,
): RevisionData | undefined {
  return catalog.revisions.find(
    (data) => data.revision.path === `${boardId}/${revisionId}`,
  );
}
