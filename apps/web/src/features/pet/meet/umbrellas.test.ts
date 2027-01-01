import { describe, expect, it } from "vitest";
import { createActor } from "@/features/pet/actor";
import { createUmbrellas, type ISheltered } from "./umbrellas";

const personAt = (x: number, hands: ISheltered["hands"] = [1, -1]): ISheltered => ({ actor: createActor({ x, ground: 700 }), hands, crown: 6 });
const rainOn = (people: ISheltered[], isRaining = true) => {
  const umbrellas = createUmbrellas(false);
  let joined = 0;
  for (let step = 0; step < 60; step++) if (umbrellas.update(1 / 30, isRaining, people)) joined++;
  return { umbrellas, joined };
};

describe("umbrellas", () => {
  it("비가 올 때만 펴고 이름표 자리를 우산 위로 올린다", () => {
    const me = personAt(100);
    expect(rainOn([me], false).umbrellas.topOf(me.actor, 0)).toBeUndefined();
    expect(rainOn([me]).umbrellas.topOf(me.actor, 0)).toBeLessThan(700 - 180 * me.actor.place.scale);
  });

  it("놀 것에 손을 뻗는 동안은 우산을 접는다", () => {
    const me = personAt(100);
    const { umbrellas } = rainOn([me]);
    me.actor.begin("reach");
    for (let step = 0; step < 60; step++) umbrellas.update(1 / 30, true, [me]);
    expect(umbrellas.topOf(me.actor, 0)).toBeUndefined();
  });

  it("놀 것을 쓰는 동안 어깨에 걸치면 머리 위에 그대로 있고, 뒤에 펴 두면 이름표가 내려왔다가 다시 들면 올라간다", () => {
    const me = personAt(100);
    const { umbrellas } = rainOn([me]);
    const play = (rest?: ISheltered["rest"]) => {
      for (let step = 0; step < 60; step++) umbrellas.update(1 / 30, true, [{ ...me, rest }]);
      return umbrellas.topOf(me.actor, 0);
    };
    expect(play({ at: "shoulder", away: -1 })).toBeLessThan(700 - 180 * me.actor.place.scale);
    expect(play({ at: "aside", away: -1 })).toBeUndefined();
    expect(umbrellas.drawables({ draw() {} } as never, 0).every(({ ground }) => ground < 700)).toBe(true);
    expect(play()).toBeDefined();
  });

  it("떨어져 있으면 따로 쓰고, 가까이 서면 우산 하나를 같이 쓴다", () => {
    const [far, near] = [[personAt(0), personAt(400)], [personAt(0), personAt(50)]];
    expect(rainOn(far).joined).toBe(0);
    const { umbrellas, joined } = rainOn(near);
    expect(joined).toBe(1);
    expect(umbrellas.topOf(near[0]!.actor, 0)).toBe(umbrellas.topOf(near[1]!.actor, 0));
  });

  it("같이 쓰다가 멀어지면 다시 따로 편다", () => {
    const people = [personAt(0), personAt(50)];
    const { umbrellas } = rainOn(people);
    people[1]!.actor.moveTo(500, 700);
    for (let step = 0; step < 60; step++) umbrellas.update(1 / 30, true, people);
    const [mine, theirs] = people.map(({ actor }) => umbrellas.topOf(actor, 0));
    expect(mine).toBeDefined();
    expect(theirs).toBeDefined();
  });
});
