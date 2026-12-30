import { smoothstep } from "@/features/pet/gpu/lightOnce";
import type { IGlow } from "./venuePieces";
import { DEPTH } from "./venues";

/** 등불이 눕히는 그림자의 수와 가장 짙을 때의 진하기 */
const LAMP_CASTS = 2;
const LAMP_CAST_STRENGTH = 0.46;
/** 등이 비추는 거리를 번지는 반지름으로 나눈 값 */
const LAMP_CAST_REACH = 2.6;

/** 등불을 등지고 눕는 그림자. 등과 나란히 서면 옆으로, 등보다 앞에 서면 화면 아래로 뻗는다 */
export const lampCasts = (lamps: readonly IGlow[], x: number, ground: number) =>
  lamps
    .map(lamp => {
      const [dx, dy] = [x - lamp.x, (ground - lamp.ground!) * DEPTH];
      const far = Math.hypot(dx, dy);
      const near = Math.max(0, 1 - far / (lamp.r * LAMP_CAST_REACH));
      const long = Math.min(0.95, 0.3 + far / 260) / Math.max(1, far);
      const down = (dy * long) / DEPTH;
      // 옆에서 비추면 그림자가 선처럼 얇아져서 조금은 눕힌다.
      return { across: dx * long, down: Math.abs(down) < 0.1 ? (down < 0 ? -0.1 : 0.1) : down, strength: Math.min(1, lamp.strength * 1.4) * Math.sqrt(near) * smoothstep(8, 50, far) * LAMP_CAST_STRENGTH };
    })
    .filter(({ strength }) => strength > 0.02)
    .sort((a, b) => b.strength - a.strength)
    .slice(0, LAMP_CASTS);
