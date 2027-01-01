import { describe, expect, it } from "vitest";
import type { ICalendarDeco, TDecoKind } from "./api";
import { applySteps, changesOf, cutDecos, decoPieceKey, decoPiecesOf, FILL_STYLES, findDecoStyle, parseHex, strokeRange, TAPE_PATTERNS, withRecentColor } from "./decos";
import { monthGrid } from "@/shared/lib/dates";

const deco = (id: string, kind: TDecoKind, startsOn: string, endsOn: string, style = kind === "tape" ? "pink-check" : "pink"): ICalendarDeco => ({ id, kind, style, startsOn, endsOn, ownerId: null });

describe("decoPiecesOf", () => {
  const weeks = monthGrid("2026-12", 0);

  it("주가 바뀌면 조각을 나누고, 이어지는 쪽은 끝으로 보지 않는다", () => {
    const trip = deco("a", "tape", "2026-12-18", "2026-12-20");
    expect(weeks.flatMap(week => decoPiecesOf(week, [trip]))).toEqual([
      { deco: trip, from: 5, to: 6, isStart: true, isEnd: false },
      { deco: trip, from: 0, to: 0, isStart: false, isEnd: true },
    ]);
  });

  it("앞 달에서 이어진 것은 1일부터 그린다", () => {
    expect(decoPiecesOf(weeks[0]!, [deco("a", "fill", "2026-11-29", "2026-12-02")])).toMatchObject([{ from: 2, to: 3, isStart: false, isEnd: true }]);
  });

  it("같은 무늬가 나란히 붙으면 맞닿은 끝을 찢지 않는다", () => {
    const pieces = decoPiecesOf(weeks[1]!, [deco("a", "tape", "2026-12-07", "2026-12-08"), deco("b", "tape", "2026-12-09", "2026-12-10"), deco("c", "tape", "2026-12-11", "2026-12-11", "apricot")]);
    expect(pieces).toMatchObject([
      { from: 1, to: 2, isStart: true, isEnd: false },
      { from: 3, to: 4, isStart: false, isEnd: true },
      { from: 5, to: 5, isStart: true, isEnd: true },
    ]);
  });

  it("달이 바뀌어도 같은 무늬면 이어진다", () => {
    const list = [deco("a", "tape", "2026-12-29", "2026-12-31"), deco("b", "tape", "2027-01-01", "2027-01-03")];
    expect(decoPiecesOf(weeks[4]!, list)).toMatchObject([{ from: 2, to: 4, isStart: true, isEnd: false }]);
    expect(decoPiecesOf(monthGrid("2027-01", 0)[0]!, list)).toMatchObject([{ from: 5, to: 6, isStart: false, isEnd: false }]);
  });

  it("같은 배경이 겹친 날은 한 번만 깔고, 값이 같으면 직접 만든 배경도 같은 것으로 본다", () => {
    const made: ICalendarDeco = { ...deco("made", "fill", "2026-12-08", "2026-12-09", "solid"), color: "#f0899d", opacity: 14 };
    const pieces = decoPiecesOf(weeks[1]!, [deco("a", "fill", "2026-12-07", "2026-12-10"), made]);
    expect(pieces.map(({ deco: { id }, from, to }) => [id, from, to])).toEqual([["a", 1, 1], ["a", 4, 4], ["made", 2, 3]]);
  });

  it("가운데에 같은 무늬를 덧붙여 나뉜 조각은 key가 겹치지 않는다", () => {
    const pieces = decoPiecesOf(monthGrid("2026-12", 1)[3]!, [deco("long", "tape", "2026-12-18", "2026-12-27"), deco("short", "tape", "2026-12-24", "2026-12-24")]);
    expect(pieces.map(({ deco: { id }, from, to }) => [id, from, to])).toEqual([["long", 0, 2], ["long", 4, 6], ["short", 3, 3]]);
    expect(new Set(pieces.map(piece => decoPieceKey(piece, 3))).size).toBe(pieces.length);
  });

  it("먼저 붙인 테이프도 배경보다 뒤에 온다", () => {
    const pieces = decoPiecesOf(weeks[1]!, [deco("tape", "tape", "2026-12-08", "2026-12-08"), deco("fill", "fill", "2026-12-08", "2026-12-08")]);
    expect(pieces.map(piece => piece.deco.id)).toEqual(["fill", "tape"]);
  });
});

it("거꾸로 그어도 앞선 날부터 붙는다", () => {
  expect(strokeRange("2026-12-24", "2026-12-22")).toEqual({ startsOn: "2026-12-22", endsOn: "2026-12-24" });
});

const daysOf = (list: ICalendarDeco[]) => list.map(({ startsOn, endsOn }) => [startsOn.slice(8), endsOn.slice(8)]);
const cutTape = (list: ICalendarDeco[], from: string, to = from) => cutDecos(list, "tape", { startsOn: from, endsOn: to }, ({ id }, index) => `${id}/${index}`);

describe("cutDecos", () => {
  const tape = deco("a", "tape", "2026-12-07", "2026-12-20");

  it("가운데를 지우면 양쪽을 남기고, 끝을 지우면 짧아지고, 다 지우면 남는 조각이 없다", () => {
    const left = (from: string, to?: string) => cutTape([tape], from, to).map(cut => daysOf(cut.pieces));
    expect(left("2026-12-10")).toEqual([[["07", "09"], ["11", "20"]]]);
    expect(left("2026-12-01", "2026-12-08")).toEqual([[["09", "20"]]]);
    expect(left("2026-12-01", "2026-12-31")).toEqual([[]]);
  });

  it("같은 종류만 자르고, 없는 날을 그으면 아무것도 자르지 않는다", () => {
    expect(cutTape([tape, deco("b", "fill", "2026-12-07", "2026-12-20")], "2026-12-10").map(cut => cut.from.id)).toEqual(["a"]);
    expect(cutTape([tape], "2026-12-25")).toEqual([]);
  });

  it("다른 무늬가 겹친 날은 맨 위 것만 자르고, 같은 무늬가 겹친 날은 같이 자른다", () => {
    const top = deco("top", "tape", "2026-12-09", "2026-12-11", "apricot");
    expect(cutTape([tape, top], "2026-12-10").map(cut => cut.from.id)).toEqual(["top"]);
    expect(cutTape([tape, deco("same", "tape", "2026-12-09", "2026-12-11")], "2026-12-10").map(cut => cut.from.id)).toEqual(["a", "same"]);
  });
});

describe("저장하기 전의 동작", () => {
  const saved = deco("saved", "tape", "2026-12-07", "2026-12-20");
  const top = deco("top", "tape", "2026-12-15", "2026-12-16", "apricot");
  const drawn = deco("drawn", "tape", "2026-12-22", "2026-12-26");
  const cutStep = (list: ICalendarDeco[], from: string, to?: string) => ({ kind: "cut" as const, cuts: cutTape(list, from, to) });

  it("자른 조각은 원래 자리에 남아서 위에 겹친 것을 덮지 않는다", () => {
    expect(applySteps([saved, top], [cutStep([saved, top], "2026-12-10")]).map(each => each.id)).toEqual(["saved/0", "saved/1", "top"]);
  });

  it("여러 번 자르면 마지막에 남은 조각만 보낸다", () => {
    const first = cutStep([saved], "2026-12-10");
    const steps = [first, cutStep(applySteps([saved], [first]), "2026-12-15", "2026-12-16")];
    const { added, cuts } = changesOf(steps);
    expect(added).toEqual([]);
    expect(cuts.map(cut => [cut.from.id, daysOf(cut.pieces)])).toEqual([["saved", [["07", "09"], ["11", "14"], ["17", "20"]]]]);
  });

  it("저장하지 않은 것을 자르면 남은 조각만 새로 붙이고, 다 지우면 보내지 않는다", () => {
    const add = { kind: "add" as const, deco: drawn };
    expect(changesOf([add, cutStep([drawn], "2026-12-24")])).toMatchObject({ added: [{ startsOn: "2026-12-22" }, { startsOn: "2026-12-25" }], cuts: [] });
    expect(changesOf([add, cutStep([drawn], "2026-12-20", "2026-12-31")])).toEqual({ added: [], cuts: [] });
  });

  it("저장한 목록을 새로 받은 뒤에도 한 번만 보인다", () => {
    const steps = [{ kind: "add" as const, deco: drawn }, cutStep([drawn], "2026-12-24")];
    const pieces = changesOf(steps).added;
    expect(applySteps(pieces, steps).map(each => each.id)).toEqual(["drawn/0", "drawn/1"]);
  });
});

it("무늬 이름은 종류 안에서 겹치지 않고 서버가 받는 꼴이다", () => {
  for (const styles of [TAPE_PATTERNS, FILL_STYLES]) {
    expect(new Set(styles.map(style => style.id)).size).toBe(styles.length);
    for (const { id } of styles) expect(id).toMatch(/^[a-z0-9-]{1,32}$/);
  }
});

it("테이프는 고른 색으로 그리고, 색을 고를 수 없던 때 붙인 것은 그때 색으로 그린다", () => {
  const nameOf = (style: string, color?: string) => findDecoStyle({ kind: "tape", style, color })?.name;
  expect(nameOf("check", "#d9544d")).toBe("빨강 체크");
  expect(nameOf("check", "#123456")).toBe("체크");
  expect(nameOf("pink-check")).toBe("분홍 체크");
  expect(nameOf("thread")).toBe("실");
  expect(nameOf("unknown", "#123456")).toBeUndefined();
});

it("같은 무늬라도 색이 다르면 이어 붙이지 않는다", () => {
  const list = [
    { ...deco("a", "tape", "2026-12-07", "2026-12-08", "check"), color: "#d9544d" },
    { ...deco("b", "tape", "2026-12-09", "2026-12-10", "check"), color: "#3f78c9" },
  ];
  expect(decoPiecesOf(monthGrid("2026-12", 0)[1]!, list)).toMatchObject([{ isEnd: true }, { isStart: true }]);
});

it("컬러값은 #을 빼거나 줄여 써도 받는다", () => {
  expect(parseHex(" F0899D ")).toBe("#f0899d");
  expect(parseHex("#abc")).toBe("#aabbcc");
  expect(parseHex("#12345")).toBeUndefined();
  expect(parseHex("red")).toBeUndefined();
});

it("직접 고른 색이 있으면 같은 이름의 기본 배경 대신 그 색으로 그린다", () => {
  const picked = { kind: "fill" as const, style: "grid", color: "#000000", opacity: 40 };
  expect(findDecoStyle(picked)).toMatchObject({ name: "모눈 60%", paint: { style: "grid", color: "#000000", opacity: 40 } });
  expect(findDecoStyle({ kind: "fill", style: "grid" })?.name).toBe("모눈");
  expect(findDecoStyle({ ...picked, style: "unknown" })).toBeUndefined();
});

it("최근에 쓴 색은 열 가지까지만 두고, 다시 쓴 색은 앞으로 옮긴다", () => {
  const colors = Array.from({ length: 10 }, (_, index) => `#00000${index}`);
  expect(withRecentColor(colors, "#ffffff")).toEqual(["#ffffff", ...colors.slice(0, 9)]);
  expect(withRecentColor(colors, "#000003")).toEqual(["#000003", ...colors.filter(color => color !== "#000003")]);
});
