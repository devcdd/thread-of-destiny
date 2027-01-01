import { describe, expect, it } from "vitest";
import { DEFAULT_HOME } from "@/features/pet/home";
import { EMPTY_ROOM } from "@/features/pet/room/roomPlan";
import { LAYOUTS } from "./venueLayouts";
import type { ILook } from "./venuePieces";
import type { IPropKit } from "./venueProps";
import { VENUE_IDS, venueOf, type IHomes } from "./venues";

const homes: IHomes = { mine: DEFAULT_HOME, partner: DEFAULT_HOME, ours: EMPTY_ROOM };
const outdoorIds = VENUE_IDS.filter(id => id !== "myHome" && id !== "partnerHome" && id !== "ourRoom");

const sceneOf = (id: (typeof outdoorIds)[number], isNight: boolean) => {
  const venue = venueOf(id, homes);
  const layout = LAYOUTS[id];
  const look: ILook = { ...homes, sky: { kind: "clear", night: isNight } as ILook["sky"] };
  const stands = layout.stands(look);
  const find = <T extends { id: string }>(list: readonly T[], key: string) => {
    const found = list.find(each => each.id === key);
    if (!found) throw new Error(`${id}에 ${key}가 없어요`);
    return found;
  };
  const kit: IPropKit = {
    venue,
    look,
    isNight,
    kiln: {} as IPropKit["kiln"],
    horizon: layout.horizon,
    now: () => 0,
    toy: key => find(venue.toys, key),
    seat: key => find(venue.seats, key),
    piece: key => stands.find(piece => piece.id === key),
  };
  return { venue, layout, look, stands, props: (layout.props ?? []).map(make => make(kit)) };
};

describe("바깥 장소의 그림 배치", () => {
  it("바깥 장소마다 배치가 하나씩 있다", () => {
    expect(Object.keys(LAYOUTS).sort()).toEqual([...outdoorIds].sort());
  });

  it("낮에도 밤에도 그림과 움직이는 것이 모두 만들어진다", () => {
    for (const id of outdoorIds) {
      for (const isNight of [false, true]) {
        const { layout, look, stands } = sceneOf(id, isNight);
        expect(layout.far(look).length + layout.flats(look).length + stands.length + layout.fronts().length, id).toBeGreaterThan(10);
      }
    }
  });

  it("놀 것마다 받아 주는 것이 있고, 바닥에 없는 놀 것을 받는 것은 없다", () => {
    for (const id of outdoorIds) {
      const { venue, props } = sceneOf(id, false);
      const played = new Set(props.flatMap(prop => Object.keys(prop.toys ?? {})));
      for (const toy of venue.toys) {
        // 공은 장면이 직접 굴린다.
        if (toy.kind !== "ball") expect(played.has(toy.id), `${id}의 ${toy.id}`).toBe(true);
      }
      for (const key of played) expect(venue.toys.some(toy => toy.id === key), `${id}의 ${key}`).toBe(true);
    }
  });

  it("이름표를 붙여 세운 그림은 모두 그 장소의 놀 것이거나 그 가운데 하나다", () => {
    for (const id of outdoorIds) {
      const { venue, stands } = sceneOf(id, false);
      for (const piece of stands) {
        if (piece.id) expect(venue.toys.some(toy => toy.id === piece.id?.replace(/-\d+$/, "")), `${id}의 ${piece.id}`).toBe(true);
      }
    }
  });
});
