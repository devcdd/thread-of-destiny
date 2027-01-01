import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { IWorld } from "@/features/pet/actor";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import { DEFAULT_HOME } from "@/features/pet/home";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { petSound } from "@/features/pet/sound/player";
import { daysOf, GARDEN, gardenNewsOf, gardenTodoOf, isGrown, justOpenedOf, PLANT_IDS, plantLabelOf, plantScaleOf, stageOf, type IGarden } from "./garden";
import { createMeetStage, type TMeetEvent } from "./meetStage";
import { besideCan, SPLASHES } from "./routines/farm";
import { stubCanvas, stubPage } from "./stubCanvas";
import { OUTDOORS } from "./venuePlans";
import type { IPropKit } from "./venueProps";
import { gardenBed } from "./venuePropsGarden";

const go = readFileSync(new URL("../../../../../../server/internal/pet/meet_garden.go", import.meta.url), "utf8");
const SEEDS = [...go.matchAll(/^\t\{"(\w+)", (\d+), (\d+), (\d+)\},$/gm)].map(([, id, goal, reward, opensAt]) => ({ id: id!, goal: Number(goal), reward: Number(reward), opensAt: Number(opensAt), count: 0 }));
const BONUS = Number(/gardenTogether = (\d+)/.exec(go)?.[1]);

const gardenOf = (over: Partial<IGarden> = {}): IGarden => ({ day: "2027-01-01", round: 1, plant: "tulip", growth: 0, watered: { mine: false, partner: false }, bonus: BONUS, plants: SEEDS, ...over });
const goalOfPlant = (id: string) => SEEDS.find(seed => seed.id === id)!.goal;

describe("서버의 표", () => {
  it("같은 식물이 같은 차례로 있다", () => {
    expect(SEEDS.map(({ id }) => id)).toEqual(PLANT_IDS);
  });

  it("놀 것이 그 장소에 있고, 텃밭은 하나뿐이다", () => {
    expect(GARDEN).toEqual({ venue: /gardenVenue = "(\w+)"/.exec(go)?.[1], toy: /gardenToy\s+= "(\w+)"/.exec(go)?.[1] });
    const beds = Object.entries(OUTDOORS).flatMap(([venue, { toys }]) => toys.filter(({ kind }) => kind === "garden").map(({ id }) => ({ venue, toy: id })));
    expect(beds).toEqual([GARDEN]);
  });

  it("둘이 날마다 주면 사흘에서 일주일이 걸린다", () => {
    const days = SEEDS.map(seed => daysOf(seed, { bonus: BONUS }));
    expect(Math.min(...days)).toBe(3);
    expect(Math.max(...days)).toBe(7);
  });

  it("둘이 날마다 주면 네 단계를 모두 지난다", () => {
    for (const { goal } of SEEDS) {
      const seen = new Set<number>();
      for (let growth = 0; growth < goal + 2 + BONUS; growth += 2 + BONUS) seen.add(stageOf(Math.min(growth, goal), goal));
      expect([...seen]).toEqual([0, 1, 2, 3]);
    }
  });
});

describe("자라는 그림", () => {
  it("물을 줄 때마다 단계가 오르거나 같은 단계에서 커진다", () => {
    for (const { goal } of SEEDS)
      for (let growth = 1; growth <= goal; growth++) {
        const [before, after] = [growth - 1, growth].map(at => ({ stage: stageOf(at, goal), scale: plantScaleOf(at, goal) }));
        expect(after!.stage * 10 + after!.scale).toBeGreaterThan(before!.stage * 10 + before!.scale);
        expect(after!.scale).toBeLessThanOrEqual(1);
      }
  });

  it("모르는 식물이 와도 이름을 쓴다", () => {
    expect(plantLabelOf("tulip")).toBe("튤립");
    expect(plantLabelOf("rose")).toBe("새로 나온 식물");
  });
});

describe("gardenTodoOf", () => {
  it("다 자랐으면 오늘 물을 줬어도 거둔다", () => {
    expect(gardenTodoOf(gardenOf())).toBe("water");
    expect(gardenTodoOf(gardenOf({ growth: 3, watered: { mine: true, partner: false } }))).toBeUndefined();
    const grown = gardenOf({ growth: goalOfPlant("tulip"), watered: { mine: true, partner: true } });
    expect(isGrown(grown)).toBe(true);
    expect(gardenTodoOf(grown)).toBe("harvest");
  });
});

describe("gardenNewsOf", () => {
  const dry = gardenOf();
  const mine = gardenOf({ growth: 1, watered: { mine: true, partner: false } });
  const both = gardenOf({ growth: 3, watered: { mine: true, partner: true } });

  it("누가 물을 줬는지 가린다", () => {
    expect(gardenNewsOf(dry, mine)).toEqual({ did: "water", isMine: true });
    expect(gardenNewsOf(mine, both)).toEqual({ did: "water", isMine: false });
    expect(gardenNewsOf(dry, gardenOf({ growth: 1, watered: { mine: false, partner: true } }))).toEqual({ did: "water", isMine: false });
    // 어제 내가 준 것은 오늘 준 것과 다르다.
    expect(gardenNewsOf(mine, gardenOf({ day: "2027-01-02", growth: 2, watered: { mine: true, partner: false } }))).toEqual({ did: "water", isMine: true });
  });

  it("씨앗만 바꿨거나 날만 바뀌었으면 보여 줄 것이 없다", () => {
    expect(gardenNewsOf(dry, gardenOf({ plant: "tomato" }))).toBeUndefined();
    expect(gardenNewsOf(both, gardenOf({ day: "2027-01-02", growth: 3 }))).toBeUndefined();
    expect(gardenNewsOf(both, both)).toBeUndefined();
  });

  it("거두면 새로 심긴 것이 아니라 거둔 것을 알린다", () => {
    const next = gardenOf({ round: 2, plant: "tomato", last: { plant: "tulip", mine: false, at: "2027-01-03T00:00:00Z" } });
    expect(gardenNewsOf(both, next)).toEqual({ did: "harvest", isMine: false, plant: "tulip" });
  });
});

describe("물을 준 뒤에 자라는 때", () => {
  const dry = gardenOf();
  const wet = gardenOf({ growth: 1, watered: { mine: true, partner: false } });
  const news = { did: "water", isMine: true } as const;
  const open = () => {
    const marks: string[] = [];
    const world = { emit: (mark: string) => marks.push(mark), random: () => 0.5 } as unknown as IWorld;
    const toy = OUTDOORS[GARDEN.venue].toys.find(({ id }) => id === GARDEN.toy)!;
    const bed = gardenBed()({ toy: () => toy, now: () => 0 } as unknown as IPropKit);
    bed.setGarden!(dry);
    const wait = (seconds: number) => {
      for (let i = 0; i < seconds * 10; i++) bed.update!(0.1, world);
    };
    return { bed, world, marks, wait, pour: () => bed.toys![GARDEN.toy]!.apply(0, world) };
  };

  it("안무가 물을 뿌리면 한 번 자란다", () => {
    const { bed, world, marks, wait, pour } = open();
    bed.setGarden!(wet, { world, news, isAwaited: true });
    wait(2);
    expect(marks).toEqual([]);
    pour();
    const grown = marks.length;
    expect(grown).toBeGreaterThan(0);
    pour();
    wait(10);
    expect(marks).toHaveLength(grown);
  });

  it("물을 뿌리기 전에 다른 데로 가도 자란다", () => {
    const { bed, world, marks, wait } = open();
    bed.setGarden!(wet, { world, news, isAwaited: true });
    wait(7);
    expect(marks.length).toBeGreaterThan(0);
  });

  it("밭 옆에 아무도 없으면 바로 자란다", () => {
    const { bed, world, marks } = open();
    bed.setGarden!(wet, { world, news });
    expect(marks.length).toBeGreaterThan(0);
  });

  it("상대의 안무가 서버의 답보다 먼저 와도 자란 모습은 답을 받고 나서 한 번만 보인다", () => {
    const { bed, world, marks, wait, pour } = open();
    pour();
    expect(marks).toEqual([]);
    bed.setGarden!(wet, { world, news: { did: "water", isMine: false }, isAwaited: true });
    const grown = marks.length;
    expect(grown).toBeGreaterThan(0);
    wait(10);
    expect(marks).toHaveLength(grown);
  });
});

it("방금 거둬서 열린 씨앗만 알린다", () => {
  const counted = (count: number) => gardenOf({ plants: SEEDS.map((seed, index) => ({ ...seed, count: index ? 0 : count })) });
  const [first] = SEEDS.filter(({ opensAt }) => opensAt > 0);
  expect(justOpenedOf(counted(first!.opensAt)).map(({ id }) => id)).toEqual([first!.id]);
  expect(justOpenedOf(counted(first!.opensAt + 1))).toEqual([]);
  expect(justOpenedOf(counted(0))).toEqual([]);
});

describe("만나기 장면", () => {
  let frames: ((now: number) => void)[] = [];
  let now = 0;
  const play = vi.spyOn(petSound, "play").mockImplementation(() => undefined);
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      now += 1000 / 60;
      for (const frame of frames.splice(0)) frame(now);
    }
  };
  beforeEach(() => {
    frames = [];
    now = 0;
    play.mockClear();
    stubPage();
    vi.stubGlobal("performance", { now: () => now });
    vi.stubGlobal("requestAnimationFrame", (frame: (now: number) => void) => frames.push(frame));
    vi.stubGlobal("cancelAnimationFrame", () => {});
  });
  afterEach(() => vi.unstubAllGlobals());

  const open = (venue: "farm" | "village" = "farm") => {
    const seen = { verb: undefined as string | undefined, opened: [] as string[], used: 0, sent: [] as TMeetEvent[] };
    const stage = createMeetStage(
      stubCanvas(),
      { onHud: hud => (seen.verb = hud.verb), onSend: event => seen.sent.push(event), onFlush() {}, onCare() {}, onHaptic() {}, onUse: () => seen.used++, onMateFind() {}, onWrite: toy => seen.opened.push(toy) },
      venue,
      false,
      false,
    );
    const weather = { kind: "clear", night: false } as const;
    const homes = { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM };
    stage.set({ me: sanitizeCharacter(undefined), mate: sanitizeCharacter(undefined), names: { me: "나", mate: "상대" }, givesWay: false, homes, weather: { mine: weather, partner: weather }, isLoaded: true } as never);
    run(3);
    return { stage, seen };
  };
  const soundsOf = () => play.mock.calls.map(([sound]) => sound);

  it("텃밭까지 걸어가 시트만 열고, 물을 줬을 때 물소리가 난다", () => {
    const { stage, seen } = open();
    stage.setGarden(gardenOf());
    stage.goTo(GARDEN.toy);
    run(12);
    expect(seen.opened).toEqual([GARDEN.toy]);
    expect(seen.used).toBe(0);
    expect(seen.sent.filter(({ k }) => k === "toy")).toEqual([]);
    expect(soundsOf()).not.toContain("splash");

    const next = gardenOf({ growth: 1, watered: { mine: true, partner: false } });
    stage.setGarden(next, gardenNewsOf(gardenOf(), next));
    run(5);
    expect(soundsOf().filter(sound => sound === "splash")).toHaveLength(SPLASHES.length);
    // 물을 준 것은 서버가 세어서 놀 것을 썼다고 알리지 않고, 상대 화면에서 같이 돌 안무만 보낸다.
    expect(seen.used).toBe(0);
    expect(seen.sent.filter(({ k }) => k === "toy")).toHaveLength(1);
  });

  it("옆에 있는 상대가 물을 주면 상대 캐릭터가 물을 뿌리고, 안무가 내는 물소리만 난다", () => {
    const { stage } = open();
    const { x, ground: g } = besideCan(OUTDOORS.farm, OUTDOORS.farm.toys.find(({ id }) => id === GARDEN.toy)!, 1);
    stage.setGarden(gardenOf());
    stage.remote({ v: "farm", x, g });
    run(1);
    stage.setGarden(gardenOf({ growth: 1, watered: { mine: false, partner: true } }), { did: "water", isMine: false });
    run(0.5);
    expect(soundsOf()).not.toContain("splash");
    stage.remote({ v: "farm", x, g }, [{ k: "toy", id: GARDEN.toy, v: 0 }]);
    run(5);
    expect(soundsOf().filter(sound => sound === "splash")).toHaveLength(SPLASHES.length);
  });

  it("버튼이 지금 할 수 있는 일을 말한다", () => {
    const { stage, seen } = open();
    stage.goTo(GARDEN.toy);
    run(12);
    const verbAfter = (garden: IGarden) => {
      stage.setGarden(garden);
      run(0.1);
      return seen.verb;
    };
    expect(verbAfter(gardenOf())).toBe("물 주기");
    expect(verbAfter(gardenOf({ growth: 1, watered: { mine: true, partner: false } }))).toBe("텃밭 보기");
    expect(verbAfter(gardenOf({ growth: goalOfPlant("tulip"), watered: { mine: true, partner: false } }))).toBe("거두기");
  });

  it("모든 식물을 단계마다 그린다", () => {
    const { stage } = open();
    let before = gardenOf();
    for (const { id, goal } of SEEDS)
      for (const growth of [0, 1, goal - 1, goal]) {
        const next = gardenOf({ plant: id, growth, watered: { mine: growth > 0, partner: false } });
        stage.setGarden(next, gardenNewsOf(before, next));
        run(0.5);
        before = next;
      }
    const harvested = gardenOf({ round: 2, last: { plant: "pumpkin", mine: true, at: "2027-01-03T00:00:00Z" } });
    stage.setGarden(harvested, gardenNewsOf(before, harvested));
    run(2);
  });

  it("다른 장소에 있을 때 상대가 물을 주면 소리 없이 바뀐다", () => {
    const { stage } = open("village");
    stage.setGarden(gardenOf());
    stage.setGarden(gardenOf({ growth: 1, watered: { mine: false, partner: true } }), { did: "water", isMine: false });
    run(1);
    expect(soundsOf()).not.toContain("splash");
  });
});
