import { describe, expect, it } from "vitest";
import type { ICalendarDeco, TDecoKind } from "./api";
import { DECO_STYLES, decoPiecesOf, decosTouching, findDecoStyle, parseHex, strokeRange } from "./decos";
import { monthGrid } from "@/shared/lib/dates";

const deco = (id: string, kind: TDecoKind, startsOn: string, endsOn: string): ICalendarDeco => ({ id, kind, style: "pink", startsOn, endsOn, ownerId: null });

describe("decoPiecesOf", () => {
  const weeks = monthGrid("2026-12");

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

  it("먼저 붙인 테이프도 배경보다 뒤에 온다", () => {
    const pieces = decoPiecesOf(weeks[1]!, [deco("tape", "tape", "2026-12-08", "2026-12-08"), deco("fill", "fill", "2026-12-08", "2026-12-08")]);
    expect(pieces.map(piece => piece.deco.id)).toEqual(["fill", "tape"]);
  });
});

it("거꾸로 그어도 앞선 날부터 붙는다", () => {
  expect(strokeRange("2026-12-24", "2026-12-22")).toEqual({ startsOn: "2026-12-22", endsOn: "2026-12-24" });
});

it("그은 날에 걸친 같은 종류만 지운다", () => {
  const list = [deco("a", "tape", "2026-12-01", "2026-12-03"), deco("b", "fill", "2026-12-01", "2026-12-03"), deco("c", "tape", "2026-12-05", "2026-12-06")];
  expect(decosTouching(list, "tape", { startsOn: "2026-12-03", endsOn: "2026-12-04" }).map(each => each.id)).toEqual(["a"]);
});

it("무늬 이름은 종류 안에서 겹치지 않고 서버가 받는 꼴이다", () => {
  for (const styles of Object.values(DECO_STYLES)) {
    expect(new Set(styles.map(style => style.id)).size).toBe(styles.length);
    for (const { id } of styles) expect(id).toMatch(/^[a-z0-9-]{1,32}$/);
  }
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
