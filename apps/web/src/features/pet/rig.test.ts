import { describe, expect, it } from "vitest";
import { armTo, figureOf, frontArmsOf, handTo, palmOf, rearOf, restPose, seatedPartsOf, stackOf, toRest, toStage, warpOf, type IPlace, type IPose } from "./rig";
import { ARM_POSES, CX, EYE, GROUND, HANDS, KNEEL_DROP, M, SEAT_DROP, SHOULDER } from "./body.js";
import { boxOf, inkOfSvg, type IInk } from "./ink";
import * as parts from "./parts.js";
import type { ICharacterSpec } from "./parts.js";

/** 그림판 좌표를 그대로 돌려주는 자리 */
const FLAT: IPlace = { anchorX: 0, anchorY: 0, x: 0, y: 0, angle: 0, scale: 1, stretchX: 1, stretchY: 1 };
const moved = (part: string, spec: ICharacterSpec, pose: Partial<IPose>, x: number, y: number) => {
  const out = { x: 0, y: 0 };
  warpOf(part, figureOf(spec), { ...restPose(), ...pose }, FLAT)(x, y, out);
  return out;
};

const [FIST_X, FIST_Y] = HANDS.down;
/** 물건을 든 팔은 손목까지만 그리고, 주먹은 물건과 함께 그린다. 그 손목의 자리와 주먹 가운데까지의 거리 */
const WRIST = ARM_POSES.down.wrist;
const FIST_LONG = Math.hypot(HANDS.hold[0] - ARM_POSES.hold.wrist[0], HANDS.hold[1] - ARM_POSES.hold.wrist[1]);
const wristOf = (isRight: boolean, spec: ICharacterSpec, pose: Partial<IPose>) => moved(isRight ? "arm-r" : "arm-l", spec, pose, isRight ? 200 - WRIST[0] : WRIST[0], WRIST[1]);
const backInksOf = (spec: ICharacterSpec) =>
  figureOf(spec)
    .groups.filter(group => group.part === "hair-back")
    .flatMap(group => group.inks.filter(ink => ink.fill).map(ink => ink.points.join()));

const SPEC: ICharacterSpec = { hair: ["bang", "#3a312b"], back: ["long", "#3a312b"], top: ["tee", "#ffffff"], bottom: ["jeans", "#5b6b8c"] };

describe("rig", () => {
  it("화면 좌표를 그림판 좌표로 되돌린다", () => {
    const place: IPlace = { anchorX: 100, anchorY: 211, x: 180, y: 290, angle: 0.7, scale: 0.83, stretchX: 1.1, stretchY: 0.9 };
    const { x, y } = toStage(place, 62, 88);
    const rest = toRest(place, x, y);
    expect(rest.x).toBeCloseTo(62);
    expect(rest.y).toBeCloseTo(88);
  });

  it.each<[string, ICharacterSpec[]]>([
    ["앞머리", Object.keys(parts.HAIR_FRONT).map(name => ({ ...SPEC, hair: [name, "#3a312b"] as ICharacterSpec["hair"] }))],
    ["뒷머리", Object.keys(parts.HAIR_BACK).map(name => ({ ...SPEC, back: [name, "#3a312b"] as ICharacterSpec["back"] }))],
    ["모자", Object.keys(parts.HAT).map(name => ({ ...SPEC, hat: [name, "#f6cf5f"] as ICharacterSpec["hat"] }))],
    ["상의", Object.keys(parts.TOP).map(name => ({ ...SPEC, top: [name, "#a9c8ef", "#ffffff"] as ICharacterSpec["top"] }))],
    ["하의", Object.keys(parts.BOTTOM).map(name => ({ ...SPEC, bottom: [name, "#5b6b8c"] as ICharacterSpec["bottom"] }))],
    ["소품", Object.keys(parts.HELD).map(name => ({ ...SPEC, left: [name, "#e8695a"] as ICharacterSpec["left"], right: [name, "#e8695a"] as ICharacterSpec["right"] }))],
  ])("고를 수 있는 것을 모두 부위 이름이 붙은 선으로 읽는다: %s", (_, specs) => {
    expect(specs.length).toBeGreaterThan(0);
    for (const spec of specs) {
      const { groups } = figureOf(spec);
      expect(groups.filter(group => !group.part), JSON.stringify(spec)).toEqual([]);
      for (const part of ["head", "torso", "arm-l", "arm-r", "leg-l", "leg-r", "eye", "mouth"]) expect(groups.map(group => group.part), JSON.stringify(spec)).toContain(part);
      expect(groups.flatMap(group => group.inks).every(ink => ink.points.every(Number.isFinite))).toBe(true);
    }
  });

  it("키 큰 모자와 위로 묶은 머리까지 더해 머리의 맨 위를 잰다", () => {
    const crown = (extra: Partial<ICharacterSpec>) => figureOf({ ...SPEC, ...extra }).crown;
    expect(crown({})).toBeGreaterThan(0);
    expect(crown({ hat: ["bunny", "#f6cf5f"] })).toBeLessThan(crown({}) - 10);
    expect(crown({ hat: ["party", "#f6cf5f"] })).toBeLessThan(crown({}) - 10);
    expect(crown({ back: ["topbun", "#3a312b"] })).toBeLessThan(crown({}) - 4);
  });

  it("양갈래와 챙 넓은 모자처럼 옆으로 퍼진 머리는 옆으로 나간 거리가 길게 나온다", () => {
    const reach = (extra: Partial<ICharacterSpec>) => figureOf({ ...SPEC, back: undefined, ...extra }).headReach;
    expect(reach({ back: ["twintail", "#3a312b"] })).toBeGreaterThan(reach({}) + 7);
    expect(reach({ hat: ["straw", "#f6cf5f"] })).toBeGreaterThan(reach({}) + 3);
    expect(Math.abs(reach({ hat: ["cap", "#f6cf5f"] }) - reach({}))).toBeLessThan(3);
  });

  it("삐친 머리카락은 머리의 맨 위로 치지 않는다", () => {
    const { crown, groups } = figureOf(SPEC, 0);
    const lines = groups.filter(group => group.part === "hair-front").flatMap(group => group.inks.filter(ink => !ink.fill && !ink.clip));
    expect(Math.min(...lines.flatMap(ink => [...ink.points].filter((_, i) => i % 2)))).toBeLessThan(crown - 2);
  });

  it("덮는 모자나 후드를 쓰면 정수리에 묶은 머리를 안에 넣는다", () => {
    const inksWith = (back: string | undefined, worn: Partial<ICharacterSpec>) => backInksOf({ ...SPEC, back: back ? [back, "#e8695a"] : undefined, ...worn });
    const covers: Partial<ICharacterSpec>[] = [...[...parts.COVERING_HATS].map(name => ({ hat: [name, "#f6cf5f"] as ICharacterSpec["hat"] })), { top: ["hoodie", "#a9c8ef"] }];
    for (const worn of covers) for (const back of ["buns", "topbun"]) expect(inksWith(back, worn), JSON.stringify([back, worn])).toEqual(inksWith(undefined, worn));
  });

  it("팔을 높이 들면 머리 앞에 그리고, 두 손으로 든 팔은 옮기지 않는다", () => {
    const front = (spec: ICharacterSpec, pose: Partial<IPose>) => frontArmsOf(figureOf(spec), { ...restPose(), ...pose });
    for (const angle of [0.7, 0.9, 1.9]) expect(front(SPEC, { armL: angle, armR: angle }), String(angle)).toEqual([]);
    expect(front(SPEC, { armL: 2.6, armR: 2.6 })).toEqual(["arm-l", "arm-r"]);
    expect(front({ ...SPEC, both: [Object.keys(parts.FRONT)[0]!, "#e8695a"] }, { armL: 2.6, armR: 2.6 })).toEqual([]);
  });

  it("팔꿈치를 굽혀 손을 흔들면 팔을 얼굴 뒤에 그리고, 손이 제 크기로 머리 옆에 나온다", () => {
    for (const name of Object.keys(parts.TOP)) {
      const spec: ICharacterSpec = { ...SPEC, top: [name, "#a9c8ef", "#ffffff"] };
      const figure = figureOf(spec);
      for (const fold of [1.2, 1.5, 1.8]) {
        const pose = { armR: 1.2, foldR: fold };
        expect(frontArmsOf(figure, { ...restPose(), ...pose }), name).toEqual([]);
        const hand = moved("arm-r", spec, pose, 200 - FIST_X, FIST_Y);
        const tip = moved("arm-r", spec, pose, 200 - FIST_X + 1.5, FIST_Y + 2);
        const cheek = Math.max(...Array.from({ length: figure.head!.points.length / 2 }, (_, i) => (Math.abs(figure.head!.points[i * 2 + 1]! - hand.y) < 6 ? figure.head!.points[i * 2]! : 0)));
        expect(hand.x, `${name} ${fold} 볼 바깥`).toBeGreaterThan(cheek + 6);
        expect(hand.y, `${name} ${fold} 어깨 위`).toBeLessThan(SHOULDER[1]);
        expect(Math.hypot(tip.x - hand.x, tip.y - hand.y), `${name} ${fold} 손 크기`).toBeCloseTo(2.5, 1);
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
        for (const isRight of [false, true]) {
          const wrist = wristOf(isRight, spec, pose);
          const fist = moved("front", spec, pose, isRight ? 200 - handX : handX, handY);
          expect(fist.y, `${name} ${isRight}`).toBeLessThan(handY - 1);
          expect(Math.abs(Math.hypot(wrist.x - fist.x, wrist.y - fist.y) - FIST_LONG), `${name} ${isRight}`).toBeLessThan(0.1);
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
        for (const [isRight, held, x] of [
          [false, "held-l", handX],
          [true, "held-r", 200 - handX],
        ] as const) {
          const wrist = wristOf(isRight, spec, pose);
          const fist = moved(held, spec, pose, x, handY);
          const top = moved(held, spec, pose, x, handY - 40);
          expect(Math.abs(Math.hypot(wrist.x - fist.x, wrist.y - fist.y) - FIST_LONG), `${name} ${held} ${angle} 주먹`).toBeLessThan(0.1);
          expect(Math.abs(Math.atan2(top.x - fist.x, fist.y - top.y)), `${name} ${held} ${angle} 기울기`).toBeLessThan(0.12);
        }
      }
    }
  });

  it("armTo로 구한 각도와 길이로 팔을 뻗으면 주먹이 그 자리에 간다", () => {
    for (const [isRight, x, y, bend] of [
      [false, 40, 110, 0],
      [true, 168, 120, 0],
      [false, 60, 135, 0],
      [true, 180, 60, 4],
      [false, 30, 100, -3],
    ] as const) {
      const hand = armTo(isRight, x, y, bend, 2);
      const pose = isRight ? { armR: hand.angle, reachR: hand.reach, bend } : { armL: hand.angle, reachL: hand.reach, bend };
      const fist = moved(isRight ? "arm-r" : "arm-l", SPEC, pose, isRight ? 200 - FIST_X : FIST_X, FIST_Y);
      expect(Math.hypot(fist.x - x, fist.y - y), `${isRight ? "오른팔" : "왼팔"} ${x},${y}`).toBeLessThan(3);
    }
  });

  it("팔꿈치를 굽힌 팔도 armTo로 구한 각도와 길이로 주먹이 그 자리에 간다", () => {
    for (const [isRight, x, y, bend, fold] of [
      [true, 170, 90, 0, 0.55],
      [true, 176, 100, 4, 0.3],
      [false, 24, 80, -4, 0.55],
      [false, 26, 100, 0, 0.9],
    ] as const) {
      const hand = armTo(isRight, x, y, bend, 2, fold);
      const pose = isRight ? { armR: hand.angle, reachR: hand.reach, foldR: fold, bend } : { armL: hand.angle, reachL: hand.reach, foldL: fold, bend };
      const fist = moved(isRight ? "arm-r" : "arm-l", SPEC, pose, isRight ? 200 - FIST_X : FIST_X, FIST_Y);
      expect(Math.hypot(fist.x - x, fist.y - y), `${isRight ? "오른팔" : "왼팔"} ${x},${y}`).toBeLessThan(3);
    }
  });

  it("내린 팔을 늘이면 소매만 길어지고 팔의 굵기와 손의 크기는 그대로다", () => {
    const gapOf = (reach: number, from: readonly [number, number], to: readonly [number, number]) => {
      const pose = { armL: 0.5, reachL: reach };
      const [a, b] = [moved("arm-l", SPEC, pose, ...from), moved("arm-l", SPEC, pose, ...to)];
      return Math.hypot(a.x - b.x, a.y - b.y);
    };
    // 팔의 축은 어깨에서 주먹으로 간다. 앞의 둘은 그 축을 가로지르고 마지막은 축을 따라간다.
    const long = Math.hypot(FIST_X - SHOULDER[0], FIST_Y - SHOULDER[1]);
    const [ax, ay] = [(FIST_X - SHOULDER[0]) / long, (FIST_Y - SHOULDER[1]) / long];
    const on = (along: number, across: number) => [SHOULDER[0] + ax * along - ay * across, SHOULDER[1] + ay * along + ax * across] as const;
    const acrossSleeve = [on(38, -3), on(38, 3)] as const;
    const acrossFist = [on(long, -2.5), on(long, 2.5)] as const;
    const alongSleeve = [on(30, 0), on(60, 0)] as const;
    // 소매는 몸통에 붙은 쪽이 덜 늘어나서 굵기가 조금 달라진다. 통째로 키우면 1.4배가 된다.
    expect(gapOf(1.4, ...acrossSleeve) / gapOf(1, ...acrossSleeve)).toBeLessThan(1.1);
    expect(gapOf(1.4, ...acrossFist)).toBeCloseTo(gapOf(1, ...acrossFist), 1);
    expect(gapOf(1.4, ...alongSleeve)).toBeGreaterThan(gapOf(1, ...alongSleeve) * 1.4);
  });

  it("상대에게 눌린 쪽 뒷머리만 머리 너비 안으로 들어간다", () => {
    const twin: ICharacterSpec = { ...SPEC, back: ["twintail", "#e8695a"] };
    const at = (tuck: number, x: number) => moved("hair-back", twin, { tuck }, x, 50).x;
    expect(at(0, 131)).toBeCloseTo(131);
    expect(at(1, 131)).toBeLessThan(100 + M.a - 3);
    expect(at(1, 69)).toBeCloseTo(69);
    expect(at(-1, 69)).toBeGreaterThan(100 - M.a + 3);
    expect(at(1, 110)).toBeCloseTo(110);
    // 정수리 위로 묶은 머리는 그대로다.
    expect(moved("hair-back", twin, { tuck: 1 }, 120, 12).x).toBeCloseTo(120);
  });

  it("긴 머리의 끝은 어깨 앞이든 등 뒤든 같은 폭으로 늦게 따라온다", () => {
    const shift = (part: string, y: number) => moved(part, SPEC, { hairX: 6 }, 100, y).x - moved(part, SPEC, {}, 100, y).x;
    expect(shift("hair-front", M.chin + 60)).toBeCloseTo(shift("hair-back", M.chin + 60));
    expect(shift("hair-front", 24)).toBeCloseTo(0);
  });

  it("어깨 앞으로 내려온 머리는 상대에게 눌리면 얼굴 옆까지만 들어가고, 관자놀이 위의 앞머리는 그대로다", () => {
    const at = (tuck: number, x: number, y: number) => moved("hair-front", SPEC, { tuck }, x, y).x;
    expect(at(1, 127, M.chin + 10)).toBeLessThan(100 + M.a + 1);
    expect(at(1, 127, M.chin + 10)).toBeGreaterThan(100 + M.a);
    expect(at(1, 73, M.chin + 10)).toBeCloseTo(73);
    expect(at(1, 122, 20)).toBeCloseTo(122);
  });

  it("두 손으로 든 것은 주먹이 팔 끝에서 크게 어긋나지 않을 만큼만 커지고 줄어든다", () => {
    const heart: ICharacterSpec = { ...SPEC, both: ["heart"] };
    const widthAt = (itemScale: number) => moved("front", heart, { itemScale }, 120, M.yw).x - moved("front", heart, { itemScale }, 80, M.yw).x;
    expect(widthAt(1)).toBeCloseTo(40);
    expect(widthAt(1.2)).toBeCloseTo(48);
    expect(widthAt(3)).toBeCloseTo(50);
    expect(widthAt(0)).toBeCloseTo(24);
  });

  it("팔이 닿지 않는 자리는 길이를 한도까지만 늘인다", () => {
    expect(armTo(false, -80, 60).reach).toBe(1.12);
    expect(armTo(false, -80, 60, 0, 1.5).reach).toBe(1.5);
  });

  it("깜빡이면 눈동자만 접히고 눈썹과 눈물, 감은 눈 선은 그대로 있다", () => {
    const partsOf = (eyes: string) => figureOf({ ...SPEC, eyes }).groups.map(group => group.part);
    const shutOf = (eyes: string) => new Set(figureOf({ ...SPEC, eyes }).lids.map(ink => Math.sign(ink.points[0]! - 100)));
    for (const eyes of ["dot", "big", "sleepy", "sad", "flutter", "anxious", "teary", "gloomy", "tired", "angry", "miss", "wistful"]) expect(shutOf(eyes), eyes).toEqual(new Set([-1, 1]));
    expect(shutOf("wink")).toEqual(new Set([-1]));
    for (const eyes of ["smile", "asleep", "squeeze", "sick", "sob", "swirl"]) {
      expect(figureOf({ ...SPEC, eyes }).lids, eyes).toEqual([]);
      expect(partsOf(eyes), eyes).not.toContain("eye");
    }
    const spec = { ...SPEC, eyes: "sad" };
    expect(moved("eye", spec, { blink: 0.5 }, 90, EYE[1] - 4).y).toBeCloseTo(EYE[1] - 2);
    expect(moved("eye-line", spec, { blink: 0.5 }, 90, 34)).toEqual(moved("eye-line", spec, {}, 90, 34));
  });

  it("번쩍 들려서 팔이 휘둘려도 손이 얼굴을 가로지르지 않는다", () => {
    const pose = { armL: 3.4, armR: 3.4, reachL: 1.26, reachR: 1.26 };
    expect(moved("arm-l", SPEC, pose, FIST_X, FIST_Y).x).toBeLessThan(100 - M.a);
    expect(moved("arm-r", SPEC, pose, 200 - FIST_X, FIST_Y).x).toBeGreaterThan(100 + M.a);
  });

  it("같은 차림은 다시 읽지 않는다", () => {
    expect(figureOf({ ...SPEC })).toBe(figureOf({ ...SPEC }));
  });

  it("치마와 긴 옷만 자락이 한 장으로 흔들린다", () => {
    expect(figureOf(SPEC).isSkirt).toBe(false);
    expect(figureOf({ ...SPEC, bottom: ["shorts", "#f7b2c4"] }).isSkirt).toBe(false);
    expect(figureOf({ ...SPEC, bottom: ["skirt", "#f7b2c4"] }).isSkirt).toBe(true);
    expect(figureOf({ ...SPEC, top: ["trench", "#e0c9a6"], bottom: ["none"] }).isSkirt).toBe(true);
  });

  it("발을 들면 다리가 통째로 줄지 않고 무릎이 굽는다", () => {
    const [knee, ankle] = [100 + M.kx, 100 + M.ax];
    const foot = { legR: { x: 0, y: -14 } };
    const aside = moved("leg-r", SPEC, { ...foot, kneeR: 1 }, knee, M.yk);
    const sole = moved("leg-r", SPEC, { ...foot, kneeR: 1 }, ankle, M.ya + 1);
    // 가는 쪽으로 굽힌 무릎은 옆으로 나가고, 발은 시킨 자리에 온다.
    expect(aside.x).toBeGreaterThan(knee + 8);
    expect(sole.x).toBeCloseTo(ankle, 0);
    expect(sole.y).toBeCloseTo(M.ya + 1 - 14, 0);
    expect(moved("leg-r", SPEC, { ...foot, kneeR: -1 }, knee, M.yk).x).toBeLessThan(knee - 8);
    // 이쪽으로 든 무릎은 정강이 길이를 거의 그대로 두고 올라온다.
    const ahead = moved("leg-r", SPEC, foot, knee, M.yk);
    expect(moved("leg-r", SPEC, foot, ankle, M.ya).y - ahead.y).toBeGreaterThan((M.ya - M.yk) * 0.85);
    // 다리 굵기는 무릎 위아래에서 그대로다.
    for (const y of [M.yk - 14, M.yk + 14]) {
      const [near, far] = [-4, 4].map(dx => moved("leg-r", SPEC, { ...foot, kneeR: 1 }, knee + dx, y));
      expect(Math.hypot(near!.x - far!.x, near!.y - far!.y)).toBeCloseTo(8, 0);
    }
  });

  it("바지는 가랑이마다 제 다리를 따라가고 가랑이 위는 벌어지지 않는다", () => {
    const pose = { legL: { x: -15, y: 0 }, legR: { x: 12, y: -10 }, kneeL: 0.7, kneeR: 0.7 };
    for (const top of ["tee", "coat"]) {
      const spec: ICharacterSpec = { ...SPEC, top: [top, "#c9a27a"] };
      for (const [side, leg] of [[-1, "leg-l"], [1, "leg-r"]] as const) {
        const [cloth, skin] = ["bottom", leg].map(part => moved(part, spec, pose, 100 + side * 2, M.ya - 6));
        expect(cloth!.x, top).toBeCloseTo(skin!.x);
        expect(cloth!.y, top).toBeCloseTo(skin!.y);
      }
      const [left, right] = [-0.001, 0.001].map(dx => moved("bottom", spec, pose, 100 + dx, M.yc));
      expect(Math.hypot(left!.x - right!.x, left!.y - right!.y), top).toBeLessThan(0.05);
    }
  });

  it("팔꿈치만 굽힌 팔은 소매가 솔기에 붙은 채 굽는다", () => {
    const { top, pit } = figureOf(SPEC).limb!.hole;
    for (const { x, y } of [top, pit]) {
      const at = moved("arm-r", SPEC, { armR: 0.3, foldR: 1.1 }, 200 - x, y);
      expect(Math.hypot(at.x - (200 - x), at.y - y)).toBeLessThan(3);
    }
  });

  it("앉으면 허벅지만 접히고 무릎 아래는 그만큼 올라와서, 다리와 하의와 긴 옷자락이 어긋나지 않는다", () => {
    const shin = moved("leg-l", SPEC, { sit: 1 }, 92, M.yk + 10).y;
    expect(moved("leg-l", SPEC, { sit: 1 }, 92, 100).y).toBeCloseTo(100);
    expect(shin).toBeLessThan(M.yk - 10);
    expect(moved("bottom", SPEC, { sit: 1 }, 92, M.yk + 10).y).toBeCloseTo(shin);
    expect(moved("torso", SPEC, { sit: 1 }, 92, M.yk + 10).y).toBeCloseTo(shin);
  });

  it("어느 옷을 입어도 바닥에 꿇으면 두 무릎이 바닥까지 남고, 발은 무릎 옆으로 나온다", () => {
    const FLOOR = GROUND - KNEEL_DROP;
    const specs: ICharacterSpec[] = [
      ...Object.keys(parts.BOTTOM).map(name => ({ ...SPEC, bottom: [name, "#5b6b8c"] as ICharacterSpec["bottom"] })),
      ...Object.keys(parts.TOP).map(name => ({ ...SPEC, bottom: ["shorts", "#5b6b8c"] as ICharacterSpec["bottom"], top: [name, "#a9c8ef", "#ffffff"] as ICharacterSpec["top"] })),
    ];
    const covers = (ink: IInk, x: number, y: number) => {
      const { left, right, top, bottom } = boxOf([ink]);
      return left <= x && x <= right && top <= y && y <= bottom;
    };
    for (const spec of specs) {
      const name = JSON.stringify([spec.top, spec.bottom]);
      const seated = [...seatedPartsOf(figureOf(spec), { ...restPose(), sit: 1, kneel: 1 }).values()];
      const faces = seated.flatMap(({ inks }) => inks.filter(ink => ink.fill && !ink.clip));
      for (const side of [-1, 1]) expect(faces.some(ink => covers(ink, CX + side * M.hipX, FLOOR - 3)), name).toBe(true);
      const { left, right, bottom } = boxOf(seated.flatMap(({ inks }) => inks));
      expect(Math.abs(bottom - FLOOR), name).toBeLessThan(3);
      expect(CX - left, name).toBeGreaterThan(M.hipX + M.th * 2);
      expect(right - CX, name).toBeGreaterThan(M.hipX + M.th * 2);
    }
  });

  it("의자에 다 앉으면 접어 둔 하체로 바꾸고, 신발은 SEAT_DROP만큼 올라온 자리에 그대로 있다", () => {
    const figure = figureOf(SPEC);
    const partsAt = (sit: number) => [...seatedPartsOf(figure, { ...restPose(), sit }).values()];
    expect(partsAt(0)).toEqual([]);
    expect(partsAt(0.5)).toEqual([]);
    const seated = partsAt(1);
    expect(seated.map(({ part }) => part)).toEqual(expect.arrayContaining(["sat-l", "sat-r", "sat-bottom"]));
    const standing = figure.groups.find(({ part }) => part === "leg-l")!;
    expect(boxOf(seated.find(({ part }) => part === "sat-l")!.inks).bottom).toBeCloseTo(boxOf(standing.inks).bottom - SEAT_DROP, 0);
  });
});

describe("뒷모습", () => {
  const LONG: ICharacterSpec = { ...SPEC, back: ["twintail", "#3a312b"], glasses: ["round", "#3a312b"], right: ["icecream", "#e8695a"] };
  const FACE_PARTS = ["cheek", "eye", "eye-line", "mouth", "glasses", "brow", "hair-front", "hood-front", "lids"];

  const named = (table: Record<string, unknown>, slot: "hat" | "top" | "bottom" | "back" | "both") => Object.keys(table).flatMap(name => [undefined, "#88aa44"].map(accent => ({ ...SPEC, [slot]: [name, "#e8695a", accent] }) as ICharacterSpec));
  it.each<[string, ICharacterSpec[]]>([
    ...Object.keys(parts.HAIR_FRONT).map((front): [string, ICharacterSpec[]] => [`앞머리 ${front}`, Object.keys(parts.HAIR_BACK).map((back): ICharacterSpec => ({ ...SPEC, hair: [front, "#3a312b"], back: [back, "#3a312b"] }))]),
    ["모자", named(parts.HAT, "hat")],
    ["상의", named(parts.TOP, "top")],
    ["멜빵바지에 입은 상의", named(parts.TOP, "top").map((spec): ICharacterSpec => ({ ...spec, bottom: ["overall", "#5b6b8c"] }))],
    ["하의", named(parts.BOTTOM, "bottom")],
    ["안은 것", named(parts.FRONT, "both")],
    ["수건", [
      { ...SPEC, barefoot: true, hat: ["towel", "#fff7ea"], top: ["bare"], bottom: ["towel", "#fff7ea"] },
      { ...SPEC, barefoot: true, top: ["towelwrap", "#fff7ea"], bottom: ["none"] },
    ]],
  ])("고를 수 있는 것을 모두 얼굴 없이 그리고, 두 팔과 머리와 몸통이 있다: %s", (_, specs) => {
    expect(specs.length).toBeGreaterThan(0);
    for (const spec of specs) {
      const svg = parts.character(rearOf(spec));
      expect(svg, JSON.stringify(spec)).not.toMatch(/undefined|NaN/);
      const names = [...svg.matchAll(/data-part="([^"]+)"/g)].map(([, name]) => name!);
      for (const part of ["head", "torso", "arm-l", "arm-r", "leg-l", "leg-r"]) expect(names.filter(name => name === part), `${part} ${JSON.stringify(spec)}`).toHaveLength(1);
      expect(names.filter(name => FACE_PARTS.includes(name)), JSON.stringify(spec)).toEqual([]);
    }
  });

  it("오른손에 든 것은 뒤에서 보면 화면 왼쪽에 있고, 표정이 바뀌어도 같은 그림을 쓴다", () => {
    const figure = figureOf(rearOf(LONG));
    const names = figure.groups.map(({ part }) => part);
    expect(names).toContain("held-l");
    expect(names).not.toContain("held-r");
    expect(figure.lids).toEqual([]);
    expect(figureOf(rearOf({ ...LONG, eyes: "smile", mouth: "open" }))).toBe(figure);
  });

  it("오른쪽으로 돌아서면 앞모습은 왼팔이, 뒷모습은 오른팔이 몸통 앞에 온다", () => {
    const orderOf = (spec: ICharacterSpec) => {
      const names = stackOf(figureOf(spec), { ...restPose(), turn: 0.8 }).map(({ part }) => part);
      return ["arm-l", "arm-r"].map(arm => names.indexOf(arm) > names.indexOf("torso"));
    };
    expect(orderOf(SPEC)).toEqual([true, false]);
    expect(orderOf(rearOf(SPEC))).toEqual([false, true]);
  });

  it("두 손으로 든 것은 몸통보다 먼저 그린다", () => {
    const spec = rearOf({ ...SPEC, both: ["camera", "#3a312b"] });
    for (const turn of [0, 0.8, -0.8]) {
      const names = stackOf(figureOf(spec), { ...restPose(), turn }).map(({ part }) => part);
      for (const part of ["front", "arm-l", "arm-r"]) expect(names.indexOf(part), `${part} ${turn}`).toBeLessThan(names.indexOf("torso"));
      expect(names.filter(part => part === "front")).toHaveLength(1);
    }
  });
});

describe("손을 한 점에 대는 팔", () => {
  /** 달걀을 두드리는 이마, 베어 무는 입, 가슴 앞, 허리, 옆, 머리 위 */
  const spots = [
    [88, 30],
    [97, 56],
    [90, 90],
    [70, 130],
    [50, 90],
    [62, 20],
  ] as const;

  const palmAt = (isRight: boolean, x: number, y: number, how: Parameters<typeof handTo>[3] = {}) => {
    const arm = handTo(isRight, x, y, how);
    const pose = { ...restPose(), bend: how.bend ?? 0, bow: how.bow ?? 0 };
    Object.assign(pose, isRight ? { armR: arm.angle, reachR: arm.reach, foldR: arm.fold, foreR: arm.fore } : { armL: arm.angle, reachL: arm.reach, foldL: arm.fold, foreL: arm.fore });
    return { arm, palm: palmOf(pose, isRight) };
  };

  it.each([false, true])("두 손 모두 정한 점에 닿고, 몸을 기울이거나 숙여도 그 점에 남는다 (오른손 %s)", isRight => {
    for (const [left, y] of spots) {
      const x = isRight ? 200 - left : left;
      for (const how of [{}, { bend: 0.18 }, { bow: 14 }]) {
        const { palm } = palmAt(isRight, x, y, how);
        expect(Math.hypot(palm.x - x, palm.y - y), `${x}, ${y}, ${JSON.stringify(how)}`).toBeLessThan(2.5);
      }
    }
  });

  it("팔 길이보다 먼 점에는 팔을 정한 만큼만 늘이고 그쪽을 가리킨다", () => {
    const { arm } = palmAt(false, -80, 130, { max: 1.1 });
    expect(arm.reach).toBe(1.1);
    expect(arm.fold).toBe(0);
  });
});

describe("표정만 바꾼 인형", () => {
  it("온몸을 다시 읽은 것과 같은 그림이다", () => {
    const base: ICharacterSpec = { hair: ["fringe", "#7a5238"], back: ["bob"], top: ["hoodie", "#8fb4e3"], bottom: ["skirt", "#7f9ccb"], glasses: ["round"], lashes: true };
    for (const [eyes, mouth] of [["smile", "open"], ["wink", "cat"], ["gloomy", "frown"], ["teary", "drool"], ["shy", "bashful"]]) {
      const spec = { ...base, eyes, mouth };
      const whole = inkOfSvg(parts.character(spec), { wobble: 0 });
      const drawn = figureOf(spec, 0).groups.flatMap(({ inks }) => inks);
      expect(drawn.map(({ part }) => part)).toEqual(whole.map(({ part }) => part));
      for (const [i, ink] of drawn.entries()) expect([...ink.points]).toEqual([...whole[i]!.points]);
    }
  });
});

describe("얼굴의 관절", () => {
  const eye = { x: 100 + M.ecx, y: EYE[1] };
  it("눈동자만 옮기고 눈의 양 끝은 그대로 둔다", () => {
    const shiftAt = (x: number) => moved("eye", SPEC, { gazeX: 1 }, x, eye.y).x - moved("eye", SPEC, {}, x, eye.y).x;
    expect(shiftAt(eye.x)).toBeGreaterThan(M.ew * 0.15);
    expect(shiftAt(eye.x - M.ew * 0.25)).toBeCloseTo(shiftAt(eye.x), 1);
    expect(shiftAt(eye.x + M.ew * 0.56)).toBeCloseTo(0);
    // 눈동자가 테두리에 닿아도 그림이 뒤집히지 않는다.
    const row = Array.from({ length: 40 }, (_, i) => moved("eye", SPEC, { gazeX: 1 }, eye.x + (i / 39 - 0.5) * M.ew * 1.3, eye.y).x);
    for (const [i, x] of row.entries()) if (i > 0) expect(x).toBeGreaterThan(row[i - 1]!);
  });

  it("웃는 눈을 눌러 펼 때 코는 움직이지 않는다", () => {
    expect(moved("eye-line", SPEC, { lidLine: 0.5 }, 100, 47.5)).toEqual(moved("eye-line", SPEC, {}, 100, 47.5));
    expect(moved("eye-line", SPEC, { lidLine: 0.5 }, eye.x, eye.y - 3).y).toBeCloseTo(eye.y - 1.5);
  });
});
