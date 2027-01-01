import type { ICharacterSpec } from "@/features/pet/parts.js";
import { isOverlapped, seamOf, strokesOf, type IArm, type IStroke } from "@/features/pet/armShape";
import { armOf, armPlacer, BITES, claspedArmOf, figureOf, frontArmsOf, heldPiecesOf, isArmBehind, isInClasp, LID_AT, seatedPartsOf, seatKindOf, stackOf, warpOf, type IFigure, type IHeldPiece, type IPlace, type IPose, type TClaspLayer } from "@/features/pet/rig";
import { bakeFlat } from "./bake";
import { createPartsOf, keyOf, ON_FACE, type IPart, type TExtraParts } from "./figureParts";
import type { Gpu, IProgram, ITarget, TUniforms } from "./gl";
import { bendLimb, createLimb, createLines, weaveLines, type ILimbSprite, type ILines } from "./limb";
import { bendSprite, createSprite, createSpriteCache, drawSprite, rectOf, type ISprite, type TKiln } from "./sprite";

/**
 * rig.ts의 인형을 GPU로 그린다. 부위마다 쉬는 자세로 한 번 구워 두고, 매 프레임에는 격자만 rig의 warpOf로 옮긴다.
 * 그래서 관절과 자세는 canvas로 그릴 때와 똑같이 움직인다
 */

interface IPiece extends Pick<IPart, "part" | "at"> {
  sprite: ISprite;
}

interface ILook {
  figure: IFigure;
  spec: ICharacterSpec;
}

interface ICast {
  dx: number;
  dy: number;
  strength: number;
  tint: readonly [number, number, number];
}

/** 살갗에 지는 그늘은 붉고, 옷에 지는 그늘은 보랏빛이다 */
const ON_SKIN = [0.72, 0.44, 0.42] as const;
const ON_CLOTH = [0.5, 0.4, 0.56] as const;

/** 부위가 그 아래 부위에 드리우는 그늘의 방향과 진하기. canvas로 그릴 때(rig.ts의 HEAD_CAST)와 맞춘다 */
const CASTS: Record<string, ICast> = {
  head: { dx: 0.6, dy: 2.2, strength: 0.4, tint: ON_CLOTH },
  "hood-front": { dx: 0.5, dy: 1.8, strength: 0.4, tint: ON_SKIN },
  "hair-rear": { dx: 0.6, dy: 2.2, strength: 0.4, tint: ON_CLOTH },
  "hood-rear": { dx: 0.6, dy: 2.2, strength: 0.4, tint: ON_CLOTH },
  hat: { dx: 0.4, dy: 1.6, strength: 0.32, tint: ON_SKIN },
  glasses: { dx: 0.2, dy: 0.8, strength: 0.16, tint: ON_SKIN },
  torso: { dx: 0.2, dy: 1.4, strength: 0.3, tint: ON_CLOTH },
  bottom: { dx: 0.2, dy: 1.4, strength: 0.32, tint: ON_SKIN },
  "arm-l": { dx: 0.7, dy: 0.9, strength: 0.24, tint: ON_CLOTH },
  "arm-r": { dx: 0.7, dy: 0.9, strength: 0.24, tint: ON_CLOTH },
  "held-l": { dx: 0.6, dy: 1.1, strength: 0.26, tint: ON_CLOTH },
  "held-r": { dx: 0.6, dy: 1.1, strength: 0.26, tint: ON_CLOTH },
  front: { dx: 0.4, dy: 1.2, strength: 0.28, tint: ON_CLOTH },
  food: { dx: 0.3, dy: 1, strength: 0.22, tint: ON_SKIN },
};

/** 앞머리 그늘. 뒷머리에도 지면 둘 사이에 금이 생겨서 얼굴에서만 받는다 */
const FRINGE_CAST = { dx: 0.5, dy: 1.8, strength: 0.38 };
/** 앞머리 그늘이 밀린 폭을 재는 이마의 한 점 */
const FOREHEAD = [100, 30] as const;

/** 휘는 그림의 격자 간격. 몸이 가늘어서 가구보다 촘촘해야 하고, 관절에서 크게 꺾이는 팔다리는 더 촘촘하게 넘긴다 */
const GRID = 6;
const LIMB_GRID = 3.5;
/** 눈동자만 옮기고 입꼬리만 올리려면 눈과 입 하나가 여러 칸으로 나뉘어야 한다 */
const FACE_GRID: Record<string, number> = { eye: 1.3, "eye-line": 2, brow: 2, mouth: 0.9 };
/** 몸판은 팔을 들면 겨드랑이 둘레만 당겨져서, 성기면 소매와 만나는 선이 어긋난다 */
const TORSO_GRID = 2.5;
const TORSO_DENSE = { bottom: 94, rest: GRID };
/** 두 사람의 앞모습과 뒷모습이 함께 남는 수다 */
const SPRITE_LIMIT = 110;
const BITTEN = new Float32Array(BITES.flat());

/** 손에 쥔 물건이 몸과 얼굴에 드리우는 그늘. 손가락은 물건에 바로 닿아 있어서 드리우지 않는다 */
const HELD_CAST: ICast = { dx: 0.5, dy: 1, strength: 0.22, tint: ON_SKIN };
/** 물건은 휘지 않아서 격자를 성기게 놓는다 */
const HELD_GRID = 12;

/** 앞머리 그늘도 빛나는 효과도 받지 않는 부위 */
const PLAIN = { u_castStrength: 0, u_alpha: 1, u_puff: 1, u_glow: 0, u_bites: BITTEN, u_biteCount: 0 };

const HOME: IPlace = { anchorX: 0, anchorY: 0, x: 0, y: 0, angle: 0, scale: 1, stretchX: 1, stretchY: 1 };

/** 고개를 돌리면 앞머리가 얼굴보다 더 밀린다. 그만큼 그늘도 밀어서 얼굴 좌표로 돌려준다 */
const fringeShiftOf = (figure: IFigure, pose: IPose) => {
  const [front, face] = ["hair-front", "head"].map(part => {
    const at = { x: 0, y: 0 };
    warpOf(part, figure, pose, HOME)(FOREHEAD[0], FOREHEAD[1], at);
    return at;
  });
  return [FRINGE_CAST.dx + front!.x - face!.x, FRINGE_CAST.dy + front!.y - face!.y];
};

const heldKeys = new WeakMap<object, string>();
const heldKeyOf = (name: string, inks: IHeldPiece["inks"]) => {
  const key = heldKeys.get(inks) ?? keyOf(name, inks);
  heldKeys.set(inks, key);
  return key;
};

/** ratio는 그림 한 칸을 구울 화소 수다 */
export const createFigurePainter = (gpu: Gpu, programs: { figure: IProgram; figureShade: IProgram; limbShade: IProgram }, kiln: TKiln, ratio: number) => {
  const sprites = createSpriteCache(gpu, kiln, SPRITE_LIMIT);
  const partsOf = createPartsOf(ratio, true);
  /** 굴곡이 없는 면 */
  const flat = gpu.values({ width: 1, height: 1, data: new Float32Array(4) });
  const lines = new Map<string, ILines>();
  const linesOf = (color: string) => {
    const made = lines.get(color) ?? createLines(gpu, color);
    lines.set(color, made);
    return made;
  };
  /** 자리마다 마지막으로 다 구워 그린 차림. 새 차림을 굽는 몇 프레임 동안 이것을 그린다 */
  const worn: ILook[] = [];

  /** 차림에 쓸 그림을 모은다. 아직 못 구운 조각이 있으면 비운다. 앉은 하체와 나눈 바지는 앉거나 돌아설 때만 쓰여서 extra로 따로 모은다 */
  const gather = (look: ILook, extra?: TExtraParts) => {
    const pieces: IPiece[] = [];
    const parts = partsOf(look.figure, extra);
    for (const { part, at, key, bake } of parts) {
      const isTrousers = /^(sat-)?bottom$/.test(part) && !look.figure.isSkirt;
      const isLimb = isTrousers || /^(leg|sat|knelt|bottom-)/.test(part);
      const isArm = part.startsWith("arm-");
      const sprite = sprites.get(key, () => (isArm ? createLimb(gpu, bake(), look.figure.limb!) : createSprite(gpu, bake(), part === "torso" ? TORSO_GRID : isLimb ? LIMB_GRID : (FACE_GRID[part] ?? GRID), isTrousers ? 100 : undefined, part === "torso" ? TORSO_DENSE : undefined)));
      if (sprite) pieces.push({ part, at, sprite });
    }
    return pieces.length === parts.length ? pieces : undefined;
  };

  return {
    figureOf: (spec: ICharacterSpec) => figureOf(spec, 0),
    /** slot의 캐릭터를 그릴 그림이 구워졌는지. 새 차림을 굽는 동안에도 앞서 입은 차림이 남아 있으면 그릴 수 있다 */
    isReady(slot: number, next: ICharacterSpec) {
      const look = { figure: figureOf(next, 0), spec: next };
      if (gather(look)) worn[slot] = look;
      return !!worn[slot] && !!gather(worn[slot]);
    },
    /** 곧 쓸 차림을 이번 프레임에 남은 시간만큼만 미리 굽는다 */
    warm(next: ICharacterSpec) {
      const look = { figure: figureOf(next, 0), spec: next };
      if (gather(look) && !look.figure.isSkirt) gather(look, "halves");
    },
    /** slot은 캐릭터마다 하나씩 쓰는 번호다. layer를 주면 감싸 안은 몸의 그 층만 그린다 */
    draw(target: ITarget, slot: number, next: ICharacterSpec, pose: IPose, place: IPlace, uniforms: TUniforms, layer?: TClaspLayer) {
      const look = { figure: figureOf(next, 0), spec: next };
      if ((layer === "far" || layer === "near") && !claspedArmOf(look.figure, pose, layer)) return;
      const ready = gather(look);
      if (ready) worn[slot] = look;
      const all = ready ?? (worn[slot] && gather(worn[slot]));
      if (!all) return;
      const { figure } = worn[slot]!;
      const isShown = isInClasp(figure, pose, layer);
      const spriteAt = (name: string) => all.find(({ part }) => part === name)?.sprite;
      const inFront = frontArmsOf(figure, pose);
      const seated = seatedPartsOf(figure, pose);
      const seat = seatKindOf(pose);
      // 앉기 시작할 때부터 구워 둬야 다 앉았을 때 바로 바꿔 그린다. 아직 못 구웠으면 서 있는 그림을 접은 채로 둔다.
      const seatPieces = seat && gather(worn[slot]!, seat);
      const seatedOn = (at: number | undefined) => (at !== undefined && seated.has(at) ? seatPieces?.find(piece => piece.at === at) : undefined);
      // 처음 돌아설 때 나눈 바지를 아직 못 구웠으면 한 장짜리 바지를 그대로 그린다.
      const stack = stackOf(figure, pose);
      const halves = stack.some(({ at }) => at === undefined) ? gather(worn[slot]!, "halves") : undefined;
      const wholeBottom = halves ? undefined : all.find(({ part }) => part === "bottom");
      const pieces = stack.flatMap(({ part, at }) => (at === undefined ? (halves?.find(each => each.part === part) ?? (part === stack.findLast(each => each.at === undefined)!.part && wholeBottom ? wholeBottom : [])) : (all.find(each => each.at === at) ?? [])));
      const lids = spriteAt("lids");
      // 앞머리가 얼굴에 그늘을 드리운다.
      const fringe = spriteAt("hair-front");
      const fringeCast = fringe && {
        u_cast: fringe.soft,
        u_castBox: rectOf(fringe.box),
        u_castShift: fringeShiftOf(figure, pose),
        u_castTint: ON_SKIN,
      };

      const drawPiece = ({ part, sprite: own }: IPiece) => {
        const isShut = part === "eye" && pose.blink < LID_AT;
        if (isShut && !lids) return;
        const sprite = isShut ? lids! : own;
        bendSprite(sprite, warpOf(isShut ? "eye-line" : part, figure, pose, place));
        const cast = CASTS[part.replace(/^(sat|knelt)-/, "").replace(/^bottom-./, "bottom")];
        if (cast) drawSprite(gpu, programs.figureShade, target, sprite, { ...uniforms, u_shift: [cast.dx * place.scale, cast.dy * place.scale], u_tint: cast.tint, u_strength: cast.strength }, "shade");
        const catchesFringe = !!fringeCast && (ON_FACE.has(part) || part === "head");
        drawSprite(gpu, programs.figure, target, sprite, {
          ...uniforms,
          ...(catchesFringe ? fringeCast : {}),
          u_castStrength: !catchesFringe ? 0 : part === "eye" || part === "eye-line" ? 0.15 : FRINGE_CAST.strength,
          u_alpha: 1,
          u_puff: 1,
          // back-effect는 화났을 때 등 뒤로 치솟는 불이다.
          u_glow: part === "back-effect" ? 0.45 : 0,
          u_bites: BITTEN,
          u_biteCount: part === "food" ? pose.bites : 0,
        });
      };

      const drawHeld = ({ name, inks, warp }: IHeldPiece) => {
        const isCurl = name.startsWith("curl");
        const sprite = sprites.get(heldKeyOf(name, inks), () => createSprite(gpu, bakeFlat(inks, ratio, !isCurl), HELD_GRID));
        if (!sprite) return;
        bendSprite(sprite, warp);
        if (!isCurl) drawSprite(gpu, programs.figureShade, target, sprite, { ...uniforms, u_shift: [HELD_CAST.dx * place.scale, HELD_CAST.dy * place.scale], u_tint: HELD_CAST.tint, u_strength: HELD_CAST.strength }, "shade");
        drawSprite(gpu, programs.figure, target, sprite, { ...uniforms, ...PLAIN });
      };
      const pixel = 2 / (Math.abs((uniforms.u_view as readonly number[])[0]!) * target.width);
      const drawLines = (strokes: IStroke[], put: ReturnType<typeof armPlacer>) => {
        for (const color of new Set(strokes.map(stroke => stroke.color))) {
          const { box, paint, mesh } = linesOf(color);
          const { rest, live } = weaveLines(strokes.filter(stroke => stroke.color === color), put, place.scale, pixel);
          if (rest.length === 0) continue;
          mesh.update(0, rest);
          mesh.update(1, live);
          gpu.draw(programs.figure, target, { ...uniforms, u_paint: paint, u_relief: flat, u_box: rectOf(box), u_reliefBox: rectOf(box), u_shift: [0, 0], ...PLAIN }, { blend: "over", mesh, range: [0, rest.length / 2] });
        }
      };
      const armAt = (part: string) => armOf(figure, pose, part === "arm-r");
      const drawLimb = (arm: IArm, sprite: ILimbSprite, isRight: boolean) => {
        const put = armPlacer(pose, place, isRight);
        const { fore, end } = bendLimb(sprite, arm, put);
        const cast = CASTS[isRight ? "arm-r" : "arm-l"]!;
        drawSprite(gpu, programs.limbShade, target, sprite, { ...uniforms, u_shift: [cast.dx * place.scale, cast.dy * place.scale], u_tint: cast.tint, u_strength: cast.strength }, "shade");
        const strokes = strokesOf(arm);
        const upper = isArmBehind(figure, pose, isRight) ? strokes.upper : [...strokes.seam, ...strokes.upper];
        const fill = (from: number, to: number) => drawSprite(gpu, programs.figure, target, sprite, { ...uniforms, ...PLAIN }, "over", [from, to - from]);
        drawLines(strokes.side, put);
        if (!isOverlapped(arm)) {
          fill(0, end);
          drawLines([...upper, ...strokes.fore], put);
          return;
        }
        fill(0, fore);
        drawLines(upper, put);
        fill(fore, end);
        drawLines(strokes.fore, put);
      };
      const drawArm = (piece: IPiece) => {
        const held = heldPiecesOf(figure, pose, place, piece.part);
        const arm = armAt(piece.part);
        for (const each of held) if (each.isUnder) drawHeld(each);
        if (arm) drawLimb(arm, piece.sprite as ILimbSprite, piece.part === "arm-r");
        for (const each of held) if (!each.isUnder) drawHeld(each);
      };

      let hasChest = false;
      for (const piece of pieces) {
        if (!isShown(piece.part)) continue;
        if (piece.part === "arm-l" || piece.part === "arm-r") {
          if (!inFront.includes(piece.part)) drawArm(piece);
          continue;
        }
        drawPiece(seatedOn(piece.at) ?? piece);
        if (piece.part !== "torso" || hasChest) continue;
        hasChest = true;
        // 먼 팔은 몸통이 덮으니 팔이 붙은 선은 몸판의 가장자리가 된다.
        for (const part of ["arm-l", "arm-r"]) {
          const isRight = part === "arm-r";
          const arm = isArmBehind(figure, pose, isRight) ? armAt(part) : undefined;
          if (arm) drawLines(seamOf(arm), armPlacer(pose, place, isRight));
        }
      }
      for (const part of inFront) if (isShown(part)) drawArm(pieces.find(piece => piece.part === part)!);
    },
    sweep: () => sprites.sweep(),
  };
};
