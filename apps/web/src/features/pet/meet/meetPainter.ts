import type { TActor } from "@/features/pet/actor";
import { HEAD_CENTER } from "@/features/pet/body.js";
import { bubbleLinesOf } from "./bubbleLines";
import { HEART_GLINT, HEART_PATH, WAITING_HEARTS } from "@/features/pet/heartPath";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { drawFigure, figureOf, toStage } from "@/features/pet/rig";
import { fitSize } from "@/shared/lib/resizePhoto";
import type { TMarks } from "@/features/pet/stageMarks";
import { createNight, gloomLight, nightLight, VEIL_COLOR, veilNight, type ISceneLight } from "./nightPainter";
import { createDrawProbe } from "./drawProbe";
import { createStampList, type ICover, type TStampList } from "./reliefLight";
import { contactShadow } from "./venuePieces";
import type { TFootsteps } from "./footsteps";
import type { TFlights } from "./flights";
import type { IBlock, TMateCue } from "./mateCue";
import type { TUmbrellas } from "./umbrellas";
import type { IDrawable, IScene, ISceneView } from "./venueScene";
import { venueLabelOf, type ISpotAt } from "./venues";
import { dimWeather, drawWeather, GLOOM_WITH_LAMPS, warmGolden } from "./weatherPainter";

/**
 * 만나기 한 장면을 canvas 2D로 그린다. 장소와 캐릭터를 깊이 순서로 겹치고, 이름과 말풍선은 어두운 밤에도 읽히게 맨 위에 쓴다.
 * GPU로 그릴 때 바깥 장소에서는 캐릭터와 장소를 비추는 빛만 WebGL canvas에 그려서, 캐릭터보다 뒤에 오는 것은 이 canvas에, 앞에 오는 것은 그 위의 canvas에 나눠 그린다.
 * 집 안에서는 방과 가구까지 WebGL canvas가 그려서, 집 둘레와 글자만 위의 canvas에 그린다
 */

export interface IShownActor {
  actor: TActor;
  spec: ICharacterSpec;
  name: string;
  /** 머리 위에 띄울 말 */
  line?: string;
  /** 말풍선이 나온 지, 사라지기까지 남은 시간(초) */
  lineAge?: number;
  lineLeft?: number;
  /** 물에 몸을 담갔을 때 물이 몸에 닿는 높이. 이 아래의 몸은 물에 비쳐 흐리게 보인다 */
  waterline?: number;
  isMine: boolean;
}

export interface IMeetFrame {
  /** 그림 한 칸의 CSS 픽셀 수 */
  zoom: number;
  ratio: number;
  /** 위쪽 버튼 줄이 가리는 높이(CSS px) */
  clearTop?: number;
  view: ISceneView;
  /** 둘이 다정하게 붙어 있어서 카메라가 다가간 정도. 1에 가까울수록 이름표가 옅어지고 가장자리가 물든다 */
  lean: number;
  /** 나란히 앉아 기댄 둘의 이름표를 거둔 정도. 작은 쪽의 이름표가 큰 쪽의 얼굴을 가린다 */
  hush: number;
  scene: IScene;
  actors: IShownActor[];
  marks: TMarks;
  footsteps: TFootsteps;
  umbrellas: TUmbrellas;
  flights: TFlights;
  /** 화면 밖에 있는 상대를 가리키는 얼굴 */
  mateCue?: TMateCue;
  /** 장면 위에 뜬 알림이 덮은 자리(CSS px). mateCue가 비켜 선다 */
  notices?: Iterable<IBlock>;
  time: number;
  darkness: number;
  /** 장소를 옮길 때 화면을 동그랗게 닫았다 여는 정도. 0.5에서 다 닫힌다. held는 새 장소의 그림이 준비되기를 닫은 채 기다린 시간(초)이다 */
  iris?: { t: number; x: number; y: number; held?: number };
  /** 날씨나 낮밤이 바뀌기 직전의 화면. 새 그림 위에 얹어 옅어지게 한다 */
  past?: { image: HTMLCanvasElement; alpha: number };
  /** 닫혀 있는 동안 띄우는 장소 이름 */
  title: string;
  /** 버튼을 누르면 쓸 것이 있는 자리 */
  target?: ISpotAt;
  partnerName: string;
  isStill: boolean;
  /** 사진에 담을 네모. 있으면 길목과 쓸 것의 표시, 이름표를 그리지 않고 말풍선은 이 안에 놓는다 */
  cut?: IBox;
}

export interface IGpuShot {
  /** 이번 프레임에 GPU가 그리는 캐릭터. 그림을 아직 굽고 있는 캐릭터는 빠진다 */
  actors: ReadonlySet<IShownActor>;
  /** 집 안의 벽과 가구까지 그렸다. 이때 GPU canvas는 뒤가 비치지 않는다 */
  hasRoom: boolean;
  /** 캐릭터의 모습대로 바닥에 눕는 그림자까지 그린다 */
  hasCast: boolean;
  /** 바깥 장소에서 canvas 2D가 장소를 다 그린 뒤에 부른다. 찍은 그림을 넘기면 그 굴곡을 비추고, covers에 적힌 것의 모양대로 가려 가며 캐릭터를 그린다 */
  finish?: (stamps: TStampList, light: ISceneLight | undefined, covers: ReadonlyMap<IShownActor, ICover>) => void;
}

/** 캐릭터와 집 안을 GPU로 그리고 바깥 장소를 비추는 쪽 */
export interface IMeetGpu {
  canvas: HTMLCanvasElement;
  /** 캐릭터보다 앞에 오는 것을 그리는 canvas. WebGL canvas 위에 놓인다 */
  top: HTMLCanvasElement;
  resize: (width: number, height: number) => void;
  draw: (frame: IMeetFrame) => IGpuShot;
}

export interface IBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** 캐릭터가 화면에서 차지하는 네모. 팔을 벌리거나 뛰어올라도 들어가게 잡는다 */
const boxOf = ({ place }: TActor): IBox => {
  const size = place.scale * Math.max(1, place.stretchX, place.stretchY);
  const middle = toStage(place, 100, 105);
  return { left: middle.x - 120 * size, right: middle.x + 120 * size, top: middle.y - 140 * size, bottom: middle.y + 125 * size };
};

/** 위쪽 버튼 줄과 길목 이름표의 아래 끝 사이(CSS px) */
const LABEL_ROOM = 34;

const INK = "#4a3a34";
/** 풍경 위에 뜨는 글자 칸의 잉크 선과 납작한 그림자. 길이는 CSS 픽셀이고, DOM으로 그린 버튼과 말풍선에 맞춰 index.css의 --game-line-day, --game-line-width, --game-drop과 같은 값을 쓴다 */
const LINE = { color: "#6b5750", width: 1.25 };
const DROP = { color: "rgba(74, 58, 52, 0.26)", y: 2 };
/** 잉크 선의 바깥 끝이 칸의 가장자리에 맞도록 선의 가운데를 들이는 거리 */
const LINE_INSET = LINE.width / 2;
/** 모자를 안 쓴 머리의 맨 위 */
const BARE_CROWN = 6;

const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

/** 그려 둔 모양을 한 가지 색으로 칠하고 잉크 선을 두른다. px은 CSS 픽셀 하나의 길이다 */
const inkShape = (ctx: CanvasRenderingContext2D, fill: string, px: number) => {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = LINE.width * px;
  ctx.strokeStyle = LINE.color;
  ctx.stroke();
};

/** 이만큼(초) 기다려도 준비되지 않으면 장소 이름을 띄운다. 금방 준비되는 기기에서 이름이 번쩍이지 않게 한다 */
export const TITLE_DELAY = 0.12;

/** 장소를 옮길 때 화면을 덮는 천 */
const CURTAIN = {
  day: { cloth: "#f7b9a6", print: "#fbcbb9", hem: "#fff3dc" },
  night: { cloth: "#4b3d63", print: "#594a74", hem: "#ffd98a" },
} as const;

/** 천에 찍힌 하트 무늬. 비스듬히 천천히 흐른다 */
const drawPrint = (ctx: CanvasRenderingContext2D, view: ISceneView, color: string, time: number, px: number) => {
  const gap = 58 * px;
  const slide = (time * 16 * px) % (gap * 2);
  const heart = new Path2D(HEART_PATH);
  ctx.fillStyle = color;
  for (let row = -2, y = view.top - gap * 2 + slide; y < view.bottom + gap; row++, y += gap)
    for (let x = view.left - gap * 2 + slide + (row % 2 === 0 ? 0 : gap / 2); x < view.right + gap; x += gap) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(px * 1.1, px * 1.1);
      ctx.rotate(-0.2);
      ctx.fill(heart);
      ctx.restore();
    }
};

/** 새 장소를 준비하는 동안 가운데에 띄우는 장소 이름과 통통 튀는 하트. 하트는 돌보기 방을 덮는 천(StageCurtain)의 하트와 같은 모양이다 */
const drawTitle = (ctx: CanvasRenderingContext2D, family: string, view: ISceneView, title: string, held: number, zoom: number, isStill: boolean) => {
  const shown = Math.min(1, Math.max(0, (held - TITLE_DELAY) / 0.16));
  if (shown <= 0) return;
  const px = 1 / zoom;
  const [x, y] = [(view.left + view.right) / 2, (view.top + view.bottom) / 2 - 10 * px];
  ctx.save();
  ctx.globalAlpha = shown;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.font = `700 ${30 * px}px ${family}`;
  ctx.lineWidth = 7 * px;
  ctx.strokeStyle = "#5a3a34";
  ctx.strokeText(title, x, y);
  ctx.fillStyle = "#fffaf0";
  ctx.fillText(title, x, y);
  const [heart, glint] = [new Path2D(HEART_PATH), new Path2D(HEART_GLINT)];
  // StageCurtain이 22칸짜리 하트를 24px로 그린다.
  const size = (24 / 22) * px;
  ctx.lineCap = "round";
  for (const [i, color] of WAITING_HEARTS.entries()) {
    const hop = isStill ? 0 : Math.max(0, Math.sin(held * 7 - i * 0.8)) * 9 * px;
    ctx.save();
    ctx.translate(x + (i - 1) * 30 * px, y + 42 * px - hop);
    ctx.scale(size, size);
    ctx.translate(0, 2);
    ctx.fillStyle = "rgba(90, 58, 52, 0.35)";
    ctx.fill(heart);
    ctx.translate(0, -2);
    ctx.fillStyle = color;
    ctx.fill(heart);
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.8)";
    ctx.stroke(glint);
    ctx.restore();
  }
  ctx.restore();
};

export const createMeetPainter = (canvas: HTMLCanvasElement) => {
  const night = createNight();
  const under = canvas.getContext("2d")!;
  const isStampedOnly = createDrawProbe();
  const family = getComputedStyle(canvas).fontFamily || "system-ui, sans-serif";
  let gpu: IMeetGpu | undefined;
  let over: CanvasRenderingContext2D | undefined;
  let isOverUsed = false;

  const wipeOver = () => {
    if (!over || !isOverUsed) return;
    over.setTransform(1, 0, 0, 1, 0, 0);
    over.clearRect(0, 0, over.canvas.width, over.canvas.height);
    isOverUsed = false;
  };

  const pillWidth = (ctx: CanvasRenderingContext2D, text: string, zoom: number, size = 12.5) => {
    ctx.font = `700 ${size / zoom}px ${family}`;
    return ctx.measureText(text).width + 20 / zoom;
  };

  const pill = (ctx: CanvasRenderingContext2D, x: number, y: number, text: string, zoom: number, { fill, color, size = 12.5 }: { fill: string; color: string; size?: number }) => {
    const px = 1 / zoom;
    const width = pillWidth(ctx, text, zoom, size);
    const height = (size + 11.5) * px;
    const [left, top] = [x - width / 2, y - height];
    ctx.beginPath();
    ctx.roundRect(left, top + DROP.y * px, width, height, height / 2);
    ctx.fillStyle = DROP.color;
    ctx.fill();
    const inset = LINE_INSET * px;
    ctx.beginPath();
    ctx.roundRect(left + inset, top + inset, width - inset * 2, height - inset * 2, height / 2 - inset);
    inkShape(ctx, fill, px);
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y - height / 2 + 0.5 * px);
    return height;
  };

  /** 머리 위의 말풍선. 돌보기 화면의 말풍선(PetStage의 SpeechBubble)과 같은 모양이고, 꼬리가 몸통에서 부드럽게 이어지게 한 선으로 그린다. y는 꼬리 끝이고, below와 겹치면 그 위로 올린다. 차지한 자리를 돌려준다 */
  const bubble = (ctx: CanvasRenderingContext2D, x: number, y: number, { line = "", lineAge = 1, lineLeft = 1, isMine }: IShownActor, { zoom, view: whole, cut, isStill }: IMeetFrame, below?: IBox) => {
    const view = cut ?? whole;
    const px = 1 / zoom;
    ctx.font = `700 ${15 * px}px ${family}`;
    const rows = bubbleLinesOf(line, text => ctx.measureText(text).width, Math.min(230 * px, view.right - view.left - 56 * px));
    const step = 20 * px;
    const tail = 8 * px;
    const half = Math.max(...rows.map(row => ctx.measureText(row).width)) / 2 + 15 * px;
    const height = rows.length * step + 16 * px;
    const r = Math.min(18 * px, height / 2);
    const edge = half + 8 * px;
    const at = Math.min(Math.max(x, view.left + edge), Math.max(view.left + edge, view.right - edge));
    const isStacked = below && at - half < below.right && at + half > below.left && y > below.top && y - tail - height < below.bottom;
    // 화면이 낮아 머리 위가 모자라면 글이 잘리지 않는 데까지만 올린다.
    const tip = Math.max(isStacked ? below.top - 4 * px : y, view.top + height + tail + 6 * px);
    // 화면 끝에서 말풍선이 밀려도 꼬리는 말한 사람을 가리킨다.
    const tailX = Math.min(Math.max(x - at, r + 9 * px - half), half - r - 9 * px);
    const pop = isStill ? 1 : 0.7 + 0.3 * smooth(lineAge / 0.16);
    ctx.save();
    ctx.globalAlpha = isStill ? 1 : smooth(lineAge / 0.12) * smooth(lineLeft / 0.25);
    ctx.translate(at + tailX, tip);
    ctx.scale(pop, pop);
    ctx.translate(-tailX, -tail);
    const inset = LINE_INSET * px;
    const [side, head, foot, corner] = [half - inset, inset - height, -inset, r - inset];
    ctx.beginPath();
    ctx.moveTo(-side + corner, head);
    ctx.arcTo(side, head, side, foot, corner);
    ctx.arcTo(side, foot, -side, foot, corner);
    ctx.lineTo(tailX + 8 * px, foot);
    ctx.bezierCurveTo(tailX + 4.5 * px, foot, tailX + 3.3 * px, tail, tailX, tail);
    ctx.bezierCurveTo(tailX - 3.3 * px, tail, tailX - 4.5 * px, foot, tailX - 8 * px, foot);
    ctx.arcTo(-side, foot, -side, head, corner);
    ctx.arcTo(-side, head, side, head, corner);
    ctx.closePath();
    inkShape(ctx, isMine ? "#fbe6e8" : "#fffcf8", px);
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const [index, row] of rows.entries()) ctx.fillText(row, 0, -height + 8 * px + (index + 0.5) * step + 0.5 * px);
    ctx.restore();
    return { left: at - half, right: at + half, top: tip - tail - height, bottom: tip };
  };

  /** 길목 바닥에서 올라오는 빛. 평평한 고리와 위로 떠오르는 빛 알갱이다 */
  const drawPortal = (ctx: CanvasRenderingContext2D, x: number, y: number, time: number, pulse: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = `rgba(255, 246, 210, ${0.14 + pulse * 0.08})`;
    ctx.beginPath();
    ctx.moveTo(-46, 0);
    ctx.lineTo(-38, -54);
    ctx.lineTo(38, -54);
    ctx.lineTo(46, 0);
    ctx.ellipse(0, 0, 46, 13, 0, 0, Math.PI);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      const t = (time * 0.42 + i * 0.37) % 1;
      const angle = i * 2.4 + time * 0.3;
      ctx.fillStyle = `rgba(255, 250, 220, ${Math.sin(t * Math.PI) * 0.9})`;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * 34, Math.sin(angle) * 9 - t * 50, 1.3 + (i % 3) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.29);
    ctx.strokeStyle = `rgba(255, 250, 232, ${0.66 + pulse * 0.24})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 42 + pulse * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };

  /** 버튼을 누르면 쓸 것이 있는 자리. 바닥에 깔린 금빛 동그라미 위로 빛줄기 셋이 돈다 */
  const drawTarget = (ctx: CanvasRenderingContext2D, x: number, y: number, time: number, pulse: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.3);
    ctx.fillStyle = `rgba(255, 220, 130, ${0.2 + pulse * 0.1})`;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineCap = "round";
    for (const [width, color] of [[9, "rgba(238, 146, 38, 0.55)"], [5.4, "#ffd45e"], [2, "#fff7d6"]] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      for (let i = 0; i < 3; i++) {
        const from = time * 1.3 + (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, 49 + pulse * 3, from, from + 1.45);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  /** hasCast면 눕는 그림자를 GPU가 그려서 발밑 그늘만 그린다 */
  const drawShadow = (ctx: CanvasRenderingContext2D, { place, lift, ground }: TActor, hasCast = false) => {
    const near = 1 / (1 + Math.max(0, lift) / 110);
    const size = place.scale * (0.62 + near * 0.38);
    // 발밑의 짙은 그늘에 해를 등지고 왼쪽 아래로 눕는 그림자를 겹친다.
    contactShadow(ctx, place.x, ground + 1, 31 * size, 7.5 * size, 0.5 * near);
    if (hasCast) return;
    ctx.save();
    ctx.translate(place.x - 18 * size, ground + 8 * size);
    ctx.rotate(-0.16);
    contactShadow(ctx, 0, 0, 44 * size, 10 * size, 0.24 * near);
    ctx.restore();
  };

  /** back과 front는 바로 뒤와 앞에 선 사람이다. 감싸 안은 팔이 상대의 몸 앞뒤로 지나가게 같이 그린다 */
  const drawActor = (ctx: CanvasRenderingContext2D, { actor, spec, waterline }: IShownActor, isStill: boolean, back?: IShownActor, front?: IShownActor) => {
    if (waterline === undefined) drawShadow(ctx, actor);
    actor.pose.boil = isStill ? 0 : 0.28;
    ctx.save();
    if (waterline !== undefined) {
      const reach = 260 * actor.place.scale;
      ctx.beginPath();
      ctx.rect(actor.place.x - reach, waterline - reach * 2, reach * 2, reach * 2);
      ctx.clip();
    }
    if (front) drawFigure(ctx, figureOf(front.spec), front.actor.pose, front.actor.place, "far");
    drawFigure(ctx, figureOf(spec), actor.pose, actor.place, back && "body");
    if (back) drawFigure(ctx, figureOf(back.spec), back.actor.pose, back.actor.place, "near");
    ctx.restore();
  };

  /** 물에 담근 몸 둘레의 물결. 뒤쪽 반은 몸보다 먼저, 앞쪽 반은 나중에 그린다 */
  const drawRipples = (ctx: CanvasRenderingContext2D, { place }: TActor, waterline: number, time: number, isFront: boolean) => {
    const [from, to] = isFront ? [0, Math.PI] : [Math.PI, Math.PI * 2];
    ctx.save();
    ctx.lineCap = "round";
    for (const phase of [0, 0.5]) {
      const t = (time * 0.32 + phase) % 1;
      const rx = (30 + t * 30) * place.scale;
      ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - t) * Math.min(1, t * 6) * 0.6})`;
      ctx.lineWidth = 2.4 - t * 1.2;
      ctx.beginPath();
      ctx.ellipse(place.x, waterline + 1, rx, rx * 0.26, 0, from, to);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(place.x, waterline, 30 * place.scale, 7 * place.scale, 0, from, to);
    ctx.stroke();
    ctx.restore();
  };

  return {
    resize(width: number, height: number) {
      canvas.width = width;
      canvas.height = height;
      if (!gpu) return;
      gpu.top.width = width;
      gpu.top.height = height;
      gpu.resize(width, height);
      isOverUsed = false;
    },
    /** 캐릭터와 집 안을 GPU로 그리는 쪽을 끼우거나 뺀다 */
    setGpu(next: IMeetGpu | undefined) {
      wipeOver();
      over = next?.top.getContext("2d") ?? undefined;
      gpu = over ? next : undefined;
      if (!gpu) return;
      gpu.top.width = canvas.width;
      gpu.top.height = canvas.height;
      gpu.resize(canvas.width, canvas.height);
    },
    /**
     * 방금 그린 화면을 한 장에 담는다. WebGL canvas는 그린 직후에만 읽혀서 draw를 부른 자리에서 바로 불러야 한다.
     * cut(화소)을 주면 그 네모만 담고, 긴 변이 side보다 길면 줄인다
     */
    capture(cut = { left: 0, top: 0, width: canvas.width, height: canvas.height }, side = Infinity) {
      const image = document.createElement("canvas");
      [image.width, image.height] = fitSize(cut.width, cut.height, side);
      const ctx = image.getContext("2d");
      if (ctx) ctx.imageSmoothingQuality = "high";
      for (const layer of [canvas, ...(gpu ? [gpu.canvas, gpu.top] : [])]) {
        // 느린 기기에서는 GPU canvas의 화소가 더 적다.
        const [kx, ky] = [layer.width / canvas.width, layer.height / canvas.height];
        ctx?.drawImage(layer, cut.left * kx, cut.top * ky, cut.width * kx, cut.height * ky, 0, 0, image.width, image.height);
      }
      return image;
    },
    /** 한 장면을 그린다. GPU로 그릴 것을 다 그렸으면 true를 돌려준다 */
    draw(frame: IMeetFrame) {
      const { zoom, ratio, clearTop = 0, view, lean, hush, scene, actors, marks, footsteps, umbrellas, flights, mateCue, notices = [], time, darkness, iris, past, title, target, partnerName, isStill, cut } = frame;
      const portals = cut ? [] : scene.venue.portals;
      const shot = gpu?.draw(frame);
      const onGpu = shot?.actors;
      wipeOver();
      /** 방과 가구, 캐릭터를 GPU가 다 그렸으면 이 canvas는 가려진다. 집 둘레와 글자만 위 canvas에 그린다 */
      const inside = over && shot?.hasRoom ? scene.inside : undefined;
      const isLayered = !!over && (!!inside || (!!onGpu && onGpu.size > 0));
      /** 캐릭터보다 앞에 오는 것을 그릴 곳 */
      const front = isLayered ? over! : under;
      isOverUsed = isLayered;
      const finish = isLayered ? shot?.finish : undefined;
      const stamps = finish && createStampList(under);
      /** 캐릭터마다 그 앞에 놓여 몸을 가리는 것 */
      const covers = new Map<IShownActor, ICover>();
      let light: ISceneLight | undefined;
      const k = ratio * zoom;
      const px = 1 / zoom;
      for (const ctx of isLayered ? [under, front] : [under]) {
        ctx.setTransform(k, 0, 0, k, -view.left * k, -view.top * k);
        ctx.globalAlpha = 1;
      }
      if (inside) inside.drawOutside(front, view);
      else {
        scene.kiln.follow(stamps?.follower);
        scene.drawBack(under, view);

        const pulse = isStill ? 0.5 : (Math.sin(time * 3.2) + 1) / 2;
        for (const portal of portals) {
          // 손이 닿는 문에는 아래의 노란 고리만 그린다.
          if (portal === target || portal.x < view.left - 80 || portal.x > view.right + 80) continue;
          drawPortal(under, portal.x, portal.ground + 4, isStill ? 0 : time, pulse);
        }
        if (target) {
          drawTarget(under, target.x, target.ground + 3, isStill ? 0 : time, pulse);
        }

        footsteps.draw(under, view);

        const list: (IDrawable & { onGpu?: TActor; shown?: IShownActor; isWet?: boolean })[] = scene.drawables(view);
        // 앉은 자리와 깊이가 같은 의자보다 캐릭터를 나중에 그린다.
        const row = [...actors].sort((a, b) => a.actor.ground + a.actor.front - b.actor.ground - b.actor.front);
        for (const [i, shown] of row.entries()) {
          const { actor, waterline } = shown;
          const ground = actor.ground + 0.5 + actor.front;
          list.push({ ground, onGpu: onGpu?.has(shown) ? actor : undefined, shown, isWet: waterline !== undefined, draw: ctx => drawActor(ctx, shown, isStill, row[i - 1], row[i + 1]) });
          if (waterline === undefined) continue;
          // 움직임 줄이기에서는 물결이 가장 고르게 퍼진 때로 멈춰 둔다.
          const at = isStill ? 0.8 : time;
          for (const isFront of [false, true]) list.push({ ground: ground + (isFront ? 0.1 : -0.1), draw: ctx => drawRipples(ctx, actor, waterline, at, isFront) });
        }
        list.push(...umbrellas.drawables(scene.kiln, time), ...flights.drawables(scene.kiln));
        list.sort((a, b) => a.ground - b.ground);
        // 캐릭터 앞에 놓인 것도 아래 canvas에 한 번만 그리고, 그 모양대로 GPU가 캐릭터를 가린다. 위 canvas에 또 그리면 받는 빛이 달라서 겹친 자리가 네모나게 어두워진다.
        for (const each of list) {
          if (each.onGpu) {
            if (!each.isWet) drawShadow(under, each.onGpu, shot?.hasCast);
            covers.set(each.shown!, { stamps: [], sketches: [], box: boxOf(each.onGpu) });
            continue;
          }
          const isStamped = covers.size > 0 && isStampedOnly(each.draw);
          const from = stamps?.list.length ?? 0;
          each.draw(under);
          for (const cover of covers.values()) {
            if (isStamped) cover.stamps.push(...(stamps?.list.slice(from) ?? []));
            else cover.sketches.push(each.draw);
          }
        }
        scene.kiln.follow();
        scene.drawFront(front, view);
      }

      const isOutside = !scene.venue.isHome;
      if (isOutside) {
        // 밤에는 이미 어두워서 더 누르지 않는다.
        if (!scene.isNight) {
          const gloom = GLOOM_WITH_LAMPS[scene.weather];
          if (gloom) night.cover(under, view, (light = gloomLight(gloom, scene.glows(0))));
          else dimWeather(under, view, scene.weather, false);
          if (isLayered) dimWeather(front, view, scene.weather, true);
          const sun = scene.when === "golden" ? scene.orbAt?.(view) : undefined;
          if (sun) for (const ctx of isLayered ? [under, front] : [under]) warmGolden(ctx, view, sun, scene.surface === "snow", ctx === front);
        }
      }

      if (darkness > 0.005) {
        const mine = actors.find(shown => shown.isMine) ?? actors[0];
        const face = mine ? toStage(mine.actor.place, HEAD_CENTER[0], HEAD_CENTER[1]) : { x: (view.left + view.right) / 2, y: (view.top + view.bottom) / 2 };
        if (isOutside) {
          const hasMoon = scene.isNight && (scene.weather === "clear" || scene.weather === "partly");
          night.cover(under, view, (light = nightLight(darkness, face, scene.glows(darkness), hasMoon ? scene.orbAt?.(view) : undefined)));
          if (isLayered) veilNight(front, view, darkness, face);
        } else for (const ctx of inside ? [front] : isLayered ? [under, front] : [under]) {
          const dusk = ctx.createRadialGradient(face.x, face.y, 40, face.x, face.y, 420);
          const isUnder = ctx === under;
          // 위 canvas는 그림이 있는 데만 어둡게 해서 비어 있는 자리로 아래 그림과 캐릭터가 그대로 보이게 한다. 아래는 비어 있는 자리가 없어서 색이 탁해지지 않게 곱한다.
          ctx.globalCompositeOperation = isUnder ? "multiply" : "source-atop";
          dusk.addColorStop(0, isUnder ? `rgba(178, 172, 208, ${Math.min(1, darkness * 2)})` : `rgba(${VEIL_COLOR.join()}, ${darkness * 0.3})`);
          dusk.addColorStop(1, isUnder ? `rgba(98, 104, 148, ${Math.min(1, darkness * 2)})` : `rgba(${VEIL_COLOR.join()}, ${darkness})`);
          ctx.fillStyle = dusk;
          ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
          ctx.globalCompositeOperation = "source-over";
        }
      }
      // 어둠을 씌운 뒤에 그려야 밤의 눈송이와 꽃잎이 잿빛으로 가라앉지 않는다.
      if (isOutside) scene.drawAir?.(front, view);
      if (isOutside && !isStill) {
        front.save();
        umbrellas.keepDry(front, view, time);
        const isFlurry = !!scene.hasFlurry && scene.weather !== "rain" && scene.weather !== "snow";
        drawWeather(front, view, isFlurry ? "snow" : scene.weather, time, scene.isNight, isFlurry ? 0.5 : 1);
        front.restore();
      }
      if (!inside) scene.drawLights(under, darkness);
      if (isLayered) scene.drawLights(front, darkness, "source-atop");
      // 표시는 이름표처럼 장면 위에 얹는다. 어둠과 노을보다 먼저 그리면 밤에 묻힌다.
      if (!inside) marks.draw(front);
      if (stamps) finish?.(stamps.list, light, covers);

      if (lean > 0) {
        const [middle, reach] = [{ x: (view.left + view.right) / 2, y: view.top + (view.bottom - view.top) * 0.46 }, Math.hypot(view.right - view.left, view.bottom - view.top) / 2];
        const haze = front.createRadialGradient(middle.x, middle.y, reach * 0.42, middle.x, middle.y, reach);
        const tint = scene.isNight ? "104, 58, 128" : "255, 214, 222";
        haze.addColorStop(0, `rgba(${tint}, 0)`);
        haze.addColorStop(1, `rgba(${tint}, ${0.46 * lean})`);
        front.fillStyle = haze;
        front.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top);
      }
      /** 글자 칸이 차지한 자리(CSS px). 상대를 가리키는 얼굴이 비켜 선다 */
      const blocks: IBlock[] = [];
      const block = (left: number, right: number, top: number, bottom: number) =>
        blocks.push({ left: (left - view.left) * zoom, right: (right - view.left) * zoom, top: (top - view.top) * zoom, bottom: (bottom - view.top) * zoom });
      front.globalAlpha = 1 - lean;
      for (const portal of portals) {
        const at = portal.label ?? { x: portal.x, y: portal.ground - 172 };
        if (at.x < view.left - 80 || at.x > view.right + 80) continue;
        const bob = isStill ? 0 : Math.sin(time * 2.4 + portal.x) * 3 * px;
        const x = Math.min(Math.max(at.x, view.left + 44 * px), view.right - 44 * px);
        // 길목 위로 많이 당겨 보면 이름표가 위쪽 버튼 밑에 깔린다.
        const y = Math.max(at.y, view.top + (clearTop + LABEL_ROOM) * px);
        const label = venueLabelOf(portal.to, partnerName);
        const height = pill(front, x, y + bob, label, zoom, { fill: "#fdf8f1", color: "#4a3a34", size: 13 });
        const half = pillWidth(front, label, zoom, 13) / 2;
        block(x - half, x + half, y - height, y);
      }
      const tags = actors.map(shown => {
        const top = toStage(shown.actor.place, 100, Math.min(BARE_CROWN, figureOf(shown.spec).crown));
        return { shown, x: top.x, y: Math.min(top.y, umbrellas.topOf(shown.actor, time) ?? top.y) - 7 * px, width: pillWidth(front, shown.name, zoom) };
      });
      const [first, second] = tags;
      if (first && second && Math.abs(first.y - second.y) < 24 * px) {
        // 둘이 붙어 서면 이름표가 겹쳐서 양옆으로 반씩 민다.
        const overlap = (first.width + second.width) / 2 + 3 * px - Math.abs(first.x - second.x);
        if (overlap > 0) {
          const side = first.x <= second.x ? -1 : 1;
          first.x += (side * overlap) / 2;
          second.x -= (side * overlap) / 2;
        }
      }
      front.globalAlpha = 1;
      let spoken: IBox | undefined;
      const mate = actors.find(({ isMine }) => !isMine);
      const isCued = !!mateCue && !!mate && mateCue.shown > 0;
      for (const { shown, x, y } of tags) {
        front.globalAlpha = (1 - lean) * (1 - hush);
        const height = cut ? 0 : pill(front, x, y, shown.name, zoom, shown.isMine ? { fill: "#cc6079", color: "#ffffff" } : { fill: "#69647f", color: "#ffffff" });
        front.globalAlpha = 1;
        if (!shown.line || (isCued && shown === mate)) continue;
        spoken = bubble(front, x, y - height - 5 * px, shown, frame, spoken);
      }
      if (isCued) {
        if (spoken) block(spoken.left, spoken.right, spoken.top, spoken.bottom);
        const at = mateCue.settle([...blocks, ...notices]);
        front.save();
        front.translate(view.left, view.top);
        front.scale(px, px);
        mateCue.draw(front, mate.spec, time);
        front.restore();
        // 화면 밖에서 한 말은 가리키는 얼굴이 말한다.
        if (mate.line) bubble(front, view.left + at.x * px, view.top + (at.top - 4) * px, mate, frame, spoken);
      }

      if (past) {
        front.save();
        front.setTransform(1, 0, 0, 1, 0, 0);
        front.globalAlpha = past.alpha;
        front.drawImage(past.image, 0, 0);
        front.restore();
      }

      if (iris) {
        const open = iris.t < 0.5 ? 1 - smooth(iris.t * 2) : smooth(iris.t * 2 - 1);
        const hole = new Path2D();
        hole.rect(view.left - 2, view.top - 2, view.right - view.left + 4, view.bottom - view.top + 4);
        hole.arc(iris.x, iris.y, open * Math.hypot(view.right - view.left, view.bottom - view.top), 0, Math.PI * 2);
        const look = CURTAIN[scene.isNight ? "night" : "day"];
        front.fillStyle = look.cloth;
        front.fill(hole, "evenodd");
        front.save();
        front.clip(hole, "evenodd");
        drawPrint(front, view, look.print, isStill ? 0 : time, px);
        front.restore();
        if (open > 0.01 && open < 0.99) {
          front.beginPath();
          front.arc(iris.x, iris.y, open * Math.hypot(view.right - view.left, view.bottom - view.top), 0, Math.PI * 2);
          front.lineWidth = 8 * px;
          front.strokeStyle = look.hem;
          front.stroke();
        }
        if (iris.held !== undefined) drawTitle(front, family, view, title, iris.held, zoom, isStill);
      }
      return !gpu || (scene.inside ? !!shot?.hasRoom : (onGpu?.size ?? 0) === actors.length);
    },
  };
};
