import { describe, expect, it } from "vitest";
import { createActor, type IWorld } from "@/features/pet/actor";
import { armFaultOf } from "@/features/pet/armFaults";
import { CX, GROUND } from "@/features/pet/body.js";
import { sanitizeCharacter } from "@/features/pet/components/Character";
import type { IPoint } from "@/features/pet/ink";
import { armOf, armPlacer, figureOf, frontArmsOf, palmOf, toStage, warpOf } from "@/features/pet/rig";
import { JOINED, FOOT, routineFor, type IRoutine, type TTold } from "@/features/pet/routine";
import { HEIGHT_RANGE, statureOf } from "@/features/pet/stature";
import { clamp } from "@/features/pet/timing";
import { OUTDOORS } from "@/features/pet/meet/venuePlans";
import { fitTo, petSpotOf, scaleAt, type TOutdoorId, type TTouchPart } from "@/features/pet/meet/venues";
import { footShift } from "@/features/pet/turn";
import { RACK, ROD_APART } from "@/features/pet/meet/rod";
import type { TSound } from "@/features/pet/sound/recipes";
import { flagTipAt, SLOT_Y } from "@/features/pet/meet/venuePropsKeepsake";
import { APPLE_SPOTS, WINDMILL_HUB, WISH_SPOTS } from "@/features/pet/meet/venueArtField";
import { BELL_CORD, GUITAR, LOCK_SPOTS, SCOPE } from "@/features/pet/meet/venueArtHill";
import { CAIRN_BASE, CAIRN_STONES, REEL_AT, SWITCH } from "@/features/pet/meet/venueArtShore";
import { CLAW_PARTS, MALLET, STRIKER_PAD } from "@/features/pet/meet/venueArtTown";
import { bloomScale, BOUQUET_BUCKETS, BOUQUET_STEM, FLOWER_PICKS, SUNFLOWER_PICKS, sunflowerScale } from "@/features/pet/meet/venueBeds";
import { GUITAR_GRIP, MALLET_GRIP } from "./toolThings";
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
const VALUES: Record<string, readonly number[]> = { apple: APPLE_SPOTS.map((_, index) => index), flowers: FLOWER_PICKS.map((_, index) => index), sunflowers: SUNFLOWER_PICKS.map((_, index) => index), bouquet: [0, 1], wish: WISH_SPOTS.map((_, index) => index), lock: LOCK_SPOTS.map((_, index) => index), skip: [2, 3, 4, 5, 6] };
const valuesOf = ({ id, routine }: (typeof CASES)[number]) => VALUES[id] ?? (routine.join?.value === JOINED ? [1, JOINED] : routine.by ? [0, 1, 2, 3] : [undefined]);

/** 무대 없이 캐릭터 하나만 세워 안무를 처음부터 끝까지 돌린다 */
const perform = ({ venue: venueId, id, routine: whole }: (typeof CASES)[number], side: -1 | 1, height: number, each: (actor: ReturnType<typeof createActor>, t: number, routine: IRoutine) => void, { value: fixed, touch, tell, sound, lead }: { value?: number; touch?: (part: TTouchPart) => IPoint; tell?: (told: TTold) => void; sound?: (sound: TSound, at: number) => void; lead?: (t: number) => number } = {}) => {
  const venue = OUTDOORS[venueId];
  const toy = venue.toys.find(each => each.id === id)!;
  const stature = statureOf(height);
  const at = whole.stand ? standBy(venue, toy, whole.stand, { x: toy.x - side * 300, stature, value: fixed ?? 1 }) : fitTo(venue, toy.x - side * Math.min(toy.reach, 90), toy.ground);
  const world: IWorld = { ...venue.floor, top: 0, scaleAt: ground => scaleAt(venue, ground), emit() {}, say() {}, haptic() {}, hasMusic: false, random: () => 0.5 };
  const actor = createActor(at);
  actor.setStature(stature);
  for (let i = 0; i < 30; i += 1) actor.update(DT, world);
  const value = fixed ?? whole.roll?.({ x: actor.x, ground: actor.ground, scale: actor.place.scale }, toy, () => 0.5) ?? 1;
  const routine = routineFor(whole, value);
  const target = routine.target?.(value, toy) ?? toy;
  let hits = 0;
  let t = 0;
  actor.perform(routine, { toy, target, value, onHit: () => (hits += 1), sound: (name, options) => {
      expect(options?.step ?? 0).toBeGreaterThanOrEqual(0);
      sound?.(name, t);
    }, ...(lead ? { lead: () => lead(t) } : {}), toss: () => () => undefined, lens() {}, tell, touch: part => (part === "reel" ? { x: at.x + side * 44 * actor.place.scale, y: at.ground - 107 * actor.place.scale } : (touch?.(part) ?? (toy.touch && petSpotOf(toy.touch, toy, part)))) }, target.x >= at.x ? 1 : -1);
  for (; actor.show && t < 40; t += DT) {
    actor.update(DT, world);
    if (actor.show) each(actor, t, routine);
    // 끼어든 안무는 상대가 마칠 때까지 이어진다.
    if (value === JOINED && t > 8) actor.show?.finish();
  }
  return { hits, seconds: t };
};

/** 먹거나 입을 맞추느라 손이 얼굴에 가는 안무 */
const FACE_TOUCHING = ["fair/snack", "market/bun", "spa/egg", "village/mailbox", "falls/berryA", "falls/berryB"];
/** 팔이 이보다 오래 얼굴을 가리거나 막대로 접혀 있으면 눈에 띈다 */
const LONGEST_FAULT = 0.34;

describe.each(CASES.map(each => [`${each.venue}/${each.id}`, each] as const))("%s 안무", (_, each) => {
  const { venue, id, routine } = each;

  it("그 장소에 있는 놀 것이고, 손이 닿는 때가 안무 안에 있다", () => {
    expect(OUTDOORS[venue].toys.map(toy => toy.id)).toContain(id);
    expect(routine.hit).toBeGreaterThan(0);
    expect(routine.hit).toBeLessThan(routine.seconds);
  });

  // 값이 많은 안무는 한데 돌리면 느린 CI에서 시간 제한을 넘는다.
  const values = valuesOf(each).map(value => [value === undefined ? "" : ` (값 ${value})`, value] as const);
  const stances = ([[1, 173], [-1, 173], [1, HEIGHT_RANGE.min], [-1, HEIGHT_RANGE.max]] as const).flatMap(stance => values.map(value => [...stance, ...value] as const));

  it.each(stances)("놀 것이 %i쪽에 있고 키가 %icm여도 손이 튀거나 발이 미끄러지지 않고, 효과는 한 번만 난다%s", (side, height, _, value) => {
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
  });

  it.each(values)("팔이 얼굴을 가리거나 막대로 접히거나 늘어진 채로 머물지 않는다%s", (_, value) => {
    const figure = figureOf(sanitizeCharacter(undefined));
    const held: Record<string, number> = {};
    perform(each, 1, 165, actor => {
      for (const isRight of [false, true]) {
        const fault = armFaultOf({ armOf, armPlacer, frontArmsOf, warpOf }, figure, actor.pose, actor.place, isRight);
        if (!fault || (fault === "cover" && FACE_TOUCHING.includes(`${venue}/${id}`))) continue;
        const key = `${isRight ? "오른팔" : "왼팔"} ${fault}`;
        held[key] = (held[key] ?? 0) + DT;
      }
    }, { value });
    expect(Object.entries(held).filter(([, seconds]) => seconds > LONGEST_FAULT)).toEqual([]);
  });
});

type TPoint = readonly [x: number, y: number];
/**
 * 손이 닿아 있어야 하는 때와 점. 점은 놀 것의 가운데에서 잰 장소 좌표이고, 선 쪽에 따라 다르면 놀 것이 있는 쪽(side)을 받는다.
 * within은 손바닥이 떨어져도 되는 거리다. isTall은 가장 작은 키로는 닿지 않는 데라 빼고 재는 것이다
 */
const TOUCHES: { venue: TOutdoorId; id: string; value?: number; at?: number; point: TPoint | ((side: -1 | 1) => TPoint); within: number; isTall?: boolean }[] = [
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
  ...WISH_SPOTS.map((point, value) => ({ venue: "blossom" as const, id: "wish", value, point, within: 6 })),
  ...LOCK_SPOTS.map((point, value) => ({ venue: "lookout" as const, id: "lock", value, point, within: 6 })),
  { venue: "village", id: "mailbox", at: 1.6, point: [3, SLOT_Y], within: 7 },
  { venue: "village", id: "mailbox", at: 2.7, point: [flagTipAt(1).x, flagTipAt(1).y], within: 5 },
  { venue: "river", id: "kite", at: 0.5, point: [REEL_AT.x, REEL_AT.y], within: 4 },
  { venue: "camp", id: "guitar", at: 0.53, point: [-2, -2 - GUITAR.hole - GUITAR_GRIP], within: 5 },
  { venue: "lake", id: "skip", at: 0.46, point: [3, -24], within: 5 },
  { venue: "blossom", id: "petals", at: 0.48, point: side => [-side * 4, -27], within: 6 },
  { venue: "river", id: "bubbles", at: 0.46, point: side => [12 - side, -22], within: 6 },
  { venue: "spa", id: "bucket", at: 0.46, point: side => [8 - side * 8, -27], within: 6 },
  { venue: "market", id: "photo", at: 3.66, point: side => [side * 10, -62], within: 6 },
  ...[0, 1].map(value => ({ venue: "market" as const, id: "claw", value, point: [CLAW_PARTS.button.x, CLAW_PARTS.button.y - 1] as const, within: 6 })),
  { venue: "market", id: "claw", value: 1, at: 1, point: [CLAW_PARTS.stick.x, CLAW_PARTS.stick.y - 2], within: 8 },
  { venue: "market", id: "bun", at: 0.52, point: [-30, -109], within: 6, isTall: true },
  { venue: "river", id: "ramen", at: 0.46, point: [2, -62], within: 6 },
  { venue: "fair", id: "snack", at: 0.44, point: side => [-side * 30, -78], within: 6 },
  { venue: "harbor", id: "stall", at: 0.54, point: [-36, -104], within: 11 },
  ...BOUQUET_BUCKETS.map((x, value) => ({ venue: "market" as const, id: "bouquet", value, point: [x, 4 - BOUQUET_STEM] as const, within: 6 })),
  { venue: "snow", id: "ball", at: 0.52, point: side => [-side * 11, -15], within: 6 },
  { venue: "fair", id: "balloon", at: 0.5, point: side => [-side * 3, -84], within: 6 },
  { venue: "forest", id: "mushroom", point: side => [-side * 64, -58], within: 12 },
  ...FLOWER_PICKS.map(({ x, y, roll }, value) => ({ venue: "park" as const, id: "flowers", value, at: 0.8, point: [x - 320, y - 700 - 25 * bloomScale(roll)] as const, within: 9 })),
  ...SUNFLOWER_PICKS.map(({ x, y, roll }, value) => ({ venue: "farm" as const, id: "sunflowers", value, point: (side: -1 | 1) => [x - 330 - side * 13 * sunflowerScale(roll), y - 716 + 5 - 106 * sunflowerScale(roll)] as const, within: 9, isTall: true })),
  ...(["lake", "harbor"] as const).map(venue => ({ venue, id: "fish", at: 0.55, point: (side: -1 | 1) => [-side * (ROD_APART + RACK.x), RACK.y] as const, within: 6 })),
];

describe("손이 물건에 닿는다", () => {
  it.each(TOUCHES.map(each => [`${each.venue}/${each.id}${each.value === undefined ? "" : ` ${each.value}`}`, each] as const))("%s", (_, { venue, id, value, at, point, within, isTall }) => {
    const found = CASES.find(each => each.venue === venue && each.id === id)!;
    const toy = OUTDOORS[venue].toys.find(each => each.id === id)!;
    const far: string[] = [];
    for (const height of [...(isTall ? [] : [HEIGHT_RANGE.min]), 173, HEIGHT_RANGE.max])
      for (const side of [-1, 1] as const) {
        let nearest = Infinity;
        perform(found, side, height, (actor, t, routine) => {
          if (Math.abs(t - (at ?? routine.hit)) > 0.05) return;
          const [x, y] = typeof point === "function" ? point(actor.x < (routine.target?.(value ?? 1, toy) ?? toy).x ? 1 : -1) : point;
          for (const isRight of [false, true]) {
            const palm = palmOf(actor.pose, isRight);
            const spot = toStage(actor.place, palm.x, palm.y);
            nearest = Math.min(nearest, Math.hypot(spot.x - toy.x - x, spot.y - toy.ground - y));
          }
        }, { value });
        if (!(nearest <= within)) far.push(`${height}cm ${side > 0 ? "왼쪽" : "오른쪽"}에서 ${nearest.toFixed(1)}`);
      }
    expect(far).toEqual([]);
  });
});

interface IHands {
  near: IPoint;
  far: IPoint;
  toy: { x: number; ground: number };
  /** 그때 안무가 놀 것에 넘긴 값 */
  told: Readonly<Record<string, number>>;
  heart?: IPoint;
  side: -1 | 1;
}

/** 점을 축에서 angle만큼(화면에서 시계 방향) 돌린 자리 */
const spun = ({ x, y }: IPoint, angle: number): IPoint => ({ x: x * Math.cos(angle) - y * Math.sin(angle), y: x * Math.sin(angle) + y * Math.cos(angle) });
const from = (toy: IHands["toy"], x: number, y: number): IPoint => ({ x: toy.x + x, y: toy.ground + y });
const gapOf = (a: IPoint, b: IPoint) => Math.hypot(a.x - b.x, a.y - b.y);

const leverOf = ({ toy, told }: IHands) => {
  const pivot = from(toy, SWITCH.x, -SWITCH.pivot);
  return [pivot, { x: pivot.x - SWITCH.arm * Math.sin(told.lever!), y: pivot.y - SWITCH.arm * Math.cos(told.lever!) }] as const;
};
const lanternBase = ({ toy, told }: IHands) => from(toy, 22 - 27 * Math.sin(told.swing!), -112 + 27 * Math.cos(told.swing!));
const tubeOf = ({ toy, told }: IHands) =>
  [-48, -18].map(x => {
    const at = spun({ x, y: 12 }, told.aim!);
    return from(toy, SCOPE.pivot.x + at.x, SCOPE.pivot.y + at.y);
  }) as [IPoint, IPoint];

/** 장치를 움직이는 동안 손이 그 장치에서 떨어진 거리(장소 좌표). 두 손으로 다루면 둘 다 잰다 */
const HOLDS: { venue: TOutdoorId; id: string; value: number; from: number; to: number; within: number; gaps: (hands: IHands, height: number) => number[] }[] = [
  {
    venue: "farm", id: "windmill", value: 1, from: 0.66, to: 1.3, within: 7,
    gaps({ near, far, toy, told }) {
      const at = (along: number, wide: number) => from(toy, along * Math.sin(told.blade!) - wide * Math.cos(told.blade!), -WINDMILL_HUB + along * Math.cos(told.blade!) + wide * Math.sin(told.blade!));
      return [near, far].map(hand => apart(hand, at(148, 0), at(148, 38)));
    },
  },
  { venue: "harbor", id: "light", value: 1, from: 0.64, to: 1.45, within: 6, gaps: hands => [hands.near, hands.far].map(hand => apart(hand, ...leverOf(hands))) },
  { venue: "harbor", id: "light", value: 0, from: 0.54, to: 1.1, within: 5, gaps: hands => [gapOf(hands.near, leverOf(hands)[1])] },
  { venue: "camp", id: "lantern", value: 1, from: 0.56, to: 1.2, within: 10, gaps: (hands, height) => [hands.near, ...(height > 150 ? [hands.far] : [])].map(hand => gapOf(hand, lanternBase(hands))) },
  { venue: "camp", id: "lantern", value: 0, from: 0.5, to: 1.4, within: 4, gaps: hands => [gapOf(hands.near, lanternBase(hands))] },
  { venue: "lookout", id: "scope", value: 1, from: 0.7, to: 2.1, within: 5, gaps: hands => [hands.near, hands.far].map(hand => apart(hand, ...tubeOf(hands))) },
  { venue: "lookout", id: "bell", value: 1, from: 0.6, to: 1.32, within: 4, gaps: ({ near, toy, heart }) => [apart(near, from(toy, 0, -150 + BELL_CORD.top), heart!)] },
  { venue: "lookout", id: "bell", value: 1, from: 0.56, to: 0.6, within: 6, gaps: ({ far, toy }) => [gapOf(far, from(toy, 0, -150 + BELL_CORD.heart))] },
  { venue: "blossom", id: "tree", value: 1, from: 0.56, to: 1.55, within: 5, gaps: ({ near, far, toy, told, side }) => [near, far].map(hand => Math.abs(hand.x - (toy.x - side * 14 + told.lean! * (toy.ground - hand.y)))) },
];

const HEIGHTS = [HEIGHT_RANGE.min, 161, 173, HEIGHT_RANGE.max];
const palmAt = (actor: ReturnType<typeof createActor>, isRight: boolean) => {
  const palm = palmOf(actor.pose, isRight);
  return toStage(actor.place, palm.x, palm.y);
};
const caseOf = (venue: TOutdoorId, id: string) => CASES.find(each => each.venue === venue && each.id === id)!;

describe("움직이는 장치에서 손이 떨어지지 않는다", () => {
  it.each(HOLDS.map(each => [`${each.venue}/${each.id} ${each.value} ${each.from}초부터`, each] as const))("%s", (_, { venue, id, value, from, to, within, gaps }) => {
    const toy = OUTDOORS[venue].toys.find(each => each.id === id)!;
    const away: string[] = [];
    let count = 0;
    for (const height of HEIGHTS)
      for (const side of [-1, 1] as const) {
        let told: TTold = {};
        perform(caseOf(venue, id), side, height, (actor, t) => {
          if (t < from || t > to) return;
          count += 1;
          const faces = actor.x < toy.x + (ROUTINES[venue]![id]!.stand?.at?.(value) ?? 0) ? 1 : -1;
          const heart = typeof told.heart === "function" ? told.heart() : undefined;
          const far = gaps({ near: palmAt(actor, faces > 0), far: palmAt(actor, faces < 0), toy, told: told as Record<string, number>, heart, side: faces }, height);
          if (!(Math.max(...far) <= within)) away.push(`${height}cm ${side} ${t.toFixed(2)}초 ${far.map(each => each.toFixed(1))}`);
        }, { value, tell: next => (told = next) });
      }
    expect(count).toBeGreaterThan(0);
    expect(away).toEqual([]);
  });
});

describe("소리가 손짓을 따라간다", () => {
  const LEAD = 2.37;
  const spread = ([a, b]: readonly [IPoint, IPoint]) => Math.abs(a.x - b.x);
  const stagger = ([a, b]: readonly [IPoint, IPoint]) => Math.abs(a.y - b.y);
  it.each([
    ["눈덩이를 굴리고 터는 손", { venue: "snow", id: "ball", sound: "tap", from: 1.2, within: 0.1, count: 2, apart: spread }],
    ["모래성을 무너뜨리고 터는 손", { venue: "beach", id: "castle", value: 0, sound: "tap", from: 1.2, within: 0.08, count: 2, apart: stagger }],
    ["모래를 모으고 터는 손", { venue: "beach", id: "castle", value: 1, sound: "tap", from: 1.9, within: 0.08, count: 2, apart: stagger }],
    ["노래하며 상대의 박자에 치는 손뼉", { venue: "camp", id: "guitar", value: JOINED, sound: "clap", from: 0.8, to: 7.9, within: 0.3, count: 6, apart: spread }],
    ["연주가 끝나고 치는 손뼉", { venue: "camp", id: "guitar", value: JOINED, sound: "clap", from: 8, within: 0.12, count: 5, apart: spread }],
  ] as const)("%s", (_, each) => {
    const { venue, id, sound, from, within, count, apart: apartOf } = each;
    const heard: number[] = [];
    const gaps: { t: number; gap: number }[] = [];
    perform(caseOf(venue, id), 1, 173, (actor, t) => void gaps.push({ t, gap: apartOf([palmOf(actor.pose, false), palmOf(actor.pose, true)]) }), {
      value: "value" in each ? each.value : undefined,
      lead: t => t + LEAD,
      sound: (name, at) => void (name === sound && at > from && at < ("to" in each ? each.to : 99) && heard.push(at)),
    });
    expect(heard).toHaveLength(count);
    for (const at of heard) {
      const closest = gaps.filter(({ t }) => Math.abs(t - at) < within).reduce((best, next) => (next.gap < best.gap ? next : best));
      expect(Math.abs(closest.t - at)).toBeLessThan(0.05);
    }
  });

  it("연줄은 당기기 시작할 때마다 소리가 난다", () => {
    let pull = 0;
    const pulls: number[] = [];
    const heard: number[] = [];
    perform(caseOf("river", "kite"), 1, 173, () => void pulls.push(pull), { value: 1, tell: told => (pull = told.pull as number), sound: (name, at) => void (name === "whisk" && at > 2 && heard.push(Math.round(at / DT))) });
    expect(heard).toHaveLength(12);
    for (const at of heard) {
      expect(pulls[at + 7]! - pulls[at]!).toBeGreaterThan(0.25);
      expect(pulls[at]! - pulls[at - 3]!).toBeLessThan(0.1);
    }
  });
});

describe("손에 든 도구", () => {
  /** 쥔 손에서 물건의 위아래로 down(장소 좌표)만큼 떨어진 점 */
  const heldAt = (actor: ReturnType<typeof createActor>, name: string, down: number) => {
    const held = actor.show!.shown.held.find(each => each.art.name === `prop-${name}`);
    if (!held) return undefined;
    const palm = palmOf(actor.pose, held.isRight);
    const slid = spun({ x: held.x * (held.isRight ? -1 : 1), y: held.y }, palm.angle);
    const at = spun({ x: 0, y: down / actor.place.scale }, held.angle);
    return toStage(actor.place, palm.x + slid.x + at.x, palm.y + slid.y + at.y);
  };

  it("망치는 들어 올려서 칠 때까지 두 손이 자루에 있고, 머리가 판을 친다", () => {
    const toy = OUTDOORS.fair.toys.find(({ id }) => id === "striker")!;
    const away: string[] = [];
    for (const height of HEIGHTS)
      perform(caseOf("fair", "striker"), 1, height, (actor, t, routine) => {
        if (t < 0.55 || t > routine.hit + 0.35) return;
        const [end, head] = [heldAt(actor, "mallet", 0)!, heldAt(actor, "mallet", MALLET_GRIP.end)!];
        const far = apart(palmAt(actor, false), end, head);
        if (!(far <= 6)) away.push(`${height}cm ${t.toFixed(2)}초 ${far.toFixed(1)}`);
        if (Math.abs(t - routine.hit) < 0.02) {
          const missed = gapOf(head, from(toy, STRIKER_PAD.x, STRIKER_PAD.y - MALLET.head - 4));
          if (!(missed <= 9)) away.push(`${height}cm 판에서 ${missed.toFixed(1)}`);
        }
      }, { value: 75 });
    expect(away).toEqual([]);
  });

  it.each(([-1, 1] as const).flatMap(side => HEIGHTS.map(height => [side, height] as const)))("%i쪽의 기타는 키가 %icm여도 코드를 옮길 때 몸에서 움직이지 않고, 줄을 치는 손이 울림구멍을 지난다", (side, height) => {
    const holes: IPoint[] = [];
    let farthest = 0;
    perform(caseOf("camp", "guitar"), side, height, (actor, t, { loop }) => {
      if (t < loop!.from || t > loop!.to) return;
      const hole = heldAt(actor, "guitar", GUITAR_GRIP)!;
      holes.push({ x: (hole.x - actor.x) / actor.place.scale, y: (hole.y - actor.ground) / actor.place.scale });
      farthest = Math.max(farthest, gapOf(palmAt(actor, false), hole));
    });
    const [xs, ys] = [holes.map(({ x }) => x), holes.map(({ y }) => y)];
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(22);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(14);
    expect(farthest).toBeLessThan(13);
  });

  it("망원경을 볼 때 눈이 접안경 앞에 온다", () => {
    const toy = OUTDOORS.lookout.toys.find(({ id }) => id === "scope")!;
    const figure = figureOf({ hair: ["bang", "#3a312b"], top: ["tee", "#ffffff"], bottom: ["jeans", "#5b6b8c"] });
    const away: string[] = [];
    for (const height of HEIGHTS) {
      let aim = 0;
      perform(caseOf("lookout", "scope"), 1, height, (actor, t) => {
        if (t < 1 || t > 2.1) return;
        const eye = { x: 0, y: 0 };
        warpOf("eye-line", figure, actor.pose, actor.place)(109, 38.5, eye);
        const at = spun(SCOPE.eye, aim);
        const end = from(toy, SCOPE.pivot.x + at.x, SCOPE.pivot.y + at.y);
        if (!(Math.abs(eye.y - end.y) <= 5 && end.x - eye.x > -4 && end.x - eye.x < 12)) away.push(`${height}cm ${t.toFixed(2)}초 ${(end.x - eye.x).toFixed(1)}, ${(eye.y - end.y).toFixed(1)}`);
      }, { value: 1, tell: told => (aim = told.aim as number) });
    }
    expect(away).toEqual([]);
  });
});

const PETTING = CASES.filter(({ venue, id }) => OUTDOORS[venue].toys.find(toy => toy.id === id)!.kind === "pet");
/** 머리와 등을 이은 선에서 손이 이보다 멀면 허공이다(장소 좌표). 양은 턱 밑을, 고양이는 볼을, 펭귄은 옆머리를, 카피바라는 콧등을 만져서 머리가 큰 만큼 더 멀다 */
const TOUCHING: Record<string, number> = { frog: 6, rabbit: 5, gull: 5, penguin: 14, cat: 16, sheepA: 23, sheepB: 23, capybara: 23 };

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

describe("쓰다듬는 손바닥이 지나는 길", () => {
  /** 닿아 있는 동안 손바닥이 놀 것에서 벗어난 거리. 위가 +다 */
  const palmsOf = (id: string, side: 1 | -1, height: number) => {
    const each = PETTING.find(one => one.id === id)!;
    const toy = OUTDOORS[each.venue].toys.find(one => one.id === id)!;
    const palms: IPoint[] = [];
    perform(each, side, height, (actor, t) => {
      if (t < each.routine.hit + 0.15 || t > each.routine.again!.to) return;
      const palm = palmOf(actor.pose, side > 0);
      const at = toStage(actor.place, palm.x, palm.y);
      palms.push({ x: at.x - toy.x, y: toy.ground - at.y });
    });
    expect(palms.length).toBeGreaterThan(100);
    return palms;
  };
  const heights = [HEIGHT_RANGE.min, 165, HEIGHT_RANGE.max];

  it.each(heights)("키가 %icm일 때 펭귄의 눈을 가리지 않는다", height => {
    for (const side of [1, -1] as const)
      for (const { x, y } of palmsOf("penguin", side, height)) expect(Math.hypot(x + side * 4.3, y - 44)).toBeGreaterThan(4.5);
  });

  it.each(heights)("키가 %icm일 때 엉덩이 쪽에서 양의 등을 쓸면 털에서 뜨지 않는다", height => {
    // 몸통은 가운데가 (-4, 26)이고 반지름이 21과 14인 타원이다. 털이 부푼 만큼과 손을 들어 돌아오는 만큼만 봐준다.
    for (const { x, y } of palmsOf("sheepA", 1, height)) expect(Math.hypot((x + 4) / 21, (y - 26) / 14)).toBeLessThan(1.35);
  });
});

it("그림판의 가운데와 바닥은 캐릭터가 선 자리다", () => {
  perform(CASES[0]!, 1, 173, actor => {
    const at = toStage({ ...actor.place, x: actor.place.x, angle: 0 }, CX, GROUND);
    expect(Math.abs(at.x - actor.x)).toBeLessThan(20);
  });
});
