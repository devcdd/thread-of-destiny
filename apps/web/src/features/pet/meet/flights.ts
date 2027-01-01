import type { IToss } from "@/features/pet/routine";
import type { IPoint } from "@/features/pet/ink";
import { clamp } from "@/features/pet/timing";
import type { TStillKiln } from "./stillKiln";
import { contactShadow, type IDrawable } from "./venuePieces";

/** 안무에서 손을 떠난 물건을 장소의 바닥까지 날린다. 두 사람이 던진 것을 같이 들고 있고, 떨어지면 부른 쪽이 효과를 낸다 */

interface IFlight extends IToss {
  t: number;
  onLand: (isSilent: boolean) => void;
}

/** 손을 막 떠난 물건을 던진 사람보다 앞에 그리는 동안. 던진 쪽이 날아가는 쪽보다 앞에 서 있어도 몸에 가리지 않는다 */
const IN_HAND = 0.22;
/** 날아온 길에 남는 흰 꼬리의 굵기. 작은 돌은 꼬리가 없으면 작은 화면에서 어디로 갔는지 보이지 않는다 */
const TAIL_WIDTH = 4;
const SHADOW = { rx: 9, ry: 3, strength: 0.3 };

/** 날아가는 물건이 share(0에서 1)만큼 갔을 때의 자리. lift는 바닥에서 뜬 높이다 */
export const flightAt = ({ from, ground, to, arc, angle, spin, seconds }: IToss, share: number) => {
  const u = clamp(share, 0, 1);
  return {
    x: from.x + (to.x - from.x) * u,
    ground: ground + (to.ground - ground) * u,
    lift: Math.max(0, (ground - from.y) * (1 - u) + 4 * arc * u * (1 - u)),
    angle: angle + spin * seconds * u,
  };
};

const drawTail = (ctx: CanvasRenderingContext2D, flight: IFlight) => {
  const [head, middle, end] = [0, 0.5, 1].map(back => {
    const { x, ground, lift } = flightAt(flight, (flight.t - flight.tail * back) / flight.seconds);
    return { x, y: ground - lift };
  }) as [IPoint, IPoint, IPoint];
  const long = Math.hypot(head.x - end.x, head.y - end.y);
  if (long < 4) return;
  const half = (TAIL_WIDTH * flight.scale) / 2;
  const [nx, ny] = [((head.y - end.y) / long) * half, ((end.x - head.x) / long) * half];
  ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
  ctx.beginPath();
  ctx.moveTo(head.x + nx, head.y + ny);
  ctx.quadraticCurveTo(middle.x, middle.y, end.x, end.y);
  ctx.quadraticCurveTo(middle.x, middle.y, head.x - nx, head.y - ny);
  ctx.fill();
};

export const createFlights = () => {
  let flights: IFlight[] = [];
  return {
    get isBusy() {
      return flights.length > 0;
    },
    add(toss: IToss, onLand: IFlight["onLand"]) {
      flights = [...flights, { ...toss, t: 0, onLand }];
    },
    update(dt: number) {
      for (const flight of flights) flight.t += dt;
      const landed = flights.filter(({ t, seconds }) => t >= seconds);
      if (landed.length === 0) return;
      flights = flights.filter(({ t, seconds }) => t < seconds);
      for (const { onLand } of landed) onLand(false);
    },
    /** 장소를 떠날 때 떠 있던 것을 소리 없이 내려놓는다. 효과까지 버리면 두 화면의 상태가 어긋난다 */
    settle() {
      const left = flights;
      flights = [];
      for (const { onLand } of left) onLand(true);
    },
    drawables: (kiln: TStillKiln): IDrawable[] =>
      flights.flatMap(flight => {
        const { art, t, seconds, scale, ground: own } = flight;
        const { x, ground, lift, angle } = flightAt(flight, t / seconds);
        const near = clamp(1 - lift / 190, 0.35, 1);
        return [
          { ground: ground - 0.2, draw: (ctx: CanvasRenderingContext2D) => contactShadow(ctx, x, ground, SHADOW.rx * scale * near, SHADOW.ry * scale * near, SHADOW.strength * near) },
          {
            ground: t / seconds < IN_HAND ? Math.max(ground, own) + 1.6 : ground,
            draw(ctx: CanvasRenderingContext2D) {
              drawTail(ctx, flight);
              ctx.save();
              ctx.translate(x, ground - lift);
              ctx.rotate(angle);
              ctx.scale(scale, scale);
              kiln.draw(ctx, art.inks);
              ctx.restore();
            },
          },
        ];
      }),
  };
};

export type TFlights = ReturnType<typeof createFlights>;
