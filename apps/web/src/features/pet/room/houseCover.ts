import { createHomeShell } from "@/features/pet/meet/homeShell";
import { houseLookOf } from "@/features/pet/meet/venueLayout";
import { BAKE_RATIO } from "@/features/pet/meet/venuePieces";
import type { TSky } from "@/features/pet/stageRoom";
import { HOME_ROOM } from "./homePlan";
import type { IRoomLook } from "./roomPlan";

/** 방 전체를 볼 때 방 둘레를 덮는 집 밖 그림. 폭이 넓은 방을 세로로 긴 화면에 다 넣으면 위아래가 비어서, 만나기와 집 꾸미기처럼 집을 잘라 본 단면으로 채운다 */

/** 방 전체 보기에서 화면에 다 들어와야 하는 범위. 지붕 끝부터 마당의 꽃까지다 */
export const HOUSE_AREA = { left: HOME_ROOM.left - 26, right: HOME_ROOM.right + 26, top: -540, bottom: 580 } as const;

/** 구름과 나무는 천천히 움직여서 띄엄띄엄 다시 그린다. 비와 눈은 끊겨 보이지 않게 더 자주 그린다 */
const DRAW_SECONDS = 0.066;
const DRAW_SECONDS_LIVELY = 0.033;

/** 화면에서 그림 원점이 놓이는 자리(px)와 그림 한 칸의 크기(px) */
export interface ICoverSpot {
  x: number;
  y: number;
  zoom: number;
}

export const createHouseCover = (canvas: HTMLCanvasElement) => {
  const ctx = canvas.getContext("2d")!;
  let shell: ReturnType<typeof createHomeShell> | undefined;
  let shellKey = "";
  /** 그려 둔 그림의 구도와 크기 */
  let drawn: ICoverSpot | undefined;
  let size = "";
  let isLively = false;
  let since = 0;
  let isShown = false;
  /** 굽는 데 쓸 시간이 모자라 평평하게 그렸거나 건너뛴 그림이 남아 있는지 */
  let isUnbaked = false;
  /** 지금 집 밖 그림을 한 번이라도 구웠는지. 구워 둔 것은 숨긴 뒤에도 남겨서 다시 들어올 때 바로 쓴다 */
  let isBaked = false;

  const paint = ({ x, y, zoom }: ICoverSpot, ratio: number) => {
    const k = ratio * zoom;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, x * ratio, y * ratio);
    const view = { left: -x / zoom, right: (canvas.width / ratio - x) / zoom, top: -y / zoom, bottom: (canvas.height / ratio - y) / zoom };
    shell!.drawCornice(ctx);
    shell!.drawOutside(ctx, view);
    isUnbaked = shell!.kiln.takeWaiting();
  };

  const hide = () => {
    if (!isShown) return;
    isShown = false;
    canvas.style.visibility = "hidden";
    // 안 보이는 동안 화면 크기만 한 메모리를 쥐고 있지 않게 줄인다.
    canvas.width = canvas.height = 1;
    size = "";
    drawn = undefined;
  };

  return {
    /** 아직 다 굽지 못한 그림이 있어서 이어서 그려야 하는지 */
    get isBusy() {
      return isShown && isUnbaked;
    },
    /**
     * whole은 방 전체를 볼 때의 구도, now는 지금 구도다. 구도를 옮기는 동안에는 다시 그리지 않고 whole로 그려 둔 그림을 늘려서 맞춘다.
     * alpha가 0이면 숨기고, hole이 있으면 그 동그라미 안만 보인다
     */
    show({ look, sky, whole, now, width, height, ratio, alpha, hole, dt }: { look: IRoomLook; sky: TSky | null | undefined; whole: ICoverSpot; now: ICoverSpot; width: number; height: number; ratio: number; alpha: number; hole: { x: number; y: number; radius: number } | undefined; dt: number }) {
      if (alpha <= 0) return hide();
      const key = JSON.stringify([look.curtain, sky?.kind, sky?.night, sky?.golden]);
      if (key !== shellKey) {
        shellKey = key;
        shell?.release();
        isBaked = false;
        shell = createHomeShell({ span: [HOME_ROOM.left, HOME_ROOM.right], doorX: HOME_ROOM.door.x, floorEdge: HOME_ROOM.edge, roof: houseLookOf(look, false).roof, sky });
        isLively = sky?.kind === "rain" || sky?.kind === "snow";
        drawn = undefined;
      }
      const nextSize = [width, height, ratio].join();
      if (nextSize !== size) {
        size = nextSize;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
        drawn = undefined;
      }
      shell!.update(dt);
      since += dt;
      const k = now.zoom / whole.zoom;
      const isSettled = Math.abs(k - 1) < 1e-4 && Math.abs(now.x - whole.x) < 0.5 && Math.abs(now.y - whole.y) < 0.5;
      // 지붕 하나를 굽는 데도 몇 프레임이 밀려서, 구도를 옮기는 동안에는 굽지 않고 평평하게 그렸다가 멈춘 뒤에 굽는다.
      const isBaking = isSettled || isBaked;
      if (isBaking) shell!.resize(Math.min(ratio * whole.zoom, BAKE_RATIO));
      isBaked = isBaking;
      const isMoved = !drawn || drawn.x !== whole.x || drawn.y !== whole.y || drawn.zoom !== whole.zoom;
      if (isMoved || (isUnbaked && isBaking) || since >= (isLively ? DRAW_SECONDS_LIVELY : DRAW_SECONDS)) {
        since = 0;
        drawn = whole;
        paint(whole, ratio);
      }
      canvas.style.transform = isSettled ? "" : `translate(${(now.x - whole.x * k).toFixed(2)}px, ${(now.y - whole.y * k).toFixed(2)}px) scale(${k.toFixed(5)})`;
      canvas.style.opacity = alpha >= 1 ? "" : alpha.toFixed(3);
      canvas.style.clipPath = hole ? `circle(${hole.radius.toFixed(1)}px at ${hole.x.toFixed(1)}px ${hole.y.toFixed(1)}px)` : "";
      canvas.style.visibility = "visible";
      isShown = true;
    },
    destroy() {
      shell?.release();
      canvas.width = canvas.height = 1;
    },
  };
};

export type THouseCover = ReturnType<typeof createHouseCover>;
