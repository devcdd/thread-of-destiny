import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME } from "@/features/pet/home";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { countedWith, hangOn, KEEPSAKES, keepsakeColorOf, keepsakeKindOf, withKeepsake, withoutKeepsake, withReadLetter, type IKeepsake, type IKeepsakeCounts, hungAt, hungValueOf, KEEPSAKE_COLORS } from "./keepsakes";
import { createMeetStage, type TMeetEvent } from "./meetStage";
import { stubCanvas, stubPage } from "./stubCanvas";
import { WISH_SPOTS } from "./venueArtField";
import { LOCK_SPOTS } from "./venueArtHill";
import { OUTDOORS } from "./venuePlans";

const go = readFileSync(new URL("../../../../../../server/internal/pet/meet_keepsake.go", import.meta.url), "utf8");

describe("글을 남기는 놀 것", () => {
  it("장소와 놀 것, 글자 수가 서버의 표와 같다", () => {
    const rows = [...go.matchAll(/^\t(?:"(\w+)"|letterKind):\s+\{"(\w+)", "(\w+)", (\d+), /gm)].map(([, kind = "letter", venue, toy, maxLength]) => [kind, { venue, toy, maxLength: Number(maxLength) }]);
    expect(Object.fromEntries(rows)).toEqual(KEEPSAKES);
  });

  it("서버가 나무와 철망의 자리 수만큼 그릴 것을 준다", () => {
    const shown = Number(/keepsakesShown\s+= (\d+)/.exec(go)?.[1]);
    expect(shown).toBe(WISH_SPOTS.length);
    expect(shown).toBe(LOCK_SPOTS.length);
  });

  it("놀 것이 그 장소에 있고 쓰면 시트를 여는 것이다", () => {
    const writes = Object.values(OUTDOORS).flatMap(({ toys }) => toys.filter(({ kind }) => kind === "write").map(({ id }) => id));
    expect(writes.sort()).toEqual(Object.values(KEEPSAKES).map(({ toy }) => toy).sort());
    for (const { venue, toy } of Object.values(KEEPSAKES)) expect(OUTDOORS[venue].toys.map(({ id }) => id)).toContain(toy);
    expect(keepsakeKindOf("mailbox")).toBe("letter");
    expect(keepsakeKindOf("fountain")).toBeUndefined();
  });
});

describe("hangOn", () => {
  const empty = Array.from({ length: 12 }, () => undefined);
  const ids = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => `n${to - index}`);

  it("몇 개 없으면 서로 떨어진 자리에 단다", () => {
    const at = hangOn(empty, ids(1, 3)).flatMap((id, index) => (id ? [index] : []));
    expect(at).toEqual([3, 5, 10]);
  });

  it("새로 달아도 이미 달린 것은 그 자리에 있다", () => {
    const before = hangOn(empty, ids(1, 11));
    const after = hangOn(before, ids(1, 12));
    expect(after).toHaveLength(12);
    expect(new Set(after).size).toBe(12);
    for (const [index, id] of before.entries()) if (id) expect(after[index]).toBe(id);
  });

  it("자리가 다 차면 가장 오래된 것의 자리에 단다", () => {
    const full = hangOn(empty, ids(1, 12));
    const next = hangOn(full, ids(2, 13));
    expect(next[full.indexOf("n1")]).toBe("n13");
  });

  it("지우면 그 자리만 비고, 자리보다 많이 받아도 최근 것만 단다", () => {
    const some = hangOn(empty, ids(1, 3));
    expect(hangOn(some, ["n3", "n1"])).toEqual(some.map(id => (id === "n2" ? undefined : id)));
    expect(new Set(hangOn(empty, ids(1, 20)))).toEqual(new Set(ids(9, 20)));
  });
});

describe("받아 둔 글 고치기", () => {
  const item = (id: string, body?: string): IKeepsake => ({ id, mine: true, seq: Number(id.slice(1)), body, createdAt: "2027-01-01T00:00:00Z" });
  const data = { pages: [{ items: [item("n3", "셋"), item("n2")], hasMore: true }, { items: [item("n1", "하나")], hasMore: false }], pageParams: [undefined, 2] };
  const idsOf = ({ pages }: typeof data) => pages.map(({ items }) => items.map(({ id }) => id));

  it("남긴 글은 맨 앞에 한 번만 넣는다", () => {
    const next = withKeepsake(data as never, item("n4", "넷"));
    expect(idsOf(next as never)).toEqual([["n4", "n3", "n2"], ["n1"]]);
    expect(idsOf(withKeepsake(next, item("n4", "넷")) as never)).toEqual([["n4", "n3", "n2"], ["n1"]]);
  });

  it("지운 글은 어느 쪽에 있든 뺀다", () => {
    expect(idsOf(withoutKeepsake(data as never, "n1") as never)).toEqual([["n3", "n2"], []]);
  });

  it("읽은 편지는 그 자리에서 내용이 생긴다", () => {
    expect(withReadLetter(data as never, item("n2", "둘")).pages[0]!.items.map(({ body }) => body)).toEqual(["셋", "둘"]);
  });

  it("수와 그릴 것을 같이 고친다", () => {
    const counts: IKeepsakeCounts = { wish: { count: 1, hung: ["n1"] }, lock: { count: 0, hung: [] }, letter: { count: 2, unread: 1 } };
    const added = countedWith(counts, "wish", "n2", 1);
    expect(added.wish).toEqual({ count: 2, hung: ["n2", "n1"] });
    expect(countedWith(added, "wish", "n1", -1).wish).toEqual({ count: 1, hung: ["n2"] });
    expect(countedWith(counts, "letter", "n3", 1).letter).toEqual({ count: 3, unread: 1 });
  });
});

it("쪽지의 색은 id로 정해져서 두 화면에서 같다", () => {
  const ids = Array.from({ length: 40 }, (_, index) => `00000000-0000-4000-8000-${index.toString(16).padStart(12, "0")}`);
  expect(new Set(ids.map(id => keepsakeColorOf("wish", id))).size).toBe(5);
  for (const id of [...ids, "0"]) expect(keepsakeColorOf("lock", id)).toMatch(/^#[0-9a-f]{6}$/);
});

describe("만나기 장면", () => {
  let frames: ((now: number) => void)[] = [];
  let now = 0;
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      now += 1000 / 60;
      for (const frame of frames.splice(0)) frame(now);
    }
  };
  beforeEach(() => {
    frames = [];
    now = 0;
    stubPage();
    vi.stubGlobal("performance", { now: () => now });
    vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
    vi.stubGlobal("cancelAnimationFrame", () => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  const open = () => {
    const seen = { verb: undefined as string | undefined, written: [] as string[], used: 0, sent: [] as TMeetEvent[] };
    const stage = createMeetStage(
      stubCanvas(),
      { onHud: hud => (seen.verb = hud.verb), onSend: event => seen.sent.push(event), onFlush() {}, onCare() {}, onHaptic() {}, onUse: () => seen.used++, onMateFind() {}, onWrite: toy => seen.written.push(toy) },
      "village",
      false,
      false,
    );
    const weather = { kind: "clear", night: false } as const;
    const homes = { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM };
    stage.set({ me: sanitizeCharacter(undefined), mate: sanitizeCharacter(undefined), names: { me: "나", mate: "상대" }, givesWay: false, homes, weather: { mine: weather, partner: weather }, isLoaded: true } as never);
    run(3);
    return { stage, seen };
  };
  const countsOf = (unread: number): IKeepsakeCounts => ({ wish: { count: 0, hung: [] }, lock: { count: 0, hung: [] }, letter: { count: 1, unread } });

  it("우체통까지 걸어가 시트만 열고, 놀 것을 썼다고 상대에게도 할 일에도 알리지 않는다", () => {
    const { stage, seen } = open();
    stage.goTo("mailbox");
    run(12);
    expect(seen.written).toEqual(["mailbox"]);
    stage.act();
    expect(seen.written).toEqual(["mailbox", "mailbox"]);
    expect(seen.used).toBe(0);
    expect(seen.sent.filter(({ k }) => k === "toy")).toEqual([]);
  });

  it("안 읽은 편지가 있는 동안에만 버튼이 편지 읽기다", () => {
    const { stage, seen } = open();
    stage.setKeepsakes(countsOf(1));
    stage.goTo("mailbox");
    run(12);
    expect(seen.verb).toBe("편지 읽기");
    stage.setKeepsakes(countsOf(0));
    run(0.1);
    expect(seen.verb).toBe("편지 넣기");
  });

  it("편지를 남기면 곁에 서 있던 내가 직접 넣고, 상대에게는 안무만 알리고, 할 일로 또 세지 않는다", () => {
    const { stage, seen } = open();
    stage.setKeepsakes(countsOf(0));
    stage.goTo("mailbox");
    run(12);
    stage.setKeepsakes({ ...countsOf(0), letter: { count: 2, unread: 0 } }, "letter");
    run(8);
    expect(seen.sent.filter(({ k }) => k === "toy")).toEqual([{ k: "toy", id: "mailbox", v: 1 }]);
    expect(seen.used).toBe(0);
  });

  it("멀리 있으면 걸어가지 않고 그 자리에서 기뻐한다", () => {
    const { stage, seen } = open();
    stage.setKeepsakes(countsOf(0));
    stage.setKeepsakes({ ...countsOf(0), letter: { count: 2, unread: 0 } }, "letter");
    run(8);
    expect(seen.sent.filter(({ k }) => k === "toy")).toEqual([]);
  });

  it("상대가 곁에서 보낸 편지는 상대의 손이 투입구에 닿을 때 오고, 안무가 오지 않으면 저절로 온다", () => {
    for (const isShown of [true, false]) {
      const { stage, seen } = open();
      stage.setKeepsakes(countsOf(0));
      stage.goTo("mailbox");
      run(12);
      const at = { v: "village", x: 276 + 40, g: 606 } as const;
      stage.remote(at);
      stage.setKeepsakes({ ...countsOf(1), letter: { count: 2, unread: 1 } });
      run(0.2);
      expect(seen.verb).toBe("편지 넣기");
      if (isShown) stage.remote(at, [{ k: "toy", id: "mailbox", v: 1 }]);
      run(4);
      expect(seen.verb).toBe(isShown ? "편지 읽기" : "편지 넣기");
      run(7);
      expect(seen.verb).toBe("편지 읽기");
    }
  });
});

describe("쪽지와 자물쇠를 다는 안무의 값", () => {
  it("달 자리와 색을 되돌려 읽는다", () => {
    const value = hungValueOf("wish", 7, "0000000b");
    expect(hungAt(value).slot).toBe(7);
    expect(KEEPSAKE_COLORS.wish[hungAt(value).color]).toBe(keepsakeColorOf("wish", "0000000b"));
  });
});
