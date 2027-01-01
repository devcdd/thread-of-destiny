import { describe, expect, it } from "vitest";
import { createExpression, FACES, syllablesOf, type IExpressionCue, type TExpression } from "./expression";
import { FACE, type ICharacterSpec } from "./parts.js";

const SPEC: ICharacterSpec = { hair: ["fringe", "#7a5238"], top: ["tee", "#f7b2c4"], bottom: ["skirt", "#7f9ccb"] };
const CUE: IExpressionCue = { headTo: { x: 0, y: 0 }, look: { x: 0, y: 0 }, isIdle: false, isTired: false, isShut: false, canSpeak: true, isStill: false };
const FRAME = 1 / 60;

/** 앱처럼 프레임마다 얼굴을 입히고 시간을 보낸다 */
const run = (expression: TExpression, seconds: number, wear: () => ICharacterSpec, cue: Partial<IExpressionCue> = {}) =>
  Array.from({ length: Math.round(seconds / FRAME) }, () => {
    const looks = expression.step(FRAME, { ...CUE, ...cue });
    return { ...looks, spec: wear() };
  });

describe("표정", () => {
  it("짓는 얼굴은 모두 그림이 있다", () => {
    for (const { eyes, mouth } of Object.values(FACES)) {
      expect(FACE.eyes).toHaveProperty(eyes!);
      expect(FACE.mouth).toHaveProperty(mouth!);
    }
  });

  it("얼굴은 눈을 감은 사이에 눈과 입이 함께 바뀌고 0.2초 안에 다 펴진다", () => {
    const expression = createExpression();
    run(expression, 0.5, () => expression.wear(SPEC));
    const frames = run(expression, 0.22, () => expression.wear({ ...SPEC, ...FACES.surprised }, "surprised"));
    const at = frames.findIndex(({ spec }) => spec.eyes === "big");
    expect(at).toBeGreaterThan(1);
    expect(at).toBeLessThan(6);
    expect(frames.findIndex(({ spec }) => spec.mouth === "open")).toBe(at);
    expect(Math.min(...frames.slice(0, at + 1).map(({ blink }) => blink))).toBeLessThan(0.1);
    expect(frames.at(-1)!.blink).toBeGreaterThan(0.95);
  });

  it("움직임 줄이기에서는 바로 바뀌고 눈과 입을 움직이지 않는다", () => {
    const expression = createExpression();
    expression.wear(SPEC);
    expression.speak("안녕");
    const frames = run(expression, 6, () => expression.wear({ ...SPEC, ...FACES.happy }, "happy"), { isStill: true, isIdle: true, headTo: { x: 0.9, y: 0 } });
    for (const { spec, blink, gazeX, mouthOpen } of frames) expect([spec.eyes, spec.mouth, blink, gazeX, mouthOpen]).toEqual(["smile", "open", 1, 0, 1]);
  });

  it("깜빡이는 사이가 들쭉날쭉하고 가끔 두 번 잇달아 깜빡인다", () => {
    const expression = createExpression(3);
    const frames = run(expression, 240, () => expression.wear(SPEC));
    const shutAt = frames.flatMap(({ blink }, i) => (blink === 0 && frames[i - 1]?.blink !== 0 ? [i * FRAME] : []));
    const gaps = shutAt.slice(1).map((at, i) => at - shutAt[i]!);
    expect(gaps.length).toBeGreaterThan(40);
    expect(gaps.length).toBeLessThan(120);
    expect(gaps.filter(gap => gap < 0.5).length).toBeGreaterThan(2);
    expect(gaps.filter(gap => gap < 0.5).length).toBeLessThan(gaps.length * 0.3);
    expect(Math.max(...gaps)).toBeGreaterThan(5);
  });

  it("졸리면 천천히 깜빡인다", () => {
    const shutFor = (isTired: boolean) => {
      const expression = createExpression(2);
      const isShutting = run(expression, 3, () => expression.wear(SPEC), { isTired }).map(({ blink }) => blink < 1);
      const from = isShutting.indexOf(true);
      return isShutting.indexOf(false, from) - from;
    };
    expect(shutFor(true)).toBeGreaterThan(shutFor(false) * 1.8);
  });

  it("고개가 돌아가기 전에 눈동자가 먼저 간다", () => {
    const expression = createExpression();
    const frames = run(expression, 0.08, () => expression.wear(SPEC), { headTo: { x: 0.8, y: 0 }, look: { x: 0.8, y: 0 } });
    expect(frames[1]!.gazeX).toBeGreaterThan(0.4);
    expect(frames.at(-1)!.gazeX).toBeGreaterThan(0.85);
  });

  it("말하는 동안 입을 여닫고 말이 끝나면 차림의 입으로 돌아온다", () => {
    const expression = createExpression();
    const frames = (run(expression, 0.3, () => expression.wear(SPEC)), expression.speak("아이 좋아"), run(expression, 1.2, () => expression.wear(SPEC)));
    const talking = frames.filter(({ spec }) => spec.mouth === "say").map(({ mouthOpen }) => mouthOpen);
    expect(Math.max(...talking)).toBeGreaterThan(0.9);
    expect(Math.min(...talking)).toBeLessThan(0.45);
    expect(frames.at(-1)!.spec.mouth).toBe("smile");
  });

  it("글자의 가운뎃소리대로 입 모양이 다르고 띄어 쓴 데에서 다문다", () => {
    const [a, gap, o, i] = syllablesOf("아 오이");
    expect(a![0]).toBeGreaterThan(i![0]);
    expect(o![1]).toBeLessThan(i![1]);
    expect(gap![0]).toBeLessThan(0.4);
    expect(syllablesOf("가".repeat(100)).length).toBeLessThan(20);
  });

  it("잠깐 짓는 얼굴은 슬프거나 아픈 기분을 덮지 않고, 때가 지나면 사라진다", () => {
    const expression = createExpression();
    expression.wear(SPEC);
    expression.flash("shy", 1);
    expect(run(expression, 0.4, () => expression.wear({ ...SPEC, eyes: "teary" })).at(-1)!.spec.eyes).toBe("teary");
    expect(run(expression, 0.4, () => expression.wear(SPEC)).at(-1)!.spec.eyes).toBe("shy");
    expect(run(expression, 0.6, () => expression.wear(SPEC)).at(-1)!.spec.eyes).toBe("dot");
  });
});
