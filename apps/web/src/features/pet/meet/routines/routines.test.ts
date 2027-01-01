import { describe, expect, it } from "vitest";
import { createActor, type IWorld } from "@/features/pet/actor";
import { CX, GROUND } from "@/features/pet/body.js";
import type { IPoint } from "@/features/pet/ink";
import { palmOf, toStage } from "@/features/pet/rig";
import { FOOT, routineFor, type IRoutine } from "@/features/pet/routine";
import { HEIGHT_RANGE, statureOf } from "@/features/pet/stature";
import { clamp } from "@/features/pet/timing";
import { OUTDOORS } from "@/features/pet/meet/venuePlans";
import { fitTo, petSpotOf, scaleAt, type TOutdoorId, type TTouchPart } from "@/features/pet/meet/venues";
import { footShift } from "@/features/pet/turn";
import { RACK } from "@/features/pet/meet/rod";
import { APPLE_SPOTS } from "@/features/pet/meet/venueArtField";
import { CAIRN_BASE, CAIRN_STONES } from "@/features/pet/meet/venueArtShore";
import { ROUTINES, standBy } from "./index";

const DT = 1 / 60;
/** 그림판에서 한 프레임에 손이 이보다 멀리 가면 팔이 튄 것이다. 가장 빠른 던지기가 이 안에 든다 */
const FASTEST = 26;

const CASES = Object.entries(ROUTINES).flatMap(([venue, routines]) => Object.entries(routines).map(([id, routine]) => ({ venue: venue as TOutdoorId, id, routine })));

/** 점에서 두 점을 이은 선까지의 거리 */
const apart = (at: IPoint, a: IPoint, b: IPoint) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const k = clamp(((at.x - a.x) * dx + (at.y - a.y) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(at.x - a.x - dx * k, at.y - a.y - dy * k);
};

/** 놀 것의 값마다 동작이나 손이 갈 데가 다른 안무는 값을 모두 돌려 본다 */
const valuesOf = ({ id, routine }: (typeof CASES)[number]) => (routine.by ? [0, 1, 2, 3] : id === "apple" ? APPLE_SPOTS.map((_, index) => index) : [undefined]);

/** 무대 없이 캐릭터 하나만 세워 안무를 처음부터 끝까지 돌린다 */
const perform = ({ venue: venueId, id, routine: whole }: (typeof CASES)[number], side: -1 | 1, height: number, each: (actor: ReturnType<typeof createActor>, t: number, routine: IRoutine) => void, { value: fixed, touch }: { value?: number; touch?: (part: TTouchPart) => IPoint } = {}) => {
  const venue = OUTDOORS[venueId];
  const toy = venue.toys.find(each => each.id === id)!;
  const stature = statureOf(height);
  const at = whole.stand ? standBy(venue, toy, whole.stand, { x: toy.x - side * 300, stature, value: fixed ?? 1 }) : fitTo(venue, toy.x - side * Math.min(toy.reach, 90), toy.ground);
  const world: IWorld = { ...venue.floor, top: 0, scaleAt: ground => scaleAt(venue, ground), emit() {}, say() {}, haptic() {}, spots: [], hasMusic: false, random: () => 0.5 };
  const actor = createActor(at);
  actor.setStature(stature);
  for (let i = 0; i < 30; i += 1) actor.update(DT, world);
  const value = fixed ?? whole.roll?.({ x: actor.x, ground: actor.ground, scale: actor.place.scale }, toy, () => 0.5) ?? 1;
  const routine = routineFor(whole, value);
  const target = routine.target?.(value, toy) ?? toy;
  let hits = 0;
  actor.perform(routine, { toy, target, value, onHit: () => (hits += 1), sound() {}, toss: () => () => undefined, lens() {}, touch: touch ?? (part => toy.touch && petSpotOf(toy.touch, toy, part)) }, target.x >= at.x ? 1 : -1);
  let t = 0;
  for (; actor.show && t < 40; t += DT) {
    actor.update(DT, world);
    if (actor.show) each(actor, t, routine);
  }
  return { hits, seconds: t };
};

describe.each(CASES.map(each => [`${each.venue}/${each.id}`, each] as const))("%s 안무", (_, each) => {
  const { venue, id, routine } = each;

  it("그 장소에 있는 놀 것이고, 손이 닿는 때가 안무 안에 있다", () => {
    expect(OUTDOORS[venue].toys.map(toy => toy.id)).toContain(id);
    expect(routine.hit).toBeGreaterThan(0);
    expect(routine.hit).toBeLessThan(routine.seconds);
  });

  it.each([
    [1, 173],
    [-1, 173],
    [1, HEIGHT_RANGE.min],
    [-1, HEIGHT_RANGE.max],
  ] as const)("놀 것이 %i쪽에 있고 키가 %icm여도 손이 튀거나 발이 미끄러지지 않고, 효과는 한 번만 난다", (side, height) => {
    for (const value of valuesOf(each)) {
      let last: IPoint[] | undefined;
      const jumps: string[] = [];
      const slips: string[] = [];
      let planted: IPoint[] | undefined;
      const { hits } = perform(each, side, height, (actor, t) => {
        const palms = [palmOf(actor.pose, false), palmOf(actor.pose, true)];
        palms.forEach((palm, i) => {
          const moved = last ? Math.hypot(palm.x - last[i]!.x, palm.y - last[i]!.y) : 0;
          if (!(moved < FASTEST)) jumps.push(`${t.toFixed(2)}초 ${i ? "오른손" : "왼손"} ${moved.toFixed(1)}`);
        });
        last = palms;
        const { footL, footR } = actor.show!.shown;
        const feet = [
          [FOOT.left, actor.pose.legL, footL],
          [FOOT.right, actor.pose.legR, footR],
        ] as const;
        const now = feet.map(([rest, leg, moved]) => {
          const shift = footShift((actor.pose.turn - actor.pose.twist) * (1 - Math.max(actor.pose.sit, actor.pose.kneel)), rest === FOOT.right);
          const at = toStage(actor.place, rest.x + leg.x + shift.x, rest.y + leg.y);
          return { x: at.x - moved.x * actor.place.scale, y: at.y - moved.y * actor.place.scale };
        });
        if (t > 0.3) {
          planted ??= now;
          now.forEach((foot, i) => {
            const slip = Math.hypot(foot.x - planted![i]!.x, foot.y - planted![i]!.y) / actor.place.scale;
            if (!(slip < 1.5)) slips.push(`${t.toFixed(2)}초 ${i ? "오른발" : "왼발"} ${slip.toFixed(1)}`);
          });
        }
      }, { value });
      expect({ value, jumps, slips, hits }).toEqual({ value, jumps: [], slips: [], hits: 1 });
    }
  });
});

/** 손이 닿아 있어야 하는 때와 점. 점은 놀 것의 가운데에서 잰 장소 좌표이고, within은 손바닥이 떨어져도 되는 거리다 */
const TOUCHES: { venue: TOutdoorId; id: string; value?: number; at?: number; point: readonly [x: number, y: number]; within: number }[] = [
  ...["shellA", "shellB", "shellC"].map(id => ({ venue: "beach" as const, id, point: [0, -9] as const, within: 6 })),
  ...["acornA", "acornB", "acornC"].map(id => ({ venue: "forest" as const, id, point: [0, -7] as const, within: 6 })),
  ...["berryA", "berryB"].map(id => ({ venue: "falls" as const, id, point: [0, -26] as const, within: 8 })),
  ...APPLE_SPOTS.map((point, value) => ({ venue: "farm" as const, id: "apple", value, point, within: 8 })),
  { venue: "beach", id: "castle", value: 1, point: [0, -16], within: 10 },
  { venue: "beach", id: "castle", value: 2, point: [0, -30], within: 8 },
  { venue: "beach", id: "castle", value: 3, point: [0, -46], within: 6 },
  { venue: "snow", id: "snowman", value: 2, point: [0, -52], within: 8 },
  { venue: "snow", id: "snowman", value: 3, point: [0, -96], within: 16 },
  ...CAIRN_STONES.slice(CAIRN_BASE).map(({ x, y, ry }, index) => ({ venue: "falls" as const, id: "cairn", value: index + 1, point: [x, y - ry] as const, within: 5 })),
  ...(["lake", "harbor"] as const).map(venue => ({ venue, id: "fish", at: 0.55, point: [RACK.x, RACK.y] as const, within: 6 })),
];

describe("손이 물건에 닿는다", () => {
  it.each(TOUCHES.map(each => [`${each.venue}/${each.id}${each.value === undefined ? "" : ` ${each.value}`}`, each] as const))("%s", (_, { venue, id, value, at, point, within }) => {
    const found = CASES.find(each => each.venue === venue && each.id === id)!;
    const toy = OUTDOORS[venue].toys.find(each => each.id === id)!;
    const far: string[] = [];
    for (const height of [HEIGHT_RANGE.min, 173, HEIGHT_RANGE.max])
      for (const side of [-1, 1] as const) {
        let nearest = Infinity;
        perform(found, side, height, (actor, t, routine) => {
          if (Math.abs(t - (at ?? routine.hit)) > 0.05) return;
          for (const isRight of [false, true]) {
            const palm = palmOf(actor.pose, isRight);
            const spot = toStage(actor.place, palm.x, palm.y);
            nearest = Math.min(nearest, Math.hypot(spot.x - toy.x - point[0], spot.y - toy.ground - point[1]));
          }
        }, { value });
        if (!(nearest <= within)) far.push(`${height}cm ${side > 0 ? "왼쪽" : "오른쪽"}에서 ${nearest.toFixed(1)}`);
      }
    expect(far).toEqual([]);
  });
});

const PETTING = CASES.filter(({ venue, id }) => OUTDOORS[venue].toys.find(toy => toy.id === id)!.kind === "pet");
/** 머리와 등을 이은 선에서 손이 이보다 멀면 허공이다(장소 좌표). 양은 턱 밑을, 고양이는 볼을, 카피바라는 콧등을 만져서 머리가 큰 만큼 더 멀다 */
const TOUCHING: Record<string, number> = { frog: 6, rabbit: 5, gull: 5, penguin: 13, cat: 16, sheepA: 23, sheepB: 23, capybara: 23 };

describe.each(PETTING.map(each => [each.id, each] as const))("%s 쓰다듬기", (_, each) => {
  it.each([
    [1, 173],
    [-1, 173],
    [1, HEIGHT_RANGE.min],
    [-1, HEIGHT_RANGE.min],
    [1, HEIGHT_RANGE.max],
    [-1, HEIGHT_RANGE.max],
  ] as const)("동물이 %i쪽에 있고 키가 %icm일 때, 닿아 있는 손이 움직이는 머리와 등에서 떨어지지 않는다", (side, height) => {
    const toy = OUTDOORS[each.venue].toys.find(({ id }) => id === each.id)!;
    let now = 0;
    const touch = (part: TTouchPart) => {
      const spot = petSpotOf(toy.touch!, toy, part);
      return part === "head" ? { x: spot.x - side * 4 + 3 * Math.sin(now * 7.8), y: spot.y - 2 } : spot;
    };
    const away: number[] = [];
    perform(each, side, height, (actor, t) => {
      now = t;
      if (t < each.routine.hit + 0.05 || t > each.routine.again!.to) return;
      const palm = palmOf(actor.pose, side > 0);
      const at = toStage(actor.place, palm.x, palm.y);
      away.push(apart(at, touch("head"), touch("back")));
    }, { touch });
    expect(away.length).toBeGreaterThan(100);
    expect(Math.max(...away)).toBeLessThan(TOUCHING[each.id]!);
  });
});

it("그림판의 가운데와 바닥은 캐릭터가 선 자리다", () => {
  perform(CASES[0]!, 1, 173, actor => {
    const at = toStage({ ...actor.place, x: actor.place.x, angle: 0 }, CX, GROUND);
    expect(Math.abs(at.x - actor.x)).toBeLessThan(20);
  });
});
