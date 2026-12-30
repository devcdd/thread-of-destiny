import type { ICharacterSpec } from "@/features/pet/parts.js";
import { BITES, figureOf, LID_AT, liftsOf, warpOf, type IFigure, type IPlace, type IPose } from "@/features/pet/rig";
import { createPartsOf, ON_FACE, type IPart } from "./figureParts";
import type { Gpu, IProgram, ITarget, TUniforms } from "./gl";
import { bendSprite, createSprite, createSpriteCache, drawSprite, rectOf, type ISprite, type TKiln } from "./sprite";

/**
 * rig.ts의 인형을 GPU로 그린다. 부위마다 쉬는 자세로 한 번 구워 두고, 매 프레임에는 격자만 rig의 warpOf로 옮긴다.
 * 그래서 관절과 자세는 canvas로 그릴 때와 똑같이 움직인다
 */

interface IPiece extends Pick<IPart, "part" | "role"> {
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

/** 부위가 그 아래 부위에 드리우는 그늘의 방향과 진하기 */
const CASTS: Record<string, ICast> = {
  head: { dx: 1.6, dy: 7, strength: 0.75, tint: ON_CLOTH },
  "hood-front": { dx: 1.2, dy: 4.4, strength: 0.7, tint: ON_SKIN },
  hat: { dx: 1, dy: 4, strength: 0.55, tint: ON_SKIN },
  glasses: { dx: 0.6, dy: 2.2, strength: 0.3, tint: ON_SKIN },
  torso: { dx: 0.4, dy: 3.4, strength: 0.5, tint: ON_CLOTH },
  bottom: { dx: 0.4, dy: 3.4, strength: 0.6, tint: ON_SKIN },
  "arm-l": { dx: 1.8, dy: 2.4, strength: 0.42, tint: ON_CLOTH },
  "arm-r": { dx: 1.8, dy: 2.4, strength: 0.42, tint: ON_CLOTH },
  "lift-l": { dx: 1.8, dy: 2.4, strength: 0.42, tint: ON_SKIN },
  "lift-r": { dx: 1.8, dy: 2.4, strength: 0.42, tint: ON_SKIN },
  "held-l": { dx: 1.6, dy: 2.8, strength: 0.45, tint: ON_CLOTH },
  "held-r": { dx: 1.6, dy: 2.8, strength: 0.45, tint: ON_CLOTH },
  front: { dx: 1, dy: 3, strength: 0.5, tint: ON_CLOTH },
  food: { dx: 0.8, dy: 2.4, strength: 0.4, tint: ON_SKIN },
};

/** 앞머리 그늘. 뒷머리에도 지면 둘 사이에 금이 생겨서 얼굴에서만 받는다 */
const FRINGE_CAST = { dx: 1.6, dy: 5.4, strength: 0.7 };

/** 셰이더의 u_fabric 번호. 0은 면, 1은 니트, 2는 데님, 3은 가죽과 나일론, 4는 털이다. -1은 결을 넣지 않는다 */
const FABRICS: Record<string, number> = {
  sweater: 1, turtleneck: 1, cardigan: 1, vest: 1, nordic: 1, beanie: 1,
  denim: 2, jeans: 2, widedenim: 2, denimskirt: 2,
  leather: 3, padding: 3, raincoat: 3, puffervest: 3, wind: 3, leatherpants: 3, leatherskirt: 3,
  fleece: 4, shearling: 4, fur: 4, tweed: 4, bearhood: 4,
};
const fabricOf = (part: string, { top, bottom, hat }: ICharacterSpec) => {
  if (part === "torso" || part.startsWith("arm") || part.startsWith("lift")) return FABRICS[top[0]] ?? 0;
  if (part === "bottom") return FABRICS[bottom[0]] ?? 0;
  if (part === "hat" || part.startsWith("hood")) return FABRICS[hat?.[0] ?? ""] ?? 0;
  return -1;
};
const LIMB_GRID = 7;
const SPRITE_LIMIT = 70;
const BITTEN = new Float32Array(BITES.flat());

const HOME: IPlace = { anchorX: 0, anchorY: 0, x: 0, y: 0, angle: 0, scale: 1, stretchX: 1, stretchY: 1 };

/** 고개를 돌리면 앞머리가 얼굴보다 더 밀린다. 그만큼 그늘도 밀어서 얼굴 좌표로 돌려준다 */
const fringeShiftOf = (figure: IFigure, pose: IPose) => {
  const [front, face] = ["hair-front", "head"].map(part => {
    const at = { x: 0, y: 0 };
    warpOf(part, figure, pose, HOME)(100, 78, at);
    return at;
  });
  return [FRINGE_CAST.dx + front!.x - face!.x, FRINGE_CAST.dy + front!.y - face!.y];
};

/** ratio는 그림 한 칸을 구울 화소 수다 */
export const createFigurePainter = (gpu: Gpu, programs: { sprite: IProgram; shade: IProgram }, kiln: TKiln, ratio: number) => {
  const sprites = createSpriteCache(gpu, kiln, SPRITE_LIMIT);
  const partsOf = createPartsOf(ratio);
  /** 자리마다 마지막으로 다 구워 그린 차림. 새 차림을 굽는 몇 프레임 동안 이것을 그린다 */
  const worn: ILook[] = [];

  /** 차림에 쓸 그림을 모은다. 아직 못 구운 조각이 있으면 비운다 */
  const gather = (look: ILook) => {
    const pieces: IPiece[] = [];
    const parts = partsOf(look.figure, look.spec);
    for (const { part, role, key, bake } of parts) {
      const sprite = sprites.get(key, () => createSprite(gpu, bake(), /^(arm|lift|leg)/.test(part) ? LIMB_GRID : undefined));
      if (sprite) pieces.push({ part, role, sprite });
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
    /** slot은 캐릭터마다 하나씩 쓰는 번호다 */
    draw(target: ITarget, slot: number, next: ICharacterSpec, pose: IPose, place: IPlace, uniforms: TUniforms) {
      const look = { figure: figureOf(next, 0), spec: next };
      const ready = gather(look);
      if (ready) worn[slot] = look;
      const all = ready ?? (worn[slot] && gather(worn[slot]));
      if (!all) return;
      const { figure, spec } = worn[slot]!;
      const spriteAt = (name: string) => all.find(({ part, role }) => part === name && !role)?.sprite;
      const lifts = liftsOf(figure, pose);
      const liftedOf = (part: string) => all.find(piece => piece.part === part);
      const pieces = all.filter(({ part }) => part !== "lids" && !part.startsWith("lift"));
      const [lids, head, torso] = ["lids", "head", "torso"].map(spriteAt);
      // 앞머리가 얼굴에 그늘을 드리운다.
      const fringe = spriteAt("hair-front");
      const fringeCast = fringe && {
        u_cast: fringe.soft,
        u_castBox: rectOf(fringe.box),
        u_castShift: fringeShiftOf(figure, pose),
        u_castTint: ON_SKIN,
      };
      const isSeated = pose.sit > 0.5 && !figure.isCollapsed;
      const isLeg = (part: string) => part.startsWith("leg");

      const drawPiece = ({ part, sprite: own, role }: IPiece) => {
        const isShut = part === "eye" && pose.blink < LID_AT;
        if (isShut && !lids) return;
        const sprite = isShut ? lids! : own;
        bendSprite(sprite, warpOf(isShut ? "eye-line" : part, figure, pose, place));
        const cast = role ? undefined : CASTS[part];
        if (cast) drawSprite(gpu, programs.shade, target, sprite, { ...uniforms, u_shift: [cast.dx * place.scale, cast.dy * place.scale], u_tint: cast.tint, u_strength: cast.strength }, "shade");
        const isOnFace = ON_FACE.has(part) && !!head;
        const relief = isOnFace ? head : role === "cover" ? torso : undefined;
        const catchesFringe = !!fringeCast && (isOnFace || part === "head");
        drawSprite(gpu, programs.sprite, target, sprite, {
          ...uniforms,
          ...(relief ? { u_relief: relief.relief, u_reliefBox: rectOf(relief.box) } : {}),
          ...(catchesFringe ? fringeCast : {}),
          u_castStrength: !catchesFringe ? 0 : part === "eye" || part === "eye-line" ? 0.25 : FRINGE_CAST.strength,
          u_alpha: 1,
          u_puff: isOnFace || part === "head" ? 0.72 : 1,
          u_gloss: part === "glasses" ? 0.5 : isLeg(part) ? 0.16 : 0.03,
          u_shine: figure.hasShine ? 1 : 0.35,
          // back-effect는 화났을 때 등 뒤로 치솟는 불이다.
          u_glow: part === "eye" ? 0.1 : part === "back-effect" ? 0.45 : 0,
          u_fabric: fabricOf(part, spec),
          u_bites: BITTEN,
          u_biteCount: part === "food" ? pose.bites : 0,
        });
      };

      for (const piece of pieces) {
        if (isSeated && isLeg(piece.part)) continue;
        const lift = lifts.get(piece.part);
        if (!lift) drawPiece(piece);
        else if (!lift.isInFront && !piece.role) drawPiece(liftedOf(lift.arm.part)!);
        const isLastTorso = piece.part === "torso" && pieces.findLast(({ part }) => part === "torso") === piece;
        // 앉으면 앞으로 뻗은 신발이 옷자락 위로 올라온다.
        if (isSeated && isLastTorso) for (const leg of pieces) if (isLeg(leg.part) && !(figure.coversShins && leg.role === "shin")) drawPiece(leg);
      }
      for (const { arm, isInFront } of lifts.values()) if (isInFront) drawPiece(liftedOf(arm.part)!);
    },
    sweep: () => sprites.sweep(),
  };
};
