import type { IHeldArt } from "@/features/pet/heldProp";
import type { IPoint } from "@/features/pet/ink";
import type { ICarry, IHandShape, IMoves, THand, TPathKey } from "@/features/pet/routine";

/** 손바닥에서 그 점까지의 거리를 손을 따라 도는 carry의 x, y로 바꾼다 */
const offTo = (m: IMoves, hand: THand, at: IPoint) => {
  const palm = m.palm(hand);
  const [dx, dy] = [at.x - palm.x, at.y - palm.y];
  const [cos, sin] = [Math.cos(palm.angle), Math.sin(palm.angle)];
  const inward = (hand === "near") === m.side > 0 ? -1 : 1;
  return { x: inward * (dx * cos + dy * sin), y: dy * cos - dx * sin };
};

/** 손에서 떨어져 있는 것을 그림판의 한 점에 그린다. 두 손 사이를 오가는 것, 가게에서 손으로 건너오는 것, 젓가락 끝에 걸린 것에 쓴다. 팔과 같은 차례로 그려서 얼굴 앞에 놓인다 */
export const float = (m: IMoves, hand: THand, art: IHeldArt, at: IPoint, { angle = 0, scale = 1 }: Pick<ICarry, "angle" | "scale"> = {}) => m.carry(hand, art, { ...offTo(m, hand, at), angle, scale, follow: 0, grip: "rest" });

/** 손에 쥔 막대의 끝이 그 점을 향하게 하는 carry의 angle. 그림은 끝이 위로 가게 그려 둔 것이다 */
export const aimAt = (m: IMoves, hand: THand, tip: IPoint) => {
  const palm = m.palm(hand);
  return m.side * Math.atan2(tip.x - palm.x, palm.y - tip.y);
};

/** 입술에서 밖으로 out, 아래로 down만큼 떨어진 점 */
export const byLips = (m: IMoves, down = 0, out = 0): IPoint => {
  const lips = m.mouth();
  return { x: lips.x + m.side * out, y: lips.y + down };
};

/** 손이 때마다 지날 길. 처음 때 전과 마지막 때 뒤에는 팔을 부르지 않고 내려 둔다. 몸이 도는 동안 내린 손까지 점을 따라가게 하면 팔꿈치가 앞뒤로 바뀌면서 튄다 */
export const guide = (m: IMoves, hand: THand, keys: readonly TPathKey[], shape?: IHandShape) => {
  if (m.t >= keys[0]![0] && m.t <= keys.at(-1)![0]) m.hand(hand, m.path(keys), shape);
};
