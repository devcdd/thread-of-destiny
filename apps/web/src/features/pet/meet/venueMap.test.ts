import { describe, expect, it } from "vitest";
import { DEFAULT_HOME } from "@/features/pet/home";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { MAP, MAP_ROADS, MAP_SPOTS } from "./venueMap";
import { VENUE_IDS, venueOf } from "./venues";

const homes = { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM };
const keyOf = (ends: readonly string[]) => [...ends].sort().join(" ");

describe("장소를 고르는 지도", () => {
  it("장소의 문과 길목마다 지도에 길이 하나씩 있고, 걸어갈 수 없는 길은 없다", () => {
    const walks = new Set(VENUE_IDS.flatMap(id => venueOf(id, homes).portals.map(({ to }) => keyOf([id, to]))));
    expect(MAP_ROADS.map(({ ends }) => keyOf(ends)).sort()).toEqual([...walks].sort());
  });

  it("이름표와 누르는 자리가 이웃한 장소나 지도 끝에 걸리지 않는다", () => {
    const spots = VENUE_IDS.map(id => ({ id, at: MAP_SPOTS[id] }));
    for (const { id, at: [x, y] } of spots) {
      expect(x, id).toBeGreaterThan(50);
      expect(x, id).toBeLessThan(MAP.width - 50);
      expect(y, id).toBeLessThan(MAP.height - 40);
      for (const other of spots) if (other.id !== id) expect(Math.max(Math.abs(other.at[0] - x), Math.abs(other.at[1] - y)), `${id} ${other.id}`).toBeGreaterThanOrEqual(108);
    }
  });
});
