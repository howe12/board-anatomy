import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { loadCatalogFromDisk, type DiskCatalog } from "../src/disk";
import {
  BEGINNER_TERMS,
  BEGINNER_STEP_IDS,
  advanceBeginnerSession,
  beginnerStepId,
  canBeginnerAdvance,
  createBeginnerSession,
  guideQuizPrompt,
  guideSuppressesSelection,
  isBeginnerQuizComplete,
  previousBeginnerSession,
  skipBeginnerStep,
} from "../src/beginner";
import { renderApp, renderOverlay } from "../src/render";
import { getInitialState } from "../src/state";
import type { AppState, RevisionData } from "../src/types";
import {
  validateBeginnerData,
  validateBeginnerGlossary,
  validateGlossaryTerms,
  validateRevision,
} from "../src/validate";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
let catalog: DiskCatalog;
let data: RevisionData;
let initial: AppState;

beforeAll(() => {
  catalog = loadCatalogFromDisk(repoRoot);
  data = catalog.revisions[0];
  initial = getInitialState(data);
});

describe("T03A beginner data and glossary", () => {
  it("ships the V1.11 guide, roles, samples and quiz references intact", () => {
    const guide = data.beginner;
    expect(guide?.id).toBe("t03a-v111");
    expect(guide?.roles).toHaveLength(5);
    expect(guide?.roles.map((role) => role.label)).toEqual([
      "供电",
      "保存",
      "计算",
      "临时存放",
      "输出",
    ]);
    expect(Object.keys(guide?.steps ?? {})).toEqual(expect.arrayContaining([...BEGINNER_STEP_IDS]));
    expect(guide?.smallPartSamples.find((sample) => sample.refdes === "C160")).toMatchObject({
      kind: "capacitor",
      evidenceLevel: "verified",
    });
    expect(guide?.smallPartSamples.find((sample) => sample.refdes === "R146")).toMatchObject({
      kind: "resistor",
      evidenceLevel: "category-only",
    });
    expect(guide?.quiz.prompts).toHaveLength(4);
    expect(validateRevision(data.revision, data)).toEqual([]);
    expect(validateBeginnerGlossary()).toEqual([]);
  });

  it("contains all required prefix/abbreviation terms and unique aliases", () => {
    const ids = new Set(BEGINNER_TERMS.map((term) => term.id));
    for (const id of [
      "prefix-u",
      "prefix-j",
      "prefix-r",
      "prefix-c",
      "prefix-l",
      "prefix-q",
      "prefix-d",
      "led",
      "prefix-y",
      "prefix-fb",
      "cpu",
      "ram",
      "microsd",
      "emmc",
      "pcb",
      "gnd",
      "pin",
      "net",
      "pad",
      "package",
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
    expect(BEGINNER_TERMS.every((term) => term.chinese && term.plain && term.example && term.confused)).toBe(true);
    expect(validateGlossaryTerms(BEGINNER_TERMS)).toEqual([]);
  });

  it("rejects duplicate glossary aliases and missing terminology text", () => {
    const conflict = structuredClone(BEGINNER_TERMS);
    const duplicate = conflict.find((term) => term.id === "cpu");
    if (duplicate) duplicate.aliases = [...duplicate.aliases, "RAM"];
    expect(validateGlossaryTerms(conflict).join("\n")).toContain("glossary alias conflict");

    const incomplete = structuredClone(BEGINNER_TERMS) as Array<(typeof BEGINNER_TERMS)[number]>;
    incomplete[0] = { ...incomplete[0], plain: "" };
    expect(validateGlossaryTerms(incomplete).join("\n")).toContain("missing plain");
  });

  it("rejects missing guide source references and malformed quiz samples", () => {
    const badSource = structuredClone(data.beginner!);
    badSource.roles[0].sourceIds = ["not-a-real-source"];
    expect(validateBeginnerData(badSource, data).join("\n")).toContain(
      "unknown sourceId not-a-real-source",
    );
    const missingSource = structuredClone(data.beginner!);
    missingSource.steps.scene.sourceIds = [];
    expect(validateBeginnerData(missingSource, data).join("\n")).toContain("sourceIds empty");
    const badSample = structuredClone(data.beginner!);
    badSample.smallPartSamples[0].refdes = "C-DOES-NOT-EXIST";
    expect(validateBeginnerData(badSample, data).join("\n")).toContain(
      "refdes not in scene.smallParts",
    );
    const badQuiz = structuredClone(data.beginner!);
    badQuiz.quiz.prompts[0].answerId = "nobody";
    expect(validateBeginnerData(badQuiz, data).join("\n")).toContain("unknown answerId nobody");
  });
});

describe("T03A guide session transitions", () => {
  it("walks the five overview roles before entering the card/slot station", () => {
    const guide = data.beginner!;
    let session = createBeginnerSession();
    expect(beginnerStepId(session)).toBe("scene");
    expect(session.roleIndex).toBe(-1);
    expect(canBeginnerAdvance(session, guide)).toBe(false);
    session = { ...session, roleIndex: 0 };
    expect(canBeginnerAdvance(session, guide)).toBe(true);
    for (let i = 0; i < guide.roles.length - 1; i += 1) {
      session = advanceBeginnerSession(session, guide);
      expect(beginnerStepId(session)).toBe("scene");
      expect(session.roleIndex).toBe(i + 1);
    }
    session = advanceBeginnerSession(session, guide);
    expect(beginnerStepId(session)).toBe("card-slot");
    expect(previousBeginnerSession(session, guide).stepIndex).toBe(0);
    expect(skipBeginnerStep(session, guide).stepIndex).toBe(2);
  });

  it("keeps every station gated until its own answer, then allows the next", () => {
    const guide = data.beginner!;
    let session = { ...createBeginnerSession(), stepIndex: 1 };
    expect(canBeginnerAdvance(session, guide)).toBe(false);
    session = advanceBeginnerSession(session, guide);
    expect(session.stepIndex).toBe(1);
    session = { ...session, cardSlotSeen: true };
    expect(canBeginnerAdvance(session, guide)).toBe(true);
    session = advanceBeginnerSession(session, guide);
    expect(beginnerStepId(session)).toBe("requester");
    session = advanceBeginnerSession(session, guide);
    expect(beginnerStepId(session)).toBe("requester");
    session = { ...session, requesterCorrect: true };
    session = advanceBeginnerSession(session, guide);
    expect(beginnerStepId(session)).toBe("runtime");
    session = { ...session, runtimeCorrect: true };
    session = advanceBeginnerSession(session, guide);
    expect(beginnerStepId(session)).toBe("small-parts");
    session = { ...session, smallPicks: { capacitor: "C160", resistor: "R146" } };
    session = advanceBeginnerSession(session, guide);
    expect(beginnerStepId(session)).toBe("quiz");
  });

  it("answers quiz prompts only with the right option and completes after four", () => {
    const guide = data.beginner!;
    let session = { ...createBeginnerSession(), stepIndex: 5, quizStarted: true };
    expect(isBeginnerQuizComplete(session, guide)).toBe(false);
    for (let i = 0; i < guide.quiz.prompts.length; i += 1) {
      const prompt = guideQuizPrompt(session, guide)!;
      session = { ...session, quizSelected: "not-the-answer" };
      expect(canBeginnerAdvance(session, guide)).toBe(false);
      session = { ...session, quizSelected: prompt.answerId };
      expect(canBeginnerAdvance(session, guide)).toBe(true);
      session = advanceBeginnerSession(session, guide);
      expect(session.quizIndex).toBe(i + 1);
    }
    expect(isBeginnerQuizComplete(session, guide)).toBe(true);
    expect(canBeginnerAdvance(session, guide)).toBe(false);
    expect(session.quizSelected).toBeNull();
  });

  it("suppresses old board highlights during quiz until a physical wrong choice", () => {
    const guide = data.beginner!;
    let session = { ...createBeginnerSession(), stepIndex: 5, quizStarted: true };
    expect(guideSuppressesSelection(session, guide)).toBe(true);
    session = { ...session, quizSelected: "card" };
    expect(guideSuppressesSelection(session, guide)).toBe(true);
    session = { ...session, quizSelected: "slot" };
    expect(guideSuppressesSelection(session, guide)).toBe(false);
  });
});

describe("T03A rendered entry points", () => {
  it("renders the three welcome entries and one text preview route without fake lessons", () => {
    const board = catalog.index.boards[0];
    const ctx = { board, data, state: initial };
    const home = renderOverlay({ type: "welcome", screen: "home" }, ctx);
    expect(home).toContain("我第一次看板");
    expect(home).toContain("自由探索");
    expect(home).toContain("学画一块板");
    expect(home).toContain('data-action="welcome-start"');
    const future = renderOverlay({ type: "welcome", screen: "future" }, ctx);
    expect(future).toContain("规划中 · 未上线");
    expect(future).toContain("T04A");
    expect(future).not.toContain("welcome-start");
  });

  it("renders the guide panel with the first station, role choices and evidence", () => {
    const board = catalog.index.boards[0];
    const session = createBeginnerSession();
    const html = renderApp({ board, data, state: initial, beginner: session });
    expect(html).toContain('data-guide="true"');
    expect(html).toContain("beginner-panel");
    expect(html).toContain("这块小电脑能做什么？");
    expect(html).toContain('data-action="guide-start-scene"');
    expect(html).toContain("guide-controls");
    const roleSession = { ...session, roleIndex: 0 };
    const roleHtml = renderApp({ board, data, state: initial, beginner: roleSession });
    expect(roleHtml).toContain("guide-role-card");
    expect(roleHtml).toContain("供电");
    expect(roleHtml).toContain("guide-evidence");
    expect(roleHtml).toContain('data-action="guide-role"');
  });

  it("renders search facts and glossary entries as text usable without WebGL", () => {
    const board = catalog.index.boards[0];
    const html = renderOverlay({ type: "search" }, { board, data, state: initial });
    expect(html).toContain("查位号与术语");
    expect(html).toContain("designator-search");
    expect(html).toContain("RK3566");
    expect(html).toContain("C160");
    expect(html).toContain("R146");
    expect(html).toContain("本位号功能待核实");
    expect(html).toContain("术语词典");
  });

  it("offers text-directory wording on the 2D small-part station and keeps quiz hints honest", () => {
    const board = catalog.index.boards[0];
    const smallSession = { ...createBeginnerSession(), stepIndex: 4 };
    const smallHtml = renderApp({
      board,
      data,
      state: { ...initial, view: "2d" },
      beginner: smallSession,
    });
    expect(smallHtml).toContain("当前是二维/文本模式");
    expect(smallHtml).not.toContain("点三维板上的一个");
    const quizSession = { ...createBeginnerSession(), stepIndex: 5, quizStarted: true };
    const quizHtml = renderApp({ board, data, state: initial, beginner: quizSession });
    expect(quizHtml).toContain("先读题；选中器件后才会高亮");
  });
});
