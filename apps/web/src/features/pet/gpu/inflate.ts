/** 왼쪽 위부터 한 줄씩 담은 칸 묶음 */
export interface IGrid {
  width: number;
  height: number;
  data: Float32Array;
}

export const gridOf = (width: number, height: number): IGrid => ({ width, height, data: new Float32Array(width * height) });

/** 이보다 작은 칸은 더 줄이지 않고 바로 푼다 */
const COARSEST = 6;
/** 격자를 몇 번 훑을지. 가장 고운 격자는 칸이 많은 대신 앞 단계의 답이 이미 가까워서 덜 훑는다 */
const SWEEPS = { coarsest: 40, middle: 8, finest: 4 };
/** 한 번에 답보다 조금 더 옮겨서 적게 훑어도 가까워지게 한다 */
const PUSH = 1.3;

/** 네 칸을 평균해 반으로 줄인다 */
export const halve = ({ width, height, data }: IGrid): IGrid => {
  const half = gridOf(Math.ceil(width / 2), Math.ceil(height / 2));
  for (let y = 0; y < half.height; y++) {
    const below = y * 2 + 1 < height ? width : 0;
    for (let x = 0; x < half.width; x++) {
      const i = y * 2 * width + x * 2;
      const right = x * 2 + 1 < width ? 1 : 0;
      half.data[y * half.width + x] = (data[i]! + data[i + right]! + data[i + below]! + data[i + right + below]!) / 4;
    }
  }
  return half;
};

/** 줄마다 채워진 칸의 처음과 끝. 비스듬한 조각은 네모의 대부분이 비어 있어서 이 사이만 훑는다 */
const spansOf = ({ width, height, data }: IGrid) => {
  const spans = new Int32Array(height * 2);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let from = 0;
    let to = width;
    while (from < to && data[row + from] === 0) from += 1;
    while (to > from && data[row + to - 1] === 0) to -= 1;
    spans[y * 2] = from;
    spans[y * 2 + 1] = to;
  }
  return spans;
};

/** 반으로 줄인 칸의 답을 원래 크기로 늘린다. 칸이 두 배 넓으면 부푼 값은 네 배가 된다 */
const spread = (from: IGrid, to: IGrid, spans: Int32Array) => {
  for (let y = 0; y < to.height; y++) {
    const v = Math.min(from.height - 1, Math.max(0, y / 2 - 0.25));
    const top = Math.floor(v);
    const bottom = Math.min(from.height - 1, top + 1);
    const fy = v - top;
    for (let x = spans[y * 2]!, end = spans[y * 2 + 1]!; x < end; x++) {
      const u = Math.min(from.width - 1, Math.max(0, x / 2 - 0.25));
      const left = Math.floor(u);
      const right = Math.min(from.width - 1, left + 1);
      const fx = u - left;
      const high = from.data[top * from.width + left]! * (1 - fx) + from.data[top * from.width + right]! * fx;
      const low = from.data[bottom * from.width + left]! * (1 - fx) + from.data[bottom * from.width + right]! * fx;
      to.data[y * to.width + x] = (high * (1 - fy) + low * fy) * 4;
    }
  }
};

const solve = (mask: IGrid, roundness: number, isFinest = true): IGrid => {
  const { width, height, data: open } = mask;
  const grid = gridOf(width, height);
  const spans = spansOf(mask);
  const isCoarsest = Math.min(width, height) <= COARSEST;
  if (!isCoarsest) spread(solve(halve(mask), roundness / 2, false), grid, spans);
  const { data } = grid;
  const pull = PUSH / (1 + 1 / (roundness * roundness));
  // 체스판의 흰 칸과 검은 칸을 번갈아 푼다. 바로 앞 칸의 답을 기다리지 않아서 차례로 푸는 것보다 세 배 빠르다.
  for (let half = (isCoarsest ? SWEEPS.coarsest : isFinest ? SWEEPS.finest : SWEEPS.middle) * 2; half > 0; half--)
    for (let y = 1; y < height - 1; y++) {
      const row = y * width;
      const from = Math.max(1, spans[y * 2]!);
      const end = row + Math.min(width - 1, spans[y * 2 + 1]!);
      for (let i = row + from + ((from + y + half) & 1); i < end; i += 2) {
        const next = data[i]! * (1 - PUSH) + open[i]! * ((data[i - 1]! + data[i + 1]! + data[i - width]! + data[i + width]!) / 4 + 1) * pull;
        data[i] = next > 0 ? next : 0;
      }
    }
  return grid;
};

/**
 * 납작한 조각을 풍선처럼 부풀린 높이(칸 단위). mask는 조각이 칸을 덮은 정도(0~1)이고 맨 바깥 한 줄은 비워 둔다.
 * 가장자리가 0이고 라플라시안이 일정한 막을 풀어서 제곱근을 씌우면 원은 반구가 되고, 가는 끈은 둥근 줄이 된다.
 * roundness를 주면 막을 바닥으로 당기는 힘을 더해서, 넓은 조각은 가장자리만 그 반지름으로 둥글고 가운데가 평평하다
 */
export const inflate = (mask: IGrid, roundness = Infinity): IGrid => {
  const grid = solve(mask, roundness);
  const { data } = grid;
  for (let i = 0; i < data.length; i++) data[i] = Math.sqrt(data[i]!);
  return grid;
};

const blurLines = (from: Float32Array, to: Float32Array, count: number, length: number, step: number, stride: number, radius: number) => {
  const size = radius * 2 + 1;
  for (let line = 0; line < count; line++) {
    const start = line * stride;
    let sum = 0;
    for (let k = 0; k <= Math.min(radius, length - 1); k++) sum += from[start + k * step]!;
    for (let k = 0; k < length; k++) {
      to[start + k * step] = sum / size;
      if (k + radius + 1 < length) sum += from[start + (k + radius + 1) * step]!;
      if (k - radius >= 0) sum -= from[start + (k - radius) * step]!;
    }
  }
};

/** 바깥은 0으로 보고 번지게 한다. 네모 평균을 세 번 겹치면 가우시안에 가깝다 */
export const blur = ({ width, height, data }: IGrid, radius: number): IGrid => {
  const r = Math.max(1, Math.round(radius));
  let from = Float32Array.from(data);
  let to = new Float32Array(data.length);
  for (let pass = 0; pass < 3; pass++) {
    blurLines(from, to, height, width, 1, width, r);
    [from, to] = [to, from];
    blurLines(from, to, width, height, width, 1, r);
    [from, to] = [to, from];
  }
  return { width, height, data: from };
};
