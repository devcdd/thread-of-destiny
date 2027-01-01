import type { IBox, IPoint, TWarp } from "@/features/pet/ink";
import type { ISheet } from "./bake";
import type { Gpu, IOwnMesh, IProgram, ITarget, ITexture, TBlend, TRange, TUniforms } from "./gl";

/** 구운 그림 한 장. 격자 메시의 꼭짓점을 옮겨 그림째로 휘어 그린다 */
export interface ISprite {
  box: IBox;
  paint: ITexture;
  relief: ITexture;
  soft: ITexture;
  mesh: IOwnMesh;
  columns: number;
  rows: number;
  /** 두 겹으로 겹친 세로줄의 첫 줄. 이 줄과 다음 줄 사이에는 면이 없다 */
  seam?: number;
  /** 꼭짓점마다 그림 좌표 x, y */
  rest: Float32Array;
  /** 꼭짓점마다 화면 좌표 x, y와 그림이 돌고 늘어난 정도(야코비안) */
  live: Float32Array;
}

/** 휘는 그림의 격자 간격. 관절에서 크게 꺾이는 팔다리만 더 촘촘하게 넘긴다 */
const GRID = 12;

/** 세로줄의 자리. cut을 주면 그 자리에 줄을 둘 겹쳐서 양쪽을 따로 옮길 수 있게 한다 */
const columnsOf = (left: number, right: number, step: number, cut?: number) => {
  const spread = (from: number, to: number) => {
    const count = Math.max(1, Math.round((to - from) / step));
    return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
  };
  if (cut === undefined) return { xs: spread(left, right) };
  const before = spread(left, cut - CUT_GAP);
  return { xs: [...before, ...spread(cut + CUT_GAP, right)], seam: before.length - 1 };
};
/** 겹친 두 줄이 어느 쪽인지 warp가 x로 가려낼 만큼만 떼어 둔다 */
const CUT_GAP = 0.001;

/** 위에서 아래로 나눈 가로줄의 자리. dense를 주면 bottom까지는 step으로, 그 아래는 rest로 나눈다 */
const rowsOf = (top: number, bottom: number, step: number, dense?: IDense) => {
  const ys = [top];
  const spread = (to: number, by: number) => {
    const from = ys.at(-1)!;
    const count = Math.max(1, Math.round((to - from) / by));
    for (let i = 1; i <= count; i++) ys.push(from + ((to - from) * i) / count);
  };
  if (dense && dense.bottom > top && dense.bottom < bottom) {
    spread(dense.bottom, step);
    spread(bottom, dense.rest);
  } else spread(bottom, dense && dense.bottom <= top ? dense.rest : step);
  return ys;
};
/** 그림의 위쪽만 크게 휠 때 촘촘하게 나눌 높이와, 그 아래를 나눌 간격 */
interface IDense {
  bottom: number;
  rest: number;
}

/** cut은 그림을 세로로 가르는 x다. 두 가랑이처럼 따로 움직이는 것이 한 장에 있으면 그 사이의 격자가 늘어나 번진다 */
export const createSprite = (gpu: Gpu, { box, paint, relief, soft }: ISheet, step = GRID, cut?: number, dense?: IDense): ISprite => {
  const ys = rowsOf(box.top, box.bottom, step, dense);
  const { xs, seam } = columnsOf(box.left, box.right, step, cut);
  const nx = xs.length - 1;
  const ny = ys.length - 1;
  const rest = new Float32Array((nx + 1) * (ny + 1) * 2);
  for (const [row, y] of ys.entries()) for (const [column, x] of xs.entries()) rest.set([x, y], (row * xs.length + column) * 2);
  const indices = new Uint16Array((seam === undefined ? nx : nx - 1) * ny * 6);
  for (let y = 0, i = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      if (x === seam) continue;
      const a = y * (nx + 1) + x;
      const b = a + nx + 1;
      indices.set([a, a + 1, b, b, a + 1, b + 1], i);
      i += 6;
    }
  return spriteOf(gpu, { box, paint, relief, soft }, rest, indices, { columns: nx, rows: ny, seam });
};

/** 구운 그림을 정해 둔 격자에 입힌다 */
export const spriteOf = (gpu: Gpu, { box, paint, relief, soft }: ISheet, rest: Float32Array, indices: Uint16Array, grid: Pick<ISprite, "columns" | "rows" | "seam">): ISprite => {
  const live = new Float32Array((rest.length / 2) * 6);
  const picture = gpu.picture(paint);
  // 사파리는 다 쓴 canvas의 메모리를 한참 뒤에야 거둬서, 여러 벌을 구우면 한도를 넘는다.
  paint.width = paint.height = 0;
  return {
    box,
    paint: picture,
    relief: gpu.values(relief),
    soft: gpu.values(soft),
    mesh: gpu.mesh([{ data: rest, sizes: [2] }, { data: live, sizes: [2, 4], isDynamic: true }], indices),
    ...grid,
    rest,
    live,
  };
};

export const dropSprite = (gpu: Gpu, { paint, relief, soft, mesh }: ISprite) => {
  for (const texture of [paint, relief, soft]) gpu.dropTexture(texture);
  mesh.drop();
};

/** 한 프레임에 굽는 시간(ms). 다 쓰면 남은 그림은 다음 프레임에 굽는다 */
const BAKE_MS = 6;

/** 한꺼번에 굽느라 화면이 멈추지 않게 프레임마다 굽는 시간을 나눈다 */
export const createKiln = () => {
  let spent = 0;
  let allowance = BAKE_MS;
  let isShort = false;
  return {
    /** 이번 프레임에 시간이 남았을 때만 굽는다 */
    bake<T>(make: () => T): T | undefined {
      if (spent >= allowance) {
        isShort = true;
        return undefined;
      }
      const from = performance.now();
      const made = make();
      spent += performance.now() - from;
      return made;
    },
    /** 이번 프레임에 미룬 그림이 있는지 */
    get isShort() {
      return isShort;
    },
    /** 프레임을 시작할 때 부른다. 앞 장면이 화면을 덮고 있으면 움직이는 것이 없어서 더 오래 굽는다 */
    refill(isCovered = false) {
      spent = 0;
      allowance = isCovered ? BAKE_MS * 3 : BAKE_MS;
      isShort = false;
    },
  };
};
export type TKiln = ReturnType<typeof createKiln>;

/**
 * 구운 그림을 이름으로 찾아 쓰고, 오래 안 쓴 것부터 지운다. 이번 프레임에 쓴 것은 지우지 않는다.
 * 옷이나 가구를 이것저것 바꿔 보는 동안에는 앞의 것이 남아 있어서 되돌리면 바로 그려진다
 */
export const createSpriteCache = (gpu: Gpu, kiln: TKiln, limit: number) => {
  const kept = new Map<string, { sprite: ISprite; usedAt: number }>();
  let now = 0;
  return {
    /** 없으면 굽는다. 이번 프레임에 구울 시간이 없으면 비운다 */
    get(key: string, make: () => ISprite): ISprite | undefined {
      const cached = kept.get(key);
      if (cached) {
        cached.usedAt = now;
        return cached.sprite;
      }
      const sprite = kiln.bake(make);
      if (sprite) kept.set(key, { sprite, usedAt: now });
      return sprite;
    },
    /** 한 프레임을 다 그린 뒤에 부른다 */
    sweep() {
      if (kept.size > limit)
        for (const [key, { sprite, usedAt }] of [...kept].sort(([, a], [, b]) => a.usedAt - b.usedAt)) {
          if (kept.size <= limit || usedAt === now) break;
          dropSprite(gpu, sprite);
          kept.delete(key);
        }
      now += 1;
    },
  };
};

const at: IPoint = { x: 0, y: 0 };

/** 꼭짓점을 warp대로 옮긴다. 이웃한 꼭짓점 사이의 차이로 그 자리가 얼마나 돌고 늘어났는지도 잰다 */
export const bendSprite = ({ columns, rows, seam = -1, rest, live, mesh }: ISprite, warp: TWarp) => {
  const across = columns + 1;
  for (let i = 0; i < rest.length / 2; i++) {
    warp(rest[i * 2]!, rest[i * 2 + 1]!, at);
    live[i * 6] = at.x;
    live[i * 6 + 1] = at.y;
  }
  for (let y = 0, i = 0; y <= rows; y++)
    for (let x = 0; x <= columns; x++, i++) {
      const left = x > 0 && x !== seam + 1 ? i - 1 : i;
      const right = x < columns && x !== seam ? i + 1 : i;
      const up = y > 0 ? i - across : i;
      const down = y < rows ? i + across : i;
      const dx = rest[right * 2]! - rest[left * 2]!;
      const dy = rest[down * 2 + 1]! - rest[up * 2 + 1]!;
      live[i * 6 + 2] = (live[right * 6]! - live[left * 6]!) / dx;
      live[i * 6 + 3] = (live[right * 6 + 1]! - live[left * 6 + 1]!) / dx;
      live[i * 6 + 4] = (live[down * 6]! - live[up * 6]!) / dy;
      live[i * 6 + 5] = (live[down * 6 + 1]! - live[up * 6 + 1]!) / dy;
    }
  mesh.update(1, live);
};

export const rectOf = ({ left, top, right, bottom }: IBox) => [left, top, right - left, bottom - top] as const;

export const drawSprite = (gpu: Gpu, program: IProgram, target: ITarget | undefined, sprite: ISprite, uniforms: TUniforms, blend: TBlend = "over", range?: TRange) =>
  gpu.draw(program, target, { u_paint: sprite.paint, u_relief: sprite.relief, u_soft: sprite.soft, u_box: rectOf(sprite.box), u_reliefBox: rectOf(sprite.box), u_shift: [0, 0], ...uniforms }, { blend, mesh: sprite.mesh, range });
