/** 손잡이가 가운데에서 벗어날 수 있는 거리(px). 이만큼 밀면 가장 빠르게 걷는다 */
export const STICK_REACH = 40;
/** 이보다 조금 민 것은 손가락 떨림으로 보고 움직이지 않는다 */
const DEAD_ZONE = 7;
/** 손가락이 이만큼 움직이면 누르기가 아니라 끌기다 */
const SLOP = 9;
/** 움직이지 않고 이만큼 누르고 있어도 조이스틱이 나온다(ms). 톡 누를 때는 이보다 먼저 떼서 나오지 않는다 */
const HOLD_MS = 220;
/** 이보다 오래 누르고 있다가 뗀 것은 누르기로 치지 않는다(ms) */
const TAP_MS = 500;
/** 손가락이 이보다 멀어지면 가운데가 따라온다. 멀리 끌고 간 뒤에도 조금만 되돌리면 바로 돌아선다 */
const TETHER = 56;
/** 막 밀기 시작했을 때의 세기. 0부터 올리면 손가락보다 늦게 따라오는 것처럼 느껴진다 */
const FIRST_POWER = 0.3;

export interface IStickSpot {
  /** 조이스틱의 가운데 */
  x: number;
  y: number;
  /** 가운데에서 손잡이까지 */
  dx: number;
  dy: number;
}

interface IHold {
  id: number;
  from: { x: number; y: number };
  center: { x: number; y: number };
  since: number;
  isShown: boolean;
  /** 걷게 했거나 많이 움직여서, 떼어도 누르기가 아니다 */
  isDrag: boolean;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * 만나기 풍경에 댄 손가락 하나를 누르기와 끌기로 가른다. 좌표는 풍경 왼쪽 위에서 잰다.
 * 누른 자리가 조이스틱의 가운데라서 끌기 시작한 만큼 바로 걷는다. 다른 손가락이 더 닿아도 처음 손가락만 본다
 */
export const createStick = ({
  canSteer,
  onSteer,
  onTap,
  onDraw,
  now = () => performance.now(),
}: {
  /** 거짓이면 끌어도 걷지 않고 누르기만 받는다 */
  canSteer: () => boolean;
  /** 방향과 세기를 길이 0부터 1 사이로 넘긴다. 손을 떼면 0, 0이다 */
  onSteer: (dx: number, dy: number) => void;
  onTap: (x: number, y: number) => void;
  /** 조이스틱을 그릴 자리. 없으면 감춘다 */
  onDraw: (spot: IStickSpot | undefined) => void;
  now?: () => number;
}) => {
  let hold: IHold | undefined;

  const show = () => {
    if (!hold || hold.isShown || !canSteer()) return;
    hold.isShown = true;
    onDraw({ ...hold.center, dx: 0, dy: 0 });
  };

  const end = () => {
    const ended = hold;
    if (!ended) return undefined;
    hold = undefined;
    clearTimeout(ended.timer);
    if (ended.isShown) {
      onDraw(undefined);
      // 누르기만 했을 때 멈추라고 하면 방금 누른 자리로 걷던 것까지 멈춘다.
      if (ended.isDrag) onSteer(0, 0);
    }
    return ended;
  };

  return {
    down(id: number, x: number, y: number) {
      if (hold) return;
      hold = { id, from: { x, y }, center: { x, y }, since: now(), isShown: false, isDrag: false, timer: setTimeout(show, HOLD_MS) };
    },
    move(id: number, x: number, y: number) {
      if (hold?.id !== id) return;
      if (!hold.isShown) {
        if (Math.hypot(x - hold.from.x, y - hold.from.y) < SLOP) return;
        hold.isDrag = true;
        show();
        if (!hold.isShown) return;
      }
      const { center } = hold;
      let [dx, dy] = [x - center.x, y - center.y];
      const far = Math.hypot(dx, dy);
      if (far > TETHER) {
        const pull = 1 - TETHER / far;
        center.x += dx * pull;
        center.y += dy * pull;
        [dx, dy] = [x - center.x, y - center.y];
      }
      const length = Math.hypot(dx, dy);
      const shown = length > STICK_REACH ? STICK_REACH / length : 1;
      onDraw({ ...center, dx: dx * shown, dy: dy * shown });
      if (length < DEAD_ZONE) {
        if (hold.isDrag) onSteer(0, 0);
        return;
      }
      hold.isDrag = true;
      const power = Math.min(1, FIRST_POWER + ((1 - FIRST_POWER) * (length - DEAD_ZONE)) / (STICK_REACH - DEAD_ZONE));
      onSteer((dx / length) * power, (dy / length) * power);
    },
    up(id: number) {
      if (hold?.id !== id) return;
      const { from, since, isDrag } = end()!;
      if (!isDrag && now() - since < TAP_MS) onTap(from.x, from.y);
    },
    /** 브라우저가 손짓을 가져갔을 때 */
    cancel(id: number) {
      if (hold?.id === id) end();
    },
    /** 창이 뜨거나 장소를 옮겨서 손을 뗀 것으로 본다. 화면에 남아 있는 손가락은 떼었다 다시 대야 듣는다 */
    drop() {
      end();
    },
  };
};
