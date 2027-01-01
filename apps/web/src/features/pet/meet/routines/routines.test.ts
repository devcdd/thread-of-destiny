import { describe, expect, it } from "vitest";
import { createActor, type IWorld } from "@/features/pet/actor";
import { CX, GROUND } from "@/features/pet/body.js";
import { palmOf, toStage } from "@/features/pet/rig";
import { FOOT } from "@/features/pet/routine";
import { HEIGHT_RANGE, statureOf } from "@/features/pet/stature";
import { OUTDOORS } from "@/features/pet/meet/venuePlans";
import { fitTo, scaleAt, type TOutdoorId } from "@/features/pet/meet/venues";
import { ROUTINES } from "./index";

const DT = 1 / 60;
/** 그림판에서 한 프레임에 손이 이보다 멀리 가면 팔이 튄 것이다. 가장 빠른 던지기가 이 안에 든다 */
const FASTEST = 26;

const CASES = Object.entries(ROUTINES).flatMap(([venue, routines]) => Object.entries(routines).map(([id, routine]) => ({ venue: venue as TOutdoorId, id, routine })));

/** 무대 없이 캐릭터 하나만 세워 안무를 처음부터 끝까지 돌린다 */
const perform = ({ venue: venueId, id, routine }: (typeof CASES)[number], side: -1 | 1, height: number, each: (actor: ReturnType<typeof createActor>, t: number) => void) => {
  const venue = OUTDOORS[venueId];
  const toy = venue.toys.find(each => each.id === id)!;
  const stature = statureOf(height);
  const out = routine.stand ? routine.stand.out * scaleAt(venue, toy.ground) * stature : Math.min(toy.reach, 90);
  const at = fitTo(venue, toy.x - side * out, toy.ground + (routine.stand?.front ?? 0));
  const world: IWorld = { ...venue.floor, top: 0, scaleAt: ground => scaleAt(venue, ground), emit() {}, say() {}, haptic() {}, spots: [], hasMusic: false, random: () => 0.5 };
  const actor = createActor(at);
  actor.setStature(stature);
  for (let i = 0; i < 30; i += 1) actor.update(DT, world);
  const value = routine.roll?.({ x: actor.x, ground: actor.ground, scale: actor.place.scale }, toy, () => 0.5) ?? 1;
  let hits = 0;
  actor.perform(routine, { toy, target: routine.target?.(value, toy) ?? toy, value, onHit: () => (hits += 1), sound() {}, toss: () => () => undefined, lens() {} }, side);
  let t = 0;
  for (; actor.show && t < 40; t += DT) {
    actor.update(DT, world);
    if (actor.show) each(actor, t);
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
    let last: { x: number; y: number }[] | undefined;
    const jumps: string[] = [];
    const slips: string[] = [];
    let planted: { x: number; y: number }[] | undefined;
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
        const at = toStage(actor.place, rest.x + leg.x, rest.y + leg.y);
        return { x: at.x - moved.x * actor.place.scale, y: at.y - moved.y * actor.place.scale };
      });
      if (t > 0.3) {
        planted ??= now;
        now.forEach((foot, i) => {
          const slip = Math.hypot(foot.x - planted![i]!.x, foot.y - planted![i]!.y) / actor.place.scale;
          if (!(slip < 1.5)) slips.push(`${t.toFixed(2)}초 ${i ? "오른발" : "왼발"} ${slip.toFixed(1)}`);
        });
      }
    });
    expect(jumps).toEqual([]);
    expect(slips).toEqual([]);
    expect(hits).toBe(1);
  });
});

it("그림판의 가운데와 바닥은 캐릭터가 선 자리다", () => {
  perform(CASES[0]!, 1, 173, actor => {
    const at = toStage({ ...actor.place, x: actor.place.x, angle: 0 }, CX, GROUND);
    expect(Math.abs(at.x - actor.x)).toBeLessThan(20);
  });
});
