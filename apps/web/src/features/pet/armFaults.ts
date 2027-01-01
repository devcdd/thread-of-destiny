import { ARM_POSES, EYE, HANDS, M, MOUTH_Y, NOSE_Y, SHOULDER } from "./body.js";
import type { IPoint } from "./ink";
import type * as Rig from "./rig";

/** 팔이 어색하게 보이는 프레임을 가려낸다. 테스트와 갤러리의 arms 명령이 같이 쓰고 앱은 쓰지 않는다 */

/** cover는 손이나 아래팔이 눈, 코, 입을 가린 것이고, stick은 위팔과 아래팔이 거의 겹쳐 막대 하나로 보이는 것이고, droop은 어깨보다 높이 든 팔꿈치에서 아래팔이 늘어진 것이다 */
export type TArmFault = "cover" | "stick" | "droop";
/** 아래팔의 축이 눈, 코, 입에 이보다 가까우면 소매가 덮는다 */
const COVERED_WITHIN = 5;
/** 위팔과 아래팔이 이보다 좁게 접히면 막대로 보인다(rad) */
const STICK_WITHIN = 0.42;
/** 팔꿈치를 옆구리에 붙이고 접은 팔은 얼굴에 손을 댄 자연스러운 모습이라, 위팔을 아래에서 이보다 벌린 것만 본다(rad) */
const STICK_RAISED = 0.9;
/** 팔꿈치가 어깨보다 이만큼 높고 손끝이 팔꿈치보다 이만큼 낮으면 늘어진 팔이다 */
const DROOP_ABOVE = 5;
const DROOP_BELOW = 4;
const FACE: readonly (readonly [part: string, x: number, y: number])[] = [["eye", EYE[0]!, EYE[1]!], ["eye", 200 - EYE[0]!, EYE[1]!], ["mouth", 100, NOSE_Y], ["mouth", 100, MOUTH_Y]];
/** 얼굴을 지나는 손은 손가락이 먼저 가린다 */
const FINGER_TIP = [HANDS.down[0]!, HANDS.down[1]! + M.hl * 0.4] as const;

const apartFrom = (point: IPoint, from: IPoint, to: IPoint) => {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const k = Math.min(1, Math.max(0, ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(point.x - from.x - dx * k, point.y - from.y - dy * k);
};

/** 그 팔이 지금 어색하게 보이는 까닭. 물건을 든 팔은 물건에 맞춰 접혀 있어서 보지 않는다 */
export const armFaultOf = ({ armOf, armPlacer, frontArmsOf, warpOf }: Pick<typeof Rig, "armOf" | "armPlacer" | "frontArmsOf" | "warpOf">, figure: Rig.IFigure, pose: Rig.IPose, place: Rig.IPlace, isRight: boolean): TArmFault | undefined => {
  if (figure.arms[isRight ? 1 : 0] !== "down") return undefined;
  const part = isRight ? "arm-r" : "arm-l";
  const spotOf = (name: string, x: number, y: number) => {
    const out = { x: 0, y: 0 };
    warpOf(name, figure, pose, place)(x, y, out);
    return { x: out.x / place.scale, y: out.y / place.scale };
  };
  const [elbow, tip] = [ARM_POSES.down.elbow, FINGER_TIP].map(([x, y]) => spotOf(part, isRight ? 200 - x! : x!, y!)) as [IPoint, IPoint];
  // 그려진 어깨는 솔기를 따라 옮겨 다녀서, 팔이 도는 관절의 자리로 잰다.
  const joint = { x: 0, y: 0 };
  armPlacer(pose, place, isRight)(armOf(figure, pose, isRight)?.bones.shoulder ?? { x: SHOULDER[0]!, y: SHOULDER[1]! }, joint);
  const shoulder = { x: joint.x / place.scale, y: joint.y / place.scale };
  if (!figure.isBack && frontArmsOf(figure, pose).includes(part) && FACE.some(([name, x, y]) => apartFrom(spotOf(name, x, y), elbow, tip) < COVERED_WITHIN)) return "cover";
  if (elbow.y < shoulder.y - DROOP_ABOVE && tip.y > elbow.y + DROOP_BELOW) return "droop";
  const [up, down] = [Math.atan2(shoulder.y - elbow.y, shoulder.x - elbow.x), Math.atan2(tip.y - elbow.y, tip.x - elbow.x)];
  const isRaised = Math.abs(Math.atan2(elbow.x - shoulder.x, elbow.y - shoulder.y)) > STICK_RAISED;
  return isRaised && Math.abs(Math.atan2(Math.sin(up - down), Math.cos(up - down))) < STICK_WITHIN ? "stick" : undefined;
};
