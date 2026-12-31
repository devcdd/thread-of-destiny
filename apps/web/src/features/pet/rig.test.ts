import { describe, expect, it } from "vitest";
import { armTo, figureOf, liftsOf, restPose, toRest, toStage, warpOf, type IPlace, type IPose } from "./rig";
import * as parts from "./parts.js";
import type { ICharacterSpec } from "./parts.js";

/** 그림판 좌표를 그대로 돌려주는 자리 */
const FLAT: IPlace = { anchorX: 0, anchorY: 0, x: 0, y: 0, angle: 0, scale: 1, stretchX: 1, stretchY: 1 };
const moved = (part: string, spec: ICharacterSpec, pose: Partial<IPose>, x: number, y: number) => {
  const out = { x: 0, y: 0 };
  warpOf(part, figureOf(spec), { ...restPose(), ...pose }, FLAT)(x, y, out);
  return out;
};

const SPEC: ICharacterSpec = { hair: ["bang", "#3a312b"], back: ["long", "#3a312b"], top: ["tee", "#ffffff"], bottom: ["jeans", "#5b6b8c"] };

describe("rig", () => {
  it("화면 좌표를 그림판 좌표로 되돌린다", () => {
    const place: IPlace = { anchorX: 100, anchorY: 211, x: 180, y: 290, angle: 0.7, scale: 0.83, stretchX: 1.1, stretchY: 0.9 };
    const { x, y } = toStage(place, 62, 88);
    const rest = toRest(place, x, y);
    expect(rest.x).toBeCloseTo(62);
    expect(rest.y).toBeCloseTo(88);
  });

  it("고를 수 있는 머리, 모자, 옷, 소품을 모두 부위 이름이 붙은 선으로 읽는다", () => {
    const specs: ICharacterSpec[] = [
      ...Object.keys(parts.HAIR_FRONT).map(name => ({ ...SPEC, hair: [name, "#3a312b"] as ICharacterSpec["hair"] })),
      ...Object.keys(parts.HAIR_BACK).map(name => ({ ...SPEC, back: [name, "#3a312b"] as ICharacterSpec["back"] })),
      ...Object.keys(parts.HAT).map(name => ({ ...SPEC, hat: [name, "#f6cf5f"] as ICharacterSpec["hat"] })),
      ...Object.keys(parts.TOP).map(name => ({ ...SPEC, top: [name, "#a9c8ef", "#ffffff"] as ICharacterSpec["top"] })),
      ...Object.keys(parts.BOTTOM).map(name => ({ ...SPEC, bottom: [name, "#5b6b8c"] as ICharacterSpec["bottom"] })),
      ...Object.keys(parts.HELD).map(name => ({ ...SPEC, left: [name, "#e8695a"] as ICharacterSpec["left"], right: [name, "#e8695a"] as ICharacterSpec["right"] })),
    ];
    for (const spec of specs) {
      const { groups } = figureOf(spec);
      expect(groups.filter(group => !group.part), JSON.stringify(spec)).toEqual([]);
      for (const part of ["head", "torso", "arm-l", "arm-r", "leg-l", "leg-r", "eye", "mouth"]) expect(groups.map(group => group.part), JSON.stringify(spec)).toContain(part);
      expect(groups.flatMap(group => group.inks).every(ink => ink.points.every(Number.isFinite))).toBe(true);
    }
  });

  it("키 큰 모자와 위로 묶은 머리까지 더해 머리의 맨 위를 잰다", () => {
    const crown = (extra: Partial<ICharacterSpec>) => figureOf({ ...SPEC, ...extra }).crown;
    expect(crown({})).toBeGreaterThan(6);
    expect(crown({ hat: ["bunny", "#f6cf5f"] })).toBeLessThan(-20);
    expect(crown({ hat: ["party", "#f6cf5f"] })).toBeLessThan(-20);
    expect(crown({ back: ["topbun", "#3a312b"] })).toBeLessThan(-10);
  });

  it("양갈래와 챙 넓은 모자처럼 옆으로 퍼진 머리는 옆으로 나간 거리가 길게 나온다", () => {
    const reach = (extra: Partial<ICharacterSpec>) => figureOf({ ...SPEC, back: undefined, ...extra }).headReach;
    expect(reach({ back: ["twintail", "#3a312b"] })).toBeGreaterThan(reach({}) + 20);
    expect(reach({ hat: ["straw", "#f6cf5f"] })).toBeGreaterThan(reach({}) + 10);
    expect(reach({ hat: ["cap", "#f6cf5f"] })).toBeCloseTo(reach({}), 0);
  });

  it("뒷머리가 없으면 목덜미가 보이는 앞머리만 뒷머리를 그리고, 뒷머리를 고르면 그것만 그린다", () => {
    const backOf = (hair: string, back?: string) =>
      figureOf({ ...SPEC, hair: [hair, "#3a312b"], back: back ? [back, "#3a312b"] : undefined }).hairBack.map(ink => ink.points.join());
    for (const name of ["wolf", "mullet", "leaf", "longhair"]) {
      expect(backOf(name), name).toHaveLength(1);
      expect(backOf(name, "bob"), name).toEqual(backOf("bowl", "bob"));
    }
    expect(backOf("bowl")).toEqual([]);
  });

  it("덮는 모자를 쓰면 머릿결과 묶은 머리가 모자 밖으로 나오지 않는다", () => {
    for (const hat of parts.COVERING_HATS) {
      for (const back of Object.keys(parts.HAIR_BACK)) {
        const { groups } = figureOf({ ...SPEC, back: [back, "#3a312b"], hat: [hat, "#f6cf5f"] });
        expect(groups.map(group => group.part)).not.toContain("hair-line");
      }
      expect(figureOf({ ...SPEC, back: ["buns", "#3a312b"], hat: [hat, "#f6cf5f"] }).hairBack).toEqual([]);
    }
  });

  it("팔을 높이 들면 어느 상의든 소매를 둥글게 닫은 팔로 바꾸고, 모양 그대로 어깨에서 돌린다", () => {
    for (const name of Object.keys(parts.TOP)) {
      const spec: ICharacterSpec = { ...SPEC, top: [name, "#a9c8ef", "#ffffff"] };
      const figure = figureOf(spec);
      for (const angle of [0.9, 1.35, 1.9]) {
        const pose = { armL: angle, armR: angle };
        const lifts = liftsOf(figure, { ...restPose(), ...pose });
        expect([...lifts.keys()], name).toEqual(["arm-l", "arm-r"]);
        for (const [part, { arm, isInFront }] of lifts) {
          expect(isInFront, `${name} ${angle}`).toBe(angle > 1.15);
          const open = figure.groups.filter(group => group.part === part).flatMap(group => group.inks).findLast(ink => ink.fill && !ink.ops.includes(2))!;
          const [topX, topY] = [open.points[0]!, open.points[1]!];
          const [pitX, pitY] = [open.points.at(-2)!, open.points.at(-1)!];
          expect(arm.inks.some(ink => ink.ops.includes(2) && ink.points[0] === topX && ink.points.length === open.points.length + 6), `${name} ${part}`).toBe(true);
          const top = moved(arm.part, spec, pose, topX, topY);
          const pit = moved(arm.part, spec, pose, pitX, pitY);
          expect(Math.hypot(top.x - pit.x, top.y - pit.y), `${name} ${part} ${angle} 소매 폭`).toBeCloseTo(Math.hypot(topX - pitX, topY - pitY), 3);
          expect(Math.hypot((top.x + pit.x - topX - pitX) / 2, (top.y + pit.y - topY - pitY) / 2), `${name} ${part} ${angle} 어깨`).toBeLessThan(15);
        }
      }
      expect(liftsOf(figure, { ...restPose(), armL: 0.7, armR: 0.7 }).size, name).toBe(0);
    }
    expect(liftsOf(figureOf({ ...SPEC, both: [Object.keys(parts.FRONT)[0]!, "#e8695a"] }), { ...restPose(), armL: 1.4, armR: 1.4 }).size).toBe(0);
  });

  it("팔꿈치를 굽혀 손을 흔들면 팔을 얼굴 뒤에 그리고, 손이 제 크기로 머리 옆에 나온다", () => {
    const fist = { x: 57.5, y: 163.5 };
    for (const name of Object.keys(parts.TOP)) {
      const spec: ICharacterSpec = { ...SPEC, top: [name, "#a9c8ef", "#ffffff"] };
      const figure = figureOf(spec);
      for (const fold of [0.68, 0.98, 1.28]) {
        const pose = { armR: 0.84, reachR: 2, foldR: fold };
        const lifts = liftsOf(figure, { ...restPose(), ...pose });
        expect([...lifts].map(([part, { isInFront }]) => [part, isInFront]), name).toEqual([["arm-r", false]]);
        const hand = moved("lift-r", spec, pose, 200 - fist.x, fist.y);
        const tip = moved("lift-r", spec, pose, 200 - fist.x + 3, fist.y + 4);
        const cheek = Math.max(...Array.from({ length: figure.head!.points.length / 2 }, (_, i) => (Math.abs(figure.head!.points[i * 2 + 1]! - hand.y) < 6 ? figure.head!.points[i * 2]! : 0)));
        expect(hand.x, `${name} ${fold} 볼 바깥`).toBeGreaterThan(cheek + 6);
        expect(hand.y, `${name} ${fold} 어깨 위`).toBeLessThan(135);
        expect(Math.hypot(tip.x - hand.x, tip.y - hand.y), `${name} ${fold} 손 크기`).toBeCloseTo(5, 1);
      }
    }
  });

  it("두 손으로 든 물건은 손을 흔들어도 소매 끝, 주먹과 같이 움직인다", () => {
    const [handX, handY] = parts.FRONT_HAND as [number, number];
    for (const name of Object.keys(parts.FRONT)) {
      const spec: ICharacterSpec = { ...SPEC, both: [name, "#e8695a"] };
      for (const pose of [
        { armR: 1.35, reachR: 1.5 },
        { armL: 1.3, armR: 1.3, reachL: 1.42, reachR: 1.42 },
      ]) {
        for (const [part, x] of [
          ["arm-l", handX],
          ["arm-r", 200 - handX],
        ] as const) {
          const sleeve = moved(part, spec, pose, x, handY);
          const fist = moved("front", spec, pose, x, handY);
          expect(fist.y, `${name} ${part}`).toBeLessThan(handY - 1);
          expect(Math.hypot(sleeve.x - fist.x, sleeve.y - fist.y), `${name} ${part}`).toBeLessThan(0.01);
        }
      }
    }
  });

  it("팔을 들어도 손에 든 물건은 주먹에 붙은 채 거의 세워져 있다", () => {
    const [handX, handY] = parts.HOLD_HAND;
    for (const name of Object.keys(parts.HELD)) {
      const spec: ICharacterSpec = { ...SPEC, left: [name, "#e8695a"], right: [name, "#e8695a"] };
      for (const angle of [-0.12, 0.3, 0.6]) {
        const pose = { armL: angle, armR: angle, reachL: 1.15, reachR: 1.15 };
        for (const [arm, held, x] of [
          ["arm-l", "held-l", handX],
          ["arm-r", "held-r", 200 - handX],
        ] as const) {
          const sleeve = moved(arm, spec, pose, x, handY);
          const fist = moved(held, spec, pose, x, handY);
          const top = moved(held, spec, pose, x, handY - 40);
          expect(Math.hypot(sleeve.x - fist.x, sleeve.y - fist.y), `${name} ${held} ${angle} 주먹`).toBeLessThan(0.01);
          expect(Math.abs(Math.atan2(top.x - fist.x, fist.y - top.y)), `${name} ${held} ${angle} 기울기`).toBeLessThan(0.12);
        }
      }
    }
  });

  it("armTo로 구한 각도와 길이로 팔을 뻗으면 주먹이 그 자리에 간다", () => {
    for (const [isRight, x, y, bend] of [
      [false, 30, 110, 0],
      [true, 172, 150, 0],
      [false, 44, 182, 0],
      [true, 166, 92, 5],
      [false, 20, 128, -4],
    ] as const) {
      const hand = armTo(isRight, x, y, bend, 2);
      const pose = isRight ? { armR: hand.angle, reachR: hand.reach, bend } : { armL: hand.angle, reachL: hand.reach, bend };
      const fist = moved(isRight ? "arm-r" : "arm-l", SPEC, pose, isRight ? 142.5 : 57.5, 163.5);
      expect(Math.hypot(fist.x - x, fist.y - y), `${isRight ? "오른팔" : "왼팔"} ${x},${y}`).toBeLessThan(3);
    }
  });

  it("팔꿈치를 굽힌 팔도 armTo로 구한 각도와 길이로 주먹이 그 자리에 간다", () => {
    for (const [isRight, x, y, bend, fold] of [
      [true, 166, 100, 0, 0.55],
      [true, 172, 108, 5, 0.3],
      [false, 34, 96, -6, 0.55],
      [false, 26, 112, 0, 0.9],
    ] as const) {
      const hand = armTo(isRight, x, y, bend, 2, fold);
      const pose = isRight ? { armR: hand.angle, reachR: hand.reach, foldR: fold, bend } : { armL: hand.angle, reachL: hand.reach, foldL: fold, bend };
      const fist = moved(isRight ? "lift-r" : "lift-l", SPEC, pose, isRight ? 142.5 : 57.5, 163.5);
      expect(Math.hypot(fist.x - x, fist.y - y), `${isRight ? "오른팔" : "왼팔"} ${x},${y}`).toBeLessThan(3);
    }
  });

  it("내린 팔을 늘이면 소매만 길어지고 팔의 굵기와 손의 크기는 그대로다", () => {
    const gapOf = (reach: number, from: readonly [number, number], to: readonly [number, number]) => {
      const pose = { armL: 0.5, reachL: reach };
      const [a, b] = [moved("arm-l", SPEC, pose, ...from), moved("arm-l", SPEC, pose, ...to)];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    // 팔의 축은 어깨 (78, 135)에서 주먹 (57.5, 163.5)으로 간다. 앞의 둘은 그 축을 가로지르고 마지막은 축을 따라간다.
    const acrossSleeve = [[63.5, 147.6], [71.6, 153.4]] as const;
    const acrossFist = [[53.4, 160.6], [61.6, 166.4]] as const;
    const alongSleeve = [[73.3, 141.5], [62.2, 157]] as const;
    // 소매는 몸통에 붙은 쪽이 덜 늘어나서 굵기가 조금 달라진다. 통째로 키우면 1.4배가 된다.
    expect(gapOf(1.4, ...acrossSleeve) / gapOf(1, ...acrossSleeve)).toBeLessThan(1.1);
    expect(gapOf(1.4, ...acrossFist)).toBeCloseTo(gapOf(1, ...acrossFist), 1);
    expect(gapOf(1.4, ...alongSleeve)).toBeGreaterThan(gapOf(1, ...alongSleeve) * 1.4);
  });

  it("상대에게 눌린 쪽 뒷머리만 머리 너비 안으로 들어간다", () => {
    const twin: ICharacterSpec = { ...SPEC, back: ["twintail", "#e8695a"] };
    const at = (tuck: number, x: number) => moved("hair-back", twin, { tuck }, x, 120).x;
    expect(at(0, 172)).toBeCloseTo(172);
    expect(at(1, 172)).toBeLessThan(100 + 67 - 10);
    expect(at(1, 28)).toBeCloseTo(28);
    expect(at(-1, 28)).toBeGreaterThan(100 - 67 + 10);
    expect(at(1, 130)).toBeCloseTo(130);
    // 정수리 위로 묶은 머리는 그대로다.
    expect(moved("hair-back", twin, { tuck: 1 }, 160, 30).x).toBeCloseTo(160);
  });

  it("두 손으로 든 것은 주먹이 팔 끝에서 크게 어긋나지 않을 만큼만 커지고 줄어든다", () => {
    const heart: ICharacterSpec = { ...SPEC, both: ["heart"] };
    const widthAt = (itemScale: number) => moved("front", heart, { itemScale }, 120, 154).x - moved("front", heart, { itemScale }, 80, 154).x;
    expect(widthAt(1)).toBeCloseTo(40);
    expect(widthAt(1.2)).toBeCloseTo(48);
    expect(widthAt(3)).toBeCloseTo(50);
    expect(widthAt(0)).toBeCloseTo(24);
  });

  it("팔이 닿지 않는 자리는 길이를 한도까지만 늘인다", () => {
    expect(armTo(false, -80, 135).reach).toBe(1.12);
    expect(armTo(false, -80, 135, 0, 1.5).reach).toBe(1.5);
  });

  it("깜빡이면 눈동자만 접히고 눈썹과 눈물, 감은 눈 선은 그대로 있다", () => {
    const partsOf = (eyes: string) => figureOf({ ...SPEC, eyes }).groups.map(group => group.part);
    for (const eyes of ["dot", "big", "sad", "flutter", "anxious", "teary", "gloomy", "tired", "angry", "miss", "wistful"]) expect(figureOf({ ...SPEC, eyes }).lids, eyes).toHaveLength(2);
    expect(figureOf({ ...SPEC, eyes: "wink" }).lids).toHaveLength(1);
    for (const eyes of ["smile", "sleepy", "asleep", "squeeze", "sick", "sob", "swirl"]) {
      expect(figureOf({ ...SPEC, eyes }).lids, eyes).toEqual([]);
      expect(partsOf(eyes), eyes).not.toContain("eye");
    }
    const spec = { ...SPEC, eyes: "sad" };
    expect(moved("eye", spec, { blink: 0.5 }, 80, 90.5).y).toBeCloseTo(92.5);
    expect(moved("eye-line", spec, { blink: 0.5 }, 71, 85)).toEqual(moved("eye-line", spec, {}, 71, 85));
  });

  it("번쩍 들려서 팔이 휘둘려도 손이 얼굴을 가로지르지 않는다", () => {
    const pose = { armL: 3.4, armR: 3.4, reachL: 1.26, reachR: 1.26 };
    expect(moved("arm-l", SPEC, pose, 57.5, 163.5).x).toBeLessThan(70);
    expect(moved("arm-r", SPEC, pose, 142.5, 163.5).x).toBeGreaterThan(130);
  });

  it("같은 차림은 다시 읽지 않는다", () => {
    expect(figureOf({ ...SPEC })).toBe(figureOf({ ...SPEC }));
  });

  it("반바지와 맨다리만 앉을 때 정강이가 드러난다", () => {
    expect(figureOf(SPEC).coversShins).toBe(true);
    expect(figureOf({ ...SPEC, bottom: ["shorts", "#f7b2c4"] })).toMatchObject({ coversShins: false, isSkirt: false });
    expect(figureOf({ ...SPEC, bottom: ["skirt", "#f7b2c4"] })).toMatchObject({ coversShins: true, isSkirt: true });
    expect(figureOf({ ...SPEC, top: ["trench", "#e0c9a6"], bottom: ["none"] })).toMatchObject({ coversShins: true, isSkirt: true });
  });
});
