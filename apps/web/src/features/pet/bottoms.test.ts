import { describe, expect, it } from "vitest";
import { CX, M } from "./body.js";
import { boxOf, remapInks, type IInk } from "./ink";
import type { ICharacterSpec } from "./parts.js";
import { figureOf } from "./rig";

const SPEC: ICharacterSpec = { hair: ["bang", "#3a312b"], top: ["tee", "#ffffff"], bottom: ["none"] };
const wearing = (spec: Partial<ICharacterSpec>) => figureOf({ ...SPEC, ...spec }, 0);
const inksOf = (part: string, spec: Partial<ICharacterSpec>) => wearing(spec).groups.flatMap(group => (group.part === part ? group.inks : []));
const facesOf = (inks: IInk[]) => inks.filter(({ fill, clip }) => fill && !clip);

/** 윤곽을 잘게 나눠 윤곽 위의 점만 몸 가운데에서 잰 [dx, y]로 돌려준다 */
const outlineOf = (ink: IInk) => {
  const [{ ops, points }] = remapInks([ink], () => (x, y) => ({ x, y }), 0.5) as [IInk];
  const found: [number, number][] = [];
  let at = 0;
  for (const op of ops) {
    at += op === 0 ? 2 : op === 1 ? 6 : 0;
    if (op < 2) found.push([points[at - 2]! - CX, points[at - 1]!]);
  }
  return found;
};
const spanAt = (ink: IInk, y: number) => {
  const outs = outlineOf(ink).filter(([, own]) => Math.abs(own - y) < 0.4).map(([dx]) => dx);
  return { near: Math.min(...outs), far: Math.max(...outs) };
};

describe("양말", () => {
  const [leg, sock] = facesOf(inksOf("leg-r", {})) as [IInk, IInk];

  it("목에서 발목까지 종아리 윤곽을 빠짐없이 감싸고, 목은 종아리보다 조금만 두툼하다", () => {
    const top = boxOf([{ ...sock, stroke: undefined }]).top;
    for (let y = top + 1; y < M.ya; y += 0.5) {
      const [skin, cloth] = [spanAt(leg, y), spanAt(sock, y)];
      expect(cloth.far, `${y} 바깥`).toBeGreaterThan(skin.far);
      expect(cloth.near, `${y} 안쪽`).toBeLessThan(skin.near);
    }
    const [skin, cloth] = [spanAt(leg, top + 1), spanAt(sock, top + 1)];
    expect(cloth.far - skin.far).toBeLessThan(0.8);
    expect(skin.near - cloth.near).toBeLessThan(0.8);
  });
});
