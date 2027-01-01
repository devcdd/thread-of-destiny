import { Fragment, isValidElement, type ReactNode } from "react";
import { PROP_FINE, PROP_INK, PROP_LINE } from "./gpu/propLook";

/**
 * SVG로 그려 둔 손그림을 canvas에서 선째로 휘어 그릴 수 있게, 제어점 목록으로 읽는다.
 * 그림을 이미지로 구우면 관절을 움직일 때 이음매가 끊기고 확대하면 흐려져서, 매 프레임 제어점을 옮겨 새로 긋는다.
 */

export interface IInk {
  /** 0은 이동(점 하나), 1은 3차 베지어(점 셋), 2는 닫기다. 직선과 원도 베지어로 바꿔 둬서 휘어진다 */
  ops: number[];
  /** x, y를 번갈아 담는다 */
  points: Float32Array;
  fill?: string;
  fillOpacity: number;
  stroke?: string;
  strokeOpacity: number;
  width: number;
  cap: CanvasLineCap;
  dash?: number[];
  rule: CanvasFillRule;
  /** 어느 부위의 선인지. 가장 가까운 바깥 묶음의 data-part다 */
  part: string;
  clip?: IInk[];
  /** canvas 2D로 그을 때 stroke와 width 대신 쓰는 값. 검은 선을 채운 색에 맞춘 가는 선으로 바꾼다. GPU용으로 굽는 쪽(bake)은 원래 값으로 선의 쓰임을 가려서 그대로 둔다 */
  line?: { color: string; width: number };
  /** 무엇으로 된 것인지. 가장 가까운 바깥 묶음의 data-mat이고, 만나기 배경을 구울 때(sculpt) 결을 넣는 데 쓴다 */
  material: string;
  /** 칠한 넓이를 어림한 값. 작은 조각에는 그늘을 넣지 않으려고 쓴다 */
  area: number;
}

interface INode {
  tag: string;
  attrs: Record<string, string>;
  children: INode[];
}

type TMatrix = readonly [number, number, number, number, number, number];

const IDENTITY: TMatrix = [1, 0, 0, 1, 0, 0];

const multiply = (a: TMatrix, b: TMatrix): TMatrix => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

const NUMBER = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi;
const numbersOf = (text: string) => (text.match(NUMBER) ?? []).map(Number);

const matrixOf = (transform: string | undefined): TMatrix => {
  let matrix = IDENTITY;
  for (const [, name, args] of (transform ?? "").matchAll(/(\w+)\(([^)]*)\)/g)) {
    const v = numbersOf(args!);
    if (name === "translate") matrix = multiply(matrix, [1, 0, 0, 1, v[0]!, v[1] ?? 0]);
    else if (name === "scale") matrix = multiply(matrix, [v[0]!, 0, 0, v[1] ?? v[0]!, 0, 0]);
    else if (name === "rotate") {
      const angle = (v[0]! * Math.PI) / 180;
      const [cx = 0, cy = 0] = v.slice(1);
      const turn: TMatrix = [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0];
      matrix = multiply(multiply(multiply(matrix, [1, 0, 0, 1, cx, cy]), turn), [1, 0, 0, 1, -cx, -cy]);
    }
  }
  return matrix;
};

/** 점과 베지어만 남긴 길. 좌표는 변환을 적용하기 전 값이다 */
interface ITrace {
  ops: number[];
  points: number[];
}

const moveTo = (trace: ITrace, x: number, y: number) => {
  trace.ops.push(0);
  trace.points.push(x, y);
};
const curveTo = (trace: ITrace, x1: number, y1: number, x2: number, y2: number, x: number, y: number) => {
  trace.ops.push(1);
  trace.points.push(x1, y1, x2, y2, x, y);
};
const lineTo = (trace: ITrace, x0: number, y0: number, x: number, y: number) =>
  curveTo(trace, x0 + (x - x0) / 3, y0 + (y - y0) / 3, x0 + ((x - x0) * 2) / 3, y0 + ((y - y0) * 2) / 3, x, y);

// SVG 명세의 끝점 표기를 중심 표기로 바꾼 뒤 90도보다 작은 호로 나눠 베지어로 만든다.
const arcTo = (trace: ITrace, x0: number, y0: number, rxRaw: number, ryRaw: number, rotation: number, large: number, sweep: number, x: number, y: number) => {
  let rx = Math.abs(rxRaw);
  let ry = Math.abs(ryRaw);
  if (!rx || !ry || (x0 === x && y0 === y)) return lineTo(trace, x0, y0, x, y);
  const phi = (rotation * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const mx = (cos * (x0 - x)) / 2 + (sin * (y0 - y)) / 2;
  const my = (-sin * (x0 - x)) / 2 + (cos * (y0 - y)) / 2;
  const over = (mx * mx) / (rx * rx) + (my * my) / (ry * ry);
  if (over > 1) {
    rx *= Math.sqrt(over);
    ry *= Math.sqrt(over);
  }
  const under = rx * rx * my * my + ry * ry * mx * mx;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - under) / under));
  const cxr = (k * rx * my) / ry;
  const cyr = (-k * ry * mx) / rx;
  const cx = cos * cxr - sin * cyr + (x0 + x) / 2;
  const cy = sin * cxr + cos * cyr + (y0 + y) / 2;
  const from = Math.atan2((my - cyr) / ry, (mx - cxr) / rx);
  let turn = Math.atan2((-my - cyr) / ry, (-mx - cxr) / rx) - from;
  if (sweep && turn < 0) turn += Math.PI * 2;
  if (!sweep && turn > 0) turn -= Math.PI * 2;
  const count = Math.ceil(Math.abs(turn) / (Math.PI / 2) - 1e-6);
  const step = turn / count;
  const handle = (4 / 3) * Math.tan(step / 4);
  const at = (ux: number, uy: number): [number, number] => [cx + cos * rx * ux - sin * ry * uy, cy + sin * rx * ux + cos * ry * uy];
  for (let i = 0; i < count; i++) {
    const a = from + step * i;
    const b = a + step;
    const [x1, y1] = at(Math.cos(a) - handle * Math.sin(a), Math.sin(a) + handle * Math.cos(a));
    const [x2, y2] = at(Math.cos(b) + handle * Math.sin(b), Math.sin(b) - handle * Math.cos(b));
    const [ex, ey] = i === count - 1 ? [x, y] : at(Math.cos(b), Math.sin(b));
    curveTo(trace, x1, y1, x2, y2, ex, ey);
  }
};

const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

export const traceOf = (d: string): ITrace => {
  const trace: ITrace = { ops: [], points: [] };
  let x = 0;
  let y = 0;
  let startX = 0;
  let startY = 0;
  // 앞 곡선의 마지막 제어점. s와 t가 이 점을 뒤집어 쓴다.
  let handleX = 0;
  let handleY = 0;
  let before = "";
  for (const [, letter, rest] of d.matchAll(/([a-z])([^a-z]*(?:e[+-]?\d[^a-z]*)*)/gi)) {
    const lower = letter!.toLowerCase();
    const isRelative = letter === lower;
    const values = numbersOf(rest!);
    const count = ARGS[lower];
    if (count === undefined) throw new Error(`모르는 path 명령 ${letter}`);
    let command = lower;
    for (let i = 0; i === 0 || i < values.length; i += Math.max(1, count)) {
      const v = values.slice(i, i + count);
      const ox = isRelative ? x : 0;
      const oy = isRelative ? y : 0;
      const fromX = x;
      const fromY = y;
      if (command === "z") {
        trace.ops.push(2);
        x = startX;
        y = startY;
      } else if (command === "m") {
        x = startX = ox + v[0]!;
        y = startY = oy + v[1]!;
        moveTo(trace, x, y);
      } else if (command === "a") {
        x = ox + v[5]!;
        y = oy + v[6]!;
        arcTo(trace, fromX, fromY, v[0]!, v[1]!, v[2]!, v[3]!, v[4]!, x, y);
      } else if (command === "c" || command === "s") {
        const isShort = command === "s";
        const isJoined = before === "c" || before === "s";
        const x1 = isShort ? (isJoined ? 2 * x - handleX : x) : ox + v[0]!;
        const y1 = isShort ? (isJoined ? 2 * y - handleY : y) : oy + v[1]!;
        const at = isShort ? 0 : 2;
        handleX = ox + v[at]!;
        handleY = oy + v[at + 1]!;
        x = ox + v[at + 2]!;
        y = oy + v[at + 3]!;
        curveTo(trace, x1, y1, handleX, handleY, x, y);
      } else if (command === "q" || command === "t") {
        const isShort = command === "t";
        const isJoined = before === "q" || before === "t";
        handleX = isShort ? (isJoined ? 2 * x - handleX : x) : ox + v[0]!;
        handleY = isShort ? (isJoined ? 2 * y - handleY : y) : oy + v[1]!;
        const at = isShort ? 0 : 2;
        x = ox + v[at]!;
        y = oy + v[at + 1]!;
        curveTo(trace, fromX + ((handleX - fromX) * 2) / 3, fromY + ((handleY - fromY) * 2) / 3, x + ((handleX - x) * 2) / 3, y + ((handleY - y) * 2) / 3, x, y);
      } else {
        if (command === "h") x = ox + v[0]!;
        else if (command === "v") y = oy + v[0]!;
        else {
          x = ox + v[0]!;
          y = oy + v[1]!;
        }
        lineTo(trace, fromX, fromY, x, y);
      }
      before = command;
      // 이동 뒤에 이어지는 좌표는 직선이다.
      if (command === "m") command = "l";
    }
  }
  return trace;
};

const KAPPA = 0.5522847498;
const ellipseTrace = (cx: number, cy: number, rx: number, ry: number): ITrace => {
  const trace: ITrace = { ops: [], points: [] };
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  moveTo(trace, cx, cy - ry);
  curveTo(trace, cx + kx, cy - ry, cx + rx, cy - ky, cx + rx, cy);
  curveTo(trace, cx + rx, cy + ky, cx + kx, cy + ry, cx, cy + ry);
  curveTo(trace, cx - kx, cy + ry, cx - rx, cy + ky, cx - rx, cy);
  curveTo(trace, cx - rx, cy - ky, cx - kx, cy - ry, cx, cy - ry);
  trace.ops.push(2);
  return trace;
};

const hashOf = (x: number, y: number, seed: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
};
const smooth = (t: number) => t * t * (3 - 2 * t);
const noise = (x: number, y: number, seed: number) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const top = hashOf(ix, iy, seed) * (1 - fx) + hashOf(ix + 1, iy, seed) * fx;
  const bottom = hashOf(ix, iy + 1, seed) * (1 - fx) + hashOf(ix + 1, iy + 1, seed) * fx;
  return top * (1 - fy) + bottom * fy - 0.5;
};

/** 손으로 그은 듯 삐뚤빼뚤하게 만드는 값. SVG 쪽의 feTurbulence 필터와 비슷한 폭과 간격이다 */
const wobbleOf = (x: number, y: number, seed: number, frequency = 0.045) =>
  noise(x * frequency, y * frequency, seed) + noise(x * frequency * 2, y * frequency * 2, seed + 9) * 0.5;

/** 이 길이보다 긴 곡선은 나눠 둔다. 나누지 않으면 긴 선 가운데가 휘거나 흔들리지 않는다 */
const MAX_LENGTH = 16;

const splitInto = (from: readonly [number, number], c: number[], out: { ops: number[]; points: number[] }, max = MAX_LENGTH) => {
  const length = Math.hypot(c[0]! - from[0], c[1]! - from[1]) + Math.hypot(c[2]! - c[0]!, c[3]! - c[1]!) + Math.hypot(c[4]! - c[2]!, c[5]! - c[3]!);
  const count = Math.min(24, Math.max(1, Math.ceil(length / max)));
  let [x0, y0] = from;
  let [x1, y1, x2, y2, x3, y3] = c as [number, number, number, number, number, number];
  for (let left = count; left > 0; left--) {
    const t = 1 / left;
    const mix = (a: number, b: number) => a + (b - a) * t;
    const ax = mix(x0, x1);
    const ay = mix(y0, y1);
    const bx = mix(x1, x2);
    const by = mix(y1, y2);
    const cx = mix(x2, x3);
    const cy = mix(y2, y3);
    const dx = mix(ax, bx);
    const dy = mix(ay, by);
    const ex = mix(bx, cx);
    const ey = mix(by, cy);
    const px = mix(dx, ex);
    const py = mix(dy, ey);
    out.ops.push(1);
    out.points.push(ax, ay, dx, dy, px, py);
    [x0, y0, x1, y1, x2, y2] = [px, py, ex, ey, cx, cy];
  }
};

interface IInherited {
  matrix: TMatrix;
  fill: string;
  stroke: string;
  width: number;
  opacity: number;
  fillOpacity: number;
  strokeOpacity: number;
  cap: CanvasLineCap;
  dash?: number[];
  rule: CanvasFillRule;
  part: string;
  material: string;
  clip?: IInk[];
}

interface IInkOptions {
  stroke?: string;
  width?: number;
  /** 선을 흔드는 폭. 0이면 그림 그대로다 */
  wobble?: number;
  seed?: number;
}

const DEFAULT_STROKE = "#2d2b28";

const paintOf = (value: string) => (value === "none" || value === "transparent" ? undefined : value);

const inkOf = (trace: ITrace, style: IInherited, { wobble = 2, seed = 3 }: IInkOptions): IInk => {
  const [a, b, c, d, e, f] = style.matrix;
  const out = { ops: [] as number[], points: [] as number[] };
  let at = 0;
  let last: [number, number] = [0, 0];
  const take = (): [number, number] => {
    const x = trace.points[at++]!;
    const y = trace.points[at++]!;
    return [a * x + c * y + e, b * x + d * y + f];
  };
  for (const op of trace.ops) {
    if (op === 0) {
      last = take();
      out.ops.push(0);
      out.points.push(...last);
    } else if (op === 1) {
      const curve = [...take(), ...take(), ...take()];
      splitInto(last, curve, out);
      last = [curve[4]!, curve[5]!];
    } else out.ops.push(2);
  }
  const points = new Float32Array(out.points);
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i]!;
    const y = points[i + 1]!;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    points[i] = x + wobbleOf(x, y, seed) * wobble;
    points[i + 1] = y + wobbleOf(x, y, seed + 40) * wobble;
  }
  return {
    ops: out.ops,
    points,
    fill: paintOf(style.fill),
    fillOpacity: style.opacity * style.fillOpacity,
    stroke: style.width > 0 ? paintOf(style.stroke) : undefined,
    strokeOpacity: style.opacity * style.strokeOpacity,
    width: style.width * Math.sqrt(Math.abs(a * d - b * c)),
    cap: style.cap,
    dash: style.dash,
    rule: style.rule,
    part: style.part,
    material: style.material,
    clip: style.clip,
    area: Math.max(0, right - left) * Math.max(0, bottom - top),
  };
};

const traceOfNode = ({ tag, attrs }: INode): ITrace | undefined => {
  const n = (name: string) => Number(attrs[name] ?? 0);
  if (tag === "path") return traceOf(attrs.d ?? "");
  if (tag === "circle") return ellipseTrace(n("cx"), n("cy"), n("r"), n("r"));
  if (tag === "ellipse") return ellipseTrace(n("cx"), n("cy"), n("rx"), n("ry"));
  if (tag === "rect") return traceOf(`M${n("x")} ${n("y")} h${n("width")} v${n("height")} h${-n("width")} Z`);
  return undefined;
};

const inherit = (from: IInherited, attrs: Record<string, string>): IInherited => ({
  matrix: attrs.transform ? multiply(from.matrix, matrixOf(attrs.transform)) : from.matrix,
  fill: attrs.fill ?? from.fill,
  stroke: attrs.stroke ?? from.stroke,
  width: attrs["stroke-width"] === undefined ? from.width : Number(attrs["stroke-width"]),
  opacity: from.opacity * Number(attrs.opacity ?? 1),
  fillOpacity: Number(attrs["fill-opacity"] ?? from.fillOpacity),
  strokeOpacity: Number(attrs["stroke-opacity"] ?? from.strokeOpacity),
  cap: (attrs["stroke-linecap"] as CanvasLineCap | undefined) ?? from.cap,
  dash: attrs["stroke-dasharray"] ? numbersOf(attrs["stroke-dasharray"]) : from.dash,
  rule: (attrs["fill-rule"] as CanvasFillRule | undefined) ?? from.rule,
  part: attrs["data-part"] ?? from.part,
  material: attrs["data-mat"] ?? from.material,
  clip: from.clip,
});

export const isSameShape = (a: IInk, b: IInk) => a.points.length === b.points.length && a.points.every((v, i) => Math.abs(v - b.points[i]!) < 1.6);

const softenLines = (inks: IInk[]) => {
  let under: IInk | undefined;
  for (const [index, ink] of inks.entries()) {
    if (ink.fill && ink.fillOpacity > 0.9 && ink.area > 60) under = ink;
    if (ink.stroke !== DEFAULT_STROKE) continue;
    const next = inks[index + 1];
    // 면을 칠하고 무늬를 얹은 다음에 테두리를 두른 그림은 바로 앞의 면이 짝이 아니다.
    if (!ink.fill && ink.area > 60 && !(under && isSameShape(under, ink))) under = inks.slice(0, index).findLast(each => each.fill && each.fillOpacity > 0.9 && isSameShape(each, ink)) ?? under;
    if (ink.fill) ink.line = { color: PROP_INK, width: PROP_LINE };
    // 검은 선 위에 같은 선을 가늘게 덧그어 테두리를 낸 짝은 삐져나온 만큼만 가늘게 한다.
    else if (next && !next.fill && next.stroke && next.width < ink.width && isSameShape(ink, next)) ink.line = { color: PROP_INK, width: next.width + PROP_LINE * 2 };
    else if (under && isSameShape(under, ink)) ink.line = { color: PROP_INK, width: PROP_LINE };
    else if (under && ink.strokeOpacity < 0.8) ink.line = { color: PROP_INK, width: PROP_FINE };
    else ink.line = { color: PROP_INK, width: Math.max(PROP_LINE, ink.width * 0.34) };
  }
};

const collect = (nodes: INode[], options: IInkOptions) => {
  const inks: IInk[] = [];
  const clips = new Map<string, INode[]>();
  const visit = (node: INode, from: IInherited, into: IInk[]) => {
    // 머리 이음매를 지우는 mask는 canvas에서 다른 방법으로 지운다(rig.ts).
    if (node.tag === "defs" || node.tag === "mask" || node.attrs.mask) return;
    if (node.tag === "clipPath") return void clips.set(node.attrs.id ?? "", node.children);
    const style = inherit(from, node.attrs);
    const clipId = /url\(#([^)]+)\)/.exec(node.attrs["clip-path"] ?? "")?.[1];
    if (clipId) {
      // 자르는 모양은 적힌 자리가 아니라 쓰는 쪽의 좌표를 따른다.
      const shapes: IInk[] = [];
      for (const child of clips.get(clipId) ?? []) visit(child, { ...style, clip: undefined }, shapes);
      // 자른 묶음 안에서 또 자르면 둘 다 지켜야 한다.
      style.clip = [...(from.clip ?? []), ...shapes];
    }
    const trace = traceOfNode(node);
    if (trace?.ops.length) into.push(inkOf(trace, style, options));
    for (const child of node.children) visit(child, style, into);
  };
  const root: IInherited = {
    matrix: IDENTITY,
    fill: "none",
    stroke: options.stroke ?? DEFAULT_STROKE,
    width: options.width ?? 4,
    opacity: 1,
    fillOpacity: 1,
    strokeOpacity: 1,
    cap: "round",
    rule: "nonzero",
    part: "",
    material: "",
  };
  for (const node of nodes) visit(node, root, inks);
  softenLines(inks);
  return inks;
};

const nodesOfSvg = (svg: string): INode[] => {
  const root: INode = { tag: "g", attrs: {}, children: [] };
  const stack = [root];
  for (const [, isClose, tag, attrText, isSelfClosed] of svg.matchAll(/<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g)) {
    if (isClose) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const [, name, value] of attrText!.matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[name!] = value!;
    const node: INode = { tag: tag!, attrs, children: [] };
    stack.at(-1)!.children.push(node);
    if (!isSelfClosed) stack.push(node);
  }
  return root.children;
};

const nodesOfReact = (node: ReactNode): INode[] => {
  if (Array.isArray(node)) return node.flatMap(nodesOfReact);
  if (!isValidElement<Record<string, unknown>>(node)) return [];
  const { type, props } = node;
  const children = props.children as ReactNode;
  if (type === Fragment) return nodesOfReact(children);
  // 배경 조각은 훅을 쓰지 않는 함수 컴포넌트라 바로 불러서 펼친다.
  if (typeof type === "function") return nodesOfReact((type as (props: Record<string, unknown>) => ReactNode)(props));
  if (typeof type !== "string") return [];
  const attrs: Record<string, string> = {};
  for (const [name, value] of Object.entries(props))
    if (typeof value === "string" || typeof value === "number") attrs[name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`)] = String(value);
  const html = (props.dangerouslySetInnerHTML as { __html: string } | undefined)?.__html;
  return [{ tag: type, attrs, children: html === undefined ? nodesOfReact(children) : nodesOfSvg(html) }];
};

/** parts.js처럼 문자열로 된 SVG 조각을 읽는다 */
export const inkOfSvg = (svg: string, options: IInkOptions = {}) => collect(nodesOfSvg(svg), options);

/** 방과 가구처럼 JSX로 된 SVG 조각을 읽는다 */
export const inkOfNode = (node: ReactNode, options: IInkOptions = {}) => collect(nodesOfReact(node), options);

export interface IPoint {
  x: number;
  y: number;
}

/** 제어점 하나를 화면 자리로 옮긴다. 매 프레임 수천 번 불러서 새 객체를 만들지 않고 out에 적는다 */
export type TWarp = (x: number, y: number, out: IPoint) => void;

const at: IPoint = { x: 0, y: 0 };

export const pathOf = (ink: IInk, warp?: TWarp) => {
  const path = new Path2D();
  const { ops, points } = ink;
  let i = 0;
  const next = () => {
    const x = points[i++]!;
    const y = points[i++]!;
    if (warp) warp(x, y, at);
    else {
      at.x = x;
      at.y = y;
    }
  };
  for (const op of ops) {
    if (op === 2) {
      path.closePath();
      continue;
    }
    next();
    if (op === 0) {
      path.moveTo(at.x, at.y);
      continue;
    }
    const x1 = at.x;
    const y1 = at.y;
    next();
    const x2 = at.x;
    const y2 = at.y;
    next();
    path.bezierCurveTo(x1, y1, x2, y2, at.x, at.y);
  }
  return path;
};

export const fillInk = (ctx: CanvasRenderingContext2D, ink: IInk, path: Path2D, alpha = 1) => {
  if (!ink.fill) return;
  ctx.globalAlpha = ink.fillOpacity * alpha;
  ctx.fillStyle = ink.fill;
  ctx.fill(path, ink.rule);
};

export const strokeInk = (ctx: CanvasRenderingContext2D, ink: IInk, path: Path2D, scale: number, alpha = 1) => {
  if (!ink.stroke) return;
  ctx.globalAlpha = ink.strokeOpacity * alpha;
  ctx.strokeStyle = ink.line?.color ?? ink.stroke;
  ctx.lineWidth = (ink.line?.width ?? ink.width) * scale;
  ctx.lineCap = ink.cap;
  ctx.lineJoin = "round";
  if (ink.dash) ctx.setLineDash(ink.dash.map(length => length * scale));
  ctx.stroke(path);
  if (ink.dash) ctx.setLineDash([]);
};

/** 이어지는 조각들이 같은 모양으로 잘리면 한 번만 자른다. 긴 머리는 자르는 모양의 점이 수천 개라 조각마다 자르면 느리다. 다 그리면 undefined로 불러서 푼다 */
export const createClipper = (ctx: CanvasRenderingContext2D, warp?: TWarp) => {
  let held: IInk["clip"];
  return (clip: IInk["clip"]) => {
    if (clip === held) return;
    if (held) ctx.restore();
    held = clip;
    if (!clip) return;
    ctx.save();
    for (const shape of clip) ctx.clip(pathOf(shape, warp), shape.rule);
  };
};

/** 화면을 넉넉히 덮는 크기. 구멍 뚫린 넓은 면을 만들 때 쓴다 */
export const FAR = 4000;

/** 빛이 왼쪽 위에서 온다고 보고 조각의 오른쪽 아래에 초승달 모양 그늘을 얹는다. offset이 음수면 왼쪽 위에 빛을 얹는다 */
export const shadePath = (ctx: CanvasRenderingContext2D, path: Path2D, rule: CanvasFillRule, offset: number, color: string) => {
  const outside = new Path2D();
  outside.rect(-FAR, -FAR, FAR * 2, FAR * 2);
  outside.addPath(path, new DOMMatrix([1, 0, 0, 1, -offset, -offset * 1.15]));
  ctx.save();
  ctx.clip(path, rule);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.fill(outside, "evenodd");
  ctx.restore();
};

export interface IBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** 선 굵기까지 넣은 그림의 크기 */
export const boxOf = (inks: IInk[]): IBox => {
  const box: IBox = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const ink of inks) {
    const half = ink.stroke ? ink.width / 2 : 0;
    for (let i = 0; i < ink.points.length; i += 2) {
      box.left = Math.min(box.left, ink.points[i]! - half);
      box.right = Math.max(box.right, ink.points[i]! + half);
      box.top = Math.min(box.top, ink.points[i + 1]! - half);
      box.bottom = Math.max(box.bottom, ink.points[i + 1]! + half);
    }
  }
  return box;
};

/** 조각마다 moveOf가 준 함수로 제어점을 옮겨 새로 그은 그림. step보다 긴 곡선은 먼저 나눠서, 크게 접히는 자리도 함수를 따라 둥글게 휜다 */
export const remapInks = (inks: IInk[], moveOf: (ink: IInk) => (x: number, y: number) => IPoint, step: number): IInk[] => {
  // 같은 모양으로 잘린 조각들이 한 clip을 나눠 쓰고, createClipper가 그것으로 묶음을 알아본다.
  const clips = new Map<IInk[], IInk[]>();
  const clipOf = (clip: IInk[]) => {
    const moved = clips.get(clip) ?? clip.map(remap);
    clips.set(clip, moved);
    return moved;
  };
  const remap = (ink: IInk): IInk => {
    const out = { ops: [] as number[], points: [] as number[] };
    let at = 0;
    let last: [number, number] = [0, 0];
    for (const op of ink.ops) {
      const taken = [...ink.points.subarray(at, (at += op === 0 ? 2 : op === 1 ? 6 : 0))];
      if (op === 1) splitInto(last, taken, out, step);
      else {
        out.ops.push(op);
        out.points.push(...taken);
      }
      if (taken.length > 0) last = [taken.at(-2)!, taken.at(-1)!];
    }
    const points = Float32Array.from(out.points);
    const move = moveOf(ink);
    for (let i = 0; i < points.length; i += 2) {
      const { x, y } = move(points[i]!, points[i + 1]!);
      points[i] = x;
      points[i + 1] = y;
    }
    return { ...ink, ops: out.ops, points, clip: ink.clip && clipOf(ink.clip) };
  };
  return inks.map(remap);
};

/** 휘지 않는 그림을 그대로 그린다. 가구, 떠오르는 표시처럼 부위가 없는 것에 쓴다. shade를 주면 큰 조각에 그늘을 넣는다 */
export const drawInks = (ctx: CanvasRenderingContext2D, inks: IInk[], { warp, scale = 1, alpha = 1, shade }: { warp?: TWarp; scale?: number; alpha?: number; shade?: string } = {}) => {
  const clipTo = createClipper(ctx, warp);
  for (const ink of inks) {
    const path = pathOf(ink, warp);
    clipTo(ink.clip);
    fillInk(ctx, ink, path, alpha);
    if (shade && ink.fill && ink.area > 240 && ink.fillOpacity > 0.9) shadePath(ctx, path, ink.rule, 3.4 * scale, shade);
    strokeInk(ctx, ink, path, scale, alpha);
  }
  clipTo(undefined);
  ctx.globalAlpha = 1;
};
