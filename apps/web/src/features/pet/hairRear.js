// 뒤에서 본 머리. 정면을 그린 조각(hairstyles/)을 그대로 겹쳐 같은 윤곽을 만들고, 뒤에서만 보이는 결과 묶은 자리만 여기서 그린다.
// 왼쪽과 오른쪽이 다른 머리는 뒤에서 보면 좌우가 바뀐다. 좌표와 도구는 hairTools.js를 본다.
import { M } from "./body.js";
import { BACK_UNDER, CROWN_CAP, flyOf, HAIR_BACK, HAIR_FRONT, mass, ornamentsOf, place, PRESS, SINK, styleOf, tonesOf } from "./hair.js";
import { HAIR_TOOLS, pressed } from "./hairTools.js";
import { NECK } from "./hairstyles/backLength.js";
import { bowOf, FOLDS, tailOf, tieOf, TIPS } from "./hairstyles/backTied.js";

const { arc, feather, mirror, shape, strand } = HAIR_TOOLS;

/** 뒤통수. 정수리에서 목덜미의 머리가 나는 선까지 덮는다 */
const SKULL = shape("M-1.08 0.38 C-1.2 0.04 -0.64 -0.165 0 -0.165 C0.64 -0.165 1.2 0.04 1.08 0.38 C1.07 0.54 1.0 0.64 0.88 0.72 L-0.88 0.72 C-1.0 0.64 -1.07 0.54 -1.08 0.38 Z");
/** 머리뼈에 붙는 짧은 머리의 뒤통수 */
const CLOSE_SKULL = shape("M-1.02 0.38 C-1.1 0.08 -0.6 -0.07 0 -0.07 C0.6 -0.07 1.1 0.08 1.02 0.38 C1.01 0.52 0.92 0.6 0.76 0.68 C0.62 0.76 0.56 0.86 0.42 0.88 Q0 0.92 -0.42 0.88 C-0.56 0.86 -0.62 0.76 -0.76 0.68 C-0.92 0.6 -1.01 0.52 -1.02 0.38 Z");
/** 묶어 올려 목덜미가 드러난 뒤통수. 머리가 나는 선이 가운데로 갈수록 내려온다 */
const SWEPT_SKULL = shape("M-1.06 0.38 C-1.2 0.04 -0.64 -0.165 0 -0.165 C0.64 -0.165 1.2 0.04 1.06 0.38 C1.05 0.52 0.98 0.62 0.84 0.7 C0.64 0.8 0.48 0.82 0.38 0.92 L0.27 0.85 L0.14 0.935 L0.03 0.86 L-0.1 0.945 L-0.22 0.85 L-0.38 0.92 C-0.48 0.82 -0.64 0.8 -0.84 0.7 C-0.98 0.62 -1.05 0.52 -1.06 0.38 Z");

/** 가마에서 머리의 둥근 면을 따라 퍼지는 결. [끝 x, 끝 y] */
const grainOf = (ends, [x, y] = [0.06, 0.02]) => ends.map(([endX, endY]) => strand(x + endX * 0.1, y + Math.abs(endX) * 0.02, endX, endY, -endX * 0.16));
const SHORT_GRAIN = [[-0.98, 0.3], [-0.72, 0.36], [-0.36, 0.3], [0.1, 0.34], [0.5, 0.32], [0.84, 0.36], [1.02, 0.24]];
const LONG_GRAIN = [[-1.06, 0.42], [-0.74, 0.62], [-0.36, 0.5], [0.12, 0.7], [0.5, 0.46], [0.86, 0.66], [1.08, 0.36]];

/** 층을 내 자른 짧은 뒷머리. 뒤통수의 윗층이 목덜미의 아랫층을 덮는다 */
const layersOf = () => {
  const row = (ends, top, width, options) => feather(ends.map(([x, y], i) => [arc(x * 1.04, top + Math.abs(x) * 0.02, x, y, -x * 0.05, x * 0.06), width, { frays: i % 2 ? [[0.07, -0.03, 0.55]] : [[-0.08, -0.04, 0.5]], hold: 0.3, run: 0.3, side: x > 0 ? 1 : -1, ...options }]));
  const low = row([[-0.82, 0.78], [0.84, 0.77], [-0.58, 0.85], [0.6, 0.86], [-0.32, 0.88], [0.34, 0.875], [0.02, 0.91]], 0.5, 0.36);
  const high = row([[-0.96, 0.57], [0.97, 0.56], [-0.66, 0.66], [0.68, 0.65], [-0.34, 0.69], [0.36, 0.7], [0.0, 0.72]], 0.26, 0.42, { rim: 0.26 });
  return { pieces: [...low.locks, ...high.locks], lines: low.lines, rims: high.rims };
};
const LAYERS = layersOf();
/** 바짝 깎은 목덜미의 짧은 결 */
const STUBBLE = [-0.62, -0.36, -0.1, 0.16, 0.42, 0.66].flatMap((x, i) => [strand(x, 0.5 + (i % 2) * 0.06, x * 0.97, 0.62 + (i % 2) * 0.05), strand(x + 0.13, 0.22 + (i % 3) * 0.05, x * 1.03 + 0.13, 0.33 + (i % 3) * 0.05)]);

/** 가운데로 탄 뒤 가르마 */
const PARTING = [strand(0.03, -0.1, 0.0, 0.84, 0.01)];
/** 양쪽으로 모아 빗은 결. to는 오른쪽에서 모이는 자리다 */
const combed = ([x, y], from) => [1, -1].flatMap((m) => from.map(([x0, y0, bend]) => strand(m * x0, y0, m * x, y, m * bend)));

/** 등 가운데를 덮는 가닥. 정면에서는 몸에 가려서 뒷머리 조각에 없다. hem은 끝의 높이고 bend는 굽이치는 정도다 */
const draped = ({ hem, half = 0.86, bend = 0 }) =>
  feather(
    Array.from({ length: 9 }, (_, i) => {
      const u = (i - 4) / 4;
      const x = u * half;
      const sway = bend * (i % 2 ? 1 : -1);
      return [arc(x * 0.9, 0.5, x * 1.02, hem + [0, 0.07, 0.03, 0.1][i % 4] * Math.min(1, hem - 0.5) - Math.abs(u) * 0.03, sway, -sway), 0.34, { frays: i % 2 ? [[0.07, -0.05, 0.5]] : [[-0.08, -0.06, 0.55]], hold: 0.72, run: 0.34, side: u > 0 ? 1 : -1 }];
    }),
  );
const SPINE_HAIR = { lob: { hem: 1.27 }, hush: { hem: 1.3, half: 0.7 }, layered: { hem: 1.56, half: 0.8 }, halfup: { hem: 1.74, half: 0.84 }, wavy: { hem: 1.66, half: 0.84, bend: 0.1 }, glam: { hem: 1.6, half: 0.9, bend: 0.14 } };
/** 목덜미를 기른 앞머리는 첫 조각이 몸 뒤에 숨는 밑판이라 끝이 일자다. 그것 대신 이 가닥을 늘어놓는다 */
const NAPE_HAIR = { leaf: { hem: 1.02, half: 0.66 }, wolf: { hem: 1.2, half: 0.84 }, mullet: { hem: 1.1, half: 0.86 }, longhair: { hem: 1.2, half: 0.84 } };
const filled = new Map(Object.entries({ ...SPINE_HAIR, ...NAPE_HAIR }).map(([name, made]) => [name, draped(made)]));
const NECK_FILL = mirror([shape(NECK)])[0];

const loose = (b, back) => {
  const fill = filled.get(back);
  const made = SPINE_HAIR[back];
  // 구불거리는 가닥 사이로 등이 점처럼 비치지 않게 안쪽을 채운다.
  const lining = made ? [shape(`M-0.8 0.6 L0.8 0.6 L${made.half ?? 0.86} ${made.hem - 0.3} L${-(made.half ?? 0.86)} ${made.hem - 0.3} Z`)] : [];
  return { plain: [SKULL, ...lining, ...(b.back ?? []).filter((d) => !fill || d !== NECK_FILL), ...(fill?.locks ?? []), ...(b.drape ?? [])], lines: [...grainOf(LONG_GRAIN), ...(b.backLines ?? []), ...(fill?.lines ?? [])], rims: b.rims, fly: b.fly };
};

/** 뒷머리마다 뒤에서 본 모습. b는 정면을 그릴 때의 조각이고 좌우는 이미 뒤집었다. 적지 않은 것은 풀어 내린 머리로 그린다 */
const REARS = {
  none: () => ({ plain: [SKULL], pieces: LAYERS.pieces, lines: [...grainOf(SHORT_GRAIN), ...LAYERS.lines], rims: LAYERS.rims }),
  // 윗머리를 뒤통수에서 리본으로 묶고 나머지는 풀어 내린다.
  halfup: (b) => ({
    ...loose(b, "halfup"),
    lines: [...combed([0.1, 0.34], [[1.08, 0.3, -0.1], [0.96, 0.12, -0.12], [0.62, -0.06, -0.1], [0.2, -0.13, -0.04]]), strand(-0.1, 0.5, -0.34, 1.0, -0.05), strand(0.12, 0.5, 0.4, 0.94, 0.05), strand(0.02, 0.52, 0.06, 1.12, 0.02), ...(b.backLines ?? []), ...filled.get("halfup").lines],
    rims: [strand(-1.12, 0.46, -0.16, 0.4, 0.1), strand(1.12, 0.46, 0.16, 0.4, -0.1)],
    ornaments: bowOf(HAIR_TOOLS, 0, 0.39, 0, 0.46, { hide: (d) => d }),
  }),
  // 높이 묶은 꼬리가 등 가운데로 내려온다.
  pony: () => {
    const tail = tailOf(HAIR_TOOLS, [[0, 0.16, 0.26], [0.05, 0.13, 0.5], [0.04, 0.36, 0.68], [-0.02, 0.72, 0.68], [-0.08, 1.06, 0.6], [-0.04, 1.4, 0.5], [0.08, 1.74, 0.28]], TIPS, { folds: FOLDS });
    return {
      plain: [SWEPT_SKULL],
      lines: [...combed([0.08, 0.13], [[1.06, 0.34, -0.14], [0.9, 0.56, -0.2], [0.6, 0.74, -0.2], [0.96, 0.1, -0.12], [0.5, -0.1, -0.1]]), strand(0, 0.84, 0, 0.6)],
      knot: tail.pieces,
      knotLines: tail.lines,
      knotRims: tail.rims,
      ornaments: [tieOf(HAIR_TOOLS, 0.01, 0.145, 0, 0.36, 0.17)],
      fly: [tail.stray(1, 0.3, 0.5, 1.3), tail.stray(-1, 0.56, 0.8, 1.5)],
    };
  },
  // 한쪽 어깨 위에서 묶어 앞으로 넘긴 머리. 꼬리는 어깨 너머에 있어서 묶은 자리까지만 보인다.
  lowpony: () => ({
    plain: [shape("M-1.06 0.38 C-1.2 0.04 -0.64 -0.165 0 -0.165 C0.64 -0.165 1.2 0.04 1.06 0.38 C1.05 0.6 0.9 0.78 0.5 0.86 C0.1 0.94 -0.3 1.0 -0.62 1.1 L-1.02 1.16 C-1.2 1.02 -1.26 0.7 -1.06 0.38 Z")],
    lines: [[1.04, 0.42, 0.22], [0.9, 0.16, 0.26], [0.5, -0.06, 0.24], [0.0, -0.1, 0.16], [-0.5, -0.02, 0.06]].map(([x, y, bend]) => strand(x, y, -0.8 - x * 0.06, 1.04, bend)),
    ornaments: [tieOf(HAIR_TOOLS, -0.86, 1.1, 14, 0.44, 0.16)],
  }),
  // 목덜미에서 낮게 말아 올린 번.
  lowbun: (b) => ({
    plain: [SWEPT_SKULL, shape("M0.5 0.5 L-1.06 0.38 C-1.14 0.56 -1.14 0.8 -1.0 0.96 L-0.3 0.96 C0.1 0.92 0.4 0.8 0.5 0.5 Z")],
    lines: [[1.04, 0.42, 0.24], [0.9, 0.14, 0.24], [0.44, -0.08, 0.2], [-0.1, -0.1, 0.1], [-0.62, 0.02, -0.02]].map(([x, y, bend]) => strand(x, y, -0.72 - x * 0.1, 0.84, bend)),
    knot: b.knot,
    knotLines: b.knotLines,
    knotRims: b.knotRims,
    ornaments: b.ornaments,
    fly: b.fly,
  }),
  twintail: (b) => ({
    plain: [SWEPT_SKULL],
    pieces: b.drape,
    lines: [...PARTING, ...combed([1.02, 0.19], [[0.1, 0.02, 0.1], [0.08, 0.3, 0.06], [0.1, 0.56, -0.06], [0.3, 0.76, -0.16], [0.7, 0.68, -0.14]]), ...(b.strands ?? [])],
    rims: b.rims,
    ornaments: b.ornaments,
    fly: b.fly,
  }),
  braids: (b) => ({
    plain: [SWEPT_SKULL],
    pieces: b.drape,
    lines: [...PARTING, ...combed([1.04, 0.84], [[0.08, 0.06, 0.34], [0.06, 0.32, 0.24], [0.12, 0.62, 0.1]]), ...(b.strands ?? [])],
    rims: b.rims,
    ornaments: b.ornaments,
    fly: b.fly,
  }),
  buns: (b) => ({
    plain: [SWEPT_SKULL],
    lines: [...PARTING, ...combed([0.76, 0.03], [[0.08, 0.34, 0.08], [0.1, 0.62, 0.04], [0.5, 0.74, -0.06], [0.92, 0.6, -0.1], [1.06, 0.36, -0.08]])],
    knot: b.knot,
    knotLines: b.knotLines,
    knotRims: b.knotRims,
    ornaments: b.ornaments,
    fly: b.fly,
  }),
  topbun: (b) => ({
    plain: [SWEPT_SKULL],
    lines: [[-1.04, 0.34, -0.22, -0.06, 0.18], [-0.84, 0.6, -0.14, -0.04, 0.16], [-0.34, 0.8, -0.06, -0.02, 0.06], [0.3, 0.8, 0.06, -0.02, -0.06], [0.82, 0.62, 0.14, -0.04, -0.16], [1.04, 0.34, 0.24, -0.06, -0.18]].map((v) => strand(...v)),
    knot: b.knot,
    knotLines: b.knotLines,
    knotRims: b.knotRims,
    ornaments: b.ornaments,
    fly: b.fly,
  }),
};
/** 머리뼈에 붙게 깎은 앞머리를 뒷머리 없이 했을 때 */
const closeCropped = () => ({ plain: [CLOSE_SKULL], lines: STUBBLE });

const MIRRORED = ["back", "backLines", "drape", "strands", "rims", "knot", "knotLines", "knotRims", "fly", "front", "nape", "napeLines"];
/** 뒤에서 보면 왼쪽과 오른쪽이 바뀐다 */
const seenFromBack = (style) => ({ ...style, ...Object.fromEntries(MIRRORED.map((key) => [key, style[key] && mirror(style[key])])), ornaments: style.ornaments?.map(([d, fill]) => [mirror([d])[0], fill]) });
/** 이 뒷머리들은 귀를 덮지 않는다. 머리를 묶거나 짧게 깎았다 */
const SHOWS_EARS = new Set(["none", "pony", "lowpony", "lowbun", "twintail", "buns", "topbun"]);

/** 얼굴 옆으로 길게 늘어뜨린 가닥은 목과 어깨에 가린다 */
const isAboveShoulder = (d) => Math.max(...[...d.matchAll(/-?[\d.]+[ ,]+(-?[\d.]+)/g)].map(([, y]) => Number(y))) < M.h;

const rears = new Map();
const rearOf = (front, back, cover) => {
  const key = `${front}/${back}/${cover}`;
  if (rears.has(key)) return rears.get(key);
  const [f, b] = [HAIR_FRONT[front], HAIR_BACK[back]].map((make) => seenFromBack(styleOf(make)));
  const nape = filled.get(front);
  const isClose = f.bareBack && back === "none";
  const own = isClose ? closeCropped() : (REARS[back] ?? loose)(b, back);
  const pressAll = (pieces) => (cover ? pieces?.map((d) => pressed(d, PRESS[cover], cover === "hat" ? SINK : 1)) : pieces) ?? [];
  const rear = {
    plain: pressAll([...(f.bareBack && !isClose ? [CROWN_CAP] : []), ...own.plain, ...(front === "locks" ? f.front.filter(isAboveShoulder) : f.front), ...(nape ? [...nape.locks, ...f.nape.slice(1)] : (f.nape ?? []))]),
    pieces: pressAll(own.pieces),
    lines: pressAll([...own.lines, ...(f.napeLines ?? []), ...(nape?.lines ?? [])]),
    rims: pressAll(own.rims),
    knot: pressAll(own.knot),
    knotLines: pressAll(own.knotLines),
    knotRims: pressAll(own.knotRims),
    fly: pressAll(own.fly),
    ornaments: (own.ornaments ?? []).map(([d, fill]) => [pressAll([d])[0], fill]),
    hidesEars: !!f.hidesEars || !SHOWS_EARS.has(back),
    sitsLow: isClose,
  };
  rears.set(key, rear);
  return rear;
};

/** 뒤에서 본 머리 한 벌. 후드를 쓰면 머리가 그 안에 다 들어가서 그리지 않는다 */
export const hairRearOf = ({ front, back: picked, color, tieColor, cover }) => {
  if (cover === "hood") return { svg: "", hidesEars: true };
  const rear = rearOf(front, BACK_UNDER[cover]?.[picked] ?? picked, cover);
  const tones = tonesOf(color);
  return {
    svg: place(
      mass(rear.pieces, color, tones, { plain: rear.plain, lines: rear.lines, rims: rear.rims }) +
        mass(rear.knot, color, tones, { lines: rear.knotLines, rims: rear.knotRims }) +
        flyOf(rear.fly, tones) +
        ornamentsOf(rear.ornaments, tieColor),
    ),
    hidesEars: rear.hidesEars,
    sitsLow: rear.sitsLow,
  };
};
