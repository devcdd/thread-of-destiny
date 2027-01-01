import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isVenueId, type TVenueId } from "@/features/pet/meet/venueIds";
import { OUTDOORS } from "@/features/pet/meet/venuePlans";
import { isNewFive, isTaskAt, TASK_LABELS, taskLabelOf, tasksLeft, taskVenueOf, type ITask } from "./tasks";
import { taskRefreshMs } from "./taskRefresh";

const server = readFileSync(new URL("../../../../../server/internal/pet/pet_task.go", import.meta.url), "utf8");

/** 서버의 표 하나(var 이름 = … {})의 안쪽 */
const tableOf = (name: string) => server.match(new RegExp(`var ${name} = \\S+\\{\\n([\\s\\S]*?)\\n\\}`))![1]!;

const constants = Object.fromEntries([...server.matchAll(/\t(task[A-Z]\w*)\s*= "(\w+)"/g)].map(([, name, value]) => [name, value]));
const kindsOf = (name: string) => [...tableOf(name).matchAll(/\{Kind: ("?)(\w+)\1, Goal: (\d+)\}/g)].map(([, quote, kind, goal]): ITask => ({ kind: quote ? kind! : constants[kind!]!, goal: Number(goal) }));
const careTasks = kindsOf("careTasks");
const otherTasks = kindsOf("otherTasks");
const toyTasks = [...tableOf("toyTasks").matchAll(/^\t\{"(\w+)", \[\]\[\]string\{(.*)\}\},$/gm)].map(([, venue, toys]) => ({
  venue: venue!,
  groups: [...toys!.matchAll(/\{([^}]*)\}/g)].map(([, ids]) => [...ids!.matchAll(/"(\w+)"/g)].map(([, id]) => id!)),
}));

describe("서버가 내는 할 일", () => {
  it("표를 빠짐없이 읽었다", () => {
    expect([careTasks.length, otherTasks.length, toyTasks.length]).toEqual([3, 5, Object.keys(OUTDOORS).length]);
  });

  it("돌보기와 그 밖의 것에 모두 문구가 있고, 안 쓰는 문구는 없다", () => {
    expect([...careTasks, ...otherTasks].map(({ kind }) => kind).sort()).toEqual(Object.keys(TASK_LABELS).sort());
  });

  it.each(toyTasks)("$venue의 놀 것이 그 장소에 있고 문구가 있다", ({ venue, groups }) => {
    expect(isVenueId(venue) && venue in OUTDOORS).toBe(true);
    const { toys } = OUTDOORS[venue as keyof typeof OUTDOORS];
    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) {
      for (const id of group) expect(toys.map(toy => toy.id)).toContain(id);
      // 한 묶음은 어느 쪽을 써도 되는 것이라 하는 일이 같아야 한다.
      expect(new Set(group.map(id => toys.find(toy => toy.id === id)?.verb)).size).toBe(1);
      const label = taskLabelOf({ kind: "toy", venue, toy: group[0], goal: 1 }, "도윤");
      expect(label).not.toContain("새로 나온");
      // 무엇을 쓰다듬고 어디에 물을 주는지 없이 동작만 남으면 안 된다.
      expect(label).toMatch(/에서 \S+ \S+/);
    }
  });
});

it("하는 일이 찾기와 같은 놀 것은 할 일로 내지 않는다", () => {
  const isOnlyFinding = (venue: string, id: string) => id === "fish" || id === "claw" || OUTDOORS[venue as keyof typeof OUTDOORS].toys.find(toy => toy.id === id)?.kind === "pick";
  expect(toyTasks.flatMap(({ venue, groups }) => groups.flat().filter(id => isOnlyFinding(venue, id)))).toEqual([]);
});

describe("taskLabelOf", () => {
  const bell = { kind: "toy", venue: "lookout", toy: "bell", goal: 1 };

  it("상대 이름의 받침에 맞춰 조사를 고른다", () => {
    expect(taskLabelOf({ kind: "hug", goal: 3 }, "도윤")).toBe("도윤을 3번 안아주기");
    expect(taskLabelOf({ kind: "hands", goal: 1 }, "지수")).toBe("지수와 손잡기");
  });

  it("그 장소에 들어와 있으면 장소 이름을 뺀다", () => {
    expect(taskLabelOf(bell, "도윤")).toBe("전망대에서 사랑의 종 치기");
    expect(taskLabelOf(bell, "도윤", true)).toBe("사랑의 종 치기");
  });

  it("화면이 모르는 종류가 와도 줄이 비지 않는다", () => {
    expect(taskLabelOf({ kind: "picnic", goal: 1 }, "도윤")).toBe("새로 나온 할 일");
    expect(taskLabelOf({ ...bell, toy: "rocket" }, "도윤")).toBe("새로 나온 할 일");
  });
});

describe("taskVenueOf와 isTaskAt", () => {
  const at = (kind: string, venue: TVenueId, mateAt?: TVenueId) => isTaskAt({ kind, goal: 1 }, venue, mateAt);

  it("돌보기는 가는 곳이 없다", () => {
    for (const task of careTasks) expect(taskVenueOf(task)).toBeUndefined();
  });

  it("상대와 하는 것은 상대가 있는 곳으로 간다", () => {
    expect(taskVenueOf({ kind: "hands", goal: 1 })).toBe("partnerHome");
    expect(taskVenueOf({ kind: "hands", goal: 1 }, "park")).toBe("park");
    expect(at("five", "park", "park")).toBe(true);
    expect(at("five", "partnerHome", "park")).toBe(false);
    expect(taskVenueOf({ kind: "minigame", goal: 1 })).toBe("partnerHome");
    expect(at("minigame", "park", "park")).toBe(true);
  });

  it("줍도감에 넣을 것이 있는 곳에서만 찾기를 알린다", () => {
    expect(at("find", "beach")).toBe(true);
    expect(at("find", "camp")).toBe(true);
    expect(at("find", "village")).toBe(false);
  });

  it("말 남기기는 어디서나 할 수 있어서 알리지 않는다", () => {
    expect(at("talk", "partnerHome")).toBe(false);
  });
});

describe("taskRefreshMs", () => {
  const at = (time: string) => Date.parse(`${time}+09:00`);

  it("한국 시간으로 자정이 막 지난 때에 다시 받는다", () => {
    expect(at("2027-01-01T23:59:00") + taskRefreshMs("2027-01-01", at("2027-01-01T23:59:00"), "2027-01-01")).toBe(at("2027-01-02T00:00:00") + 500);
    expect(at("2027-01-02T00:00:00") + taskRefreshMs("2027-01-02", at("2027-01-02T00:00:00"), "2027-01-02")).toBe(at("2027-01-03T00:00:00") + 500);
  });

  it("자정이 되자마자 다시 그려져도 받을 때가 밀리지 않는다", () => {
    const now = at("2027-01-02T00:00:00") + 120;
    expect(taskRefreshMs("2027-01-01", now, "2027-01-02")).toBe(380);
  });

  it("자정이 지났는데 어제 것을 받았으면 30초 뒤에 다시 받는다", () => {
    expect(taskRefreshMs("2027-01-01", at("2027-01-02T00:00:01"), "2027-01-02")).toBe(30_000);
  });
});

it("아직 안 끝난 할 일을 센다", () => {
  expect(tasksLeft([{ kind: "pat", goal: 10, count: 9 }, { kind: "talk", goal: 1, count: 1 }, { kind: "find", goal: 2, count: 0 }])).toBe(2);
});

it("같은 때에 서로 청했거나 다시 온 하이파이브는 한 번만 센다", () => {
  expect(isNewFive(undefined, 100)).toBe(true);
  expect(isNewFive(100, 1500)).toBe(false);
  expect(isNewFive(100, 6000)).toBe(true);
});
