import type { IInk } from "@/features/pet/ink";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { ARM_FRONT, BITES, figureOf, LID_AT, warpOf, type IFigure, type IPlace, type IPose } from "@/features/pet/rig";
import { bakeInks, type ISheet } from "./bake";
import { cheekSheet, eyeSheet, faceSheet, plainSheet } from "./face";
import type { Gpu, IProgram, ITarget, TUniforms } from "./gl";
import { bendSprite, createSprite, createSpriteCache, drawSprite, rectOf, type ISprite, type TKiln } from "./sprite";

/**
 * rig.ts의 인형을 GPU로 그린다. 부위마다 쉬는 자세로 한 번 구워 두고, 매 프레임에는 격자만 rig의 warpOf로 옮긴다.
 * 그래서 관절과 자세는 canvas로 그릴 때와 똑같이 움직인다
 */

interface IPart {
  part: string;
  /** cover는 어깨선을 덮는 조각, shin은 정강이다. 자세에 따라 이것만 뺀다 */
  role?: "cover" | "shin";
  key: string;
  bake: () => ISheet;
}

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
  "held-l": { dx: 1.6, dy: 2.8, strength: 0.45, tint: ON_CLOTH },
  "held-r": { dx: 1.6, dy: 2.8, strength: 0.45, tint: ON_CLOTH },
  front: { dx: 1, dy: 3, strength: 0.5, tint: ON_CLOTH },
  food: { dx: 0.8, dy: 2.4, strength: 0.4, tint: ON_SKIN },
};

/** 앞머리 그늘. 뒷머리에도 지면 둘 사이에 금이 생겨서 얼굴에서만 받는다 */
const FRINGE_CAST = { dx: 1.6, dy: 5.4, strength: 0.7 };

/** 부위가 부푼 둥글기(그림 칸). 여기 없으면 옷감처럼 부푼다. 앞머리와 뒷머리는 같아야 이어져 보인다 */
const ROUNDNESS: Record<string, number> = { head: 46, "hair-front": 32, "hair-back": 32, "hood-front": 40, "hood-back": 40, hat: 34 };
const CLOTH_ROUNDNESS = 20;
/** 셰이더의 u_fabric 번호. 0은 면, 1은 니트, 2는 데님, 3은 가죽과 나일론, 4는 털이다. -1은 결을 넣지 않는다 */
const FABRICS: Record<string, number> = {
  sweater: 1, turtleneck: 1, cardigan: 1, vest: 1, nordic: 1, beanie: 1,
  denim: 2, jeans: 2, widedenim: 2, denimskirt: 2,
  leather: 3, padding: 3, raincoat: 3, puffervest: 3, wind: 3, leatherpants: 3, leatherskirt: 3,
  fleece: 4, shearling: 4, fur: 4, tweed: 4, bearhood: 4,
};
const fabricOf = (part: string, { top, bottom, hat }: ICharacterSpec) => {
  if (part === "torso" || part.startsWith("arm")) return FABRICS[top[0]] ?? 0;
  if (part === "bottom") return FABRICS[bottom[0]] ?? 0;
  if (part === "hat" || part.startsWith("hood")) return FABRICS[hat?.[0] ?? ""] ?? 0;
  return -1;
};
const HAIR_PARTS = new Set(["hair-front", "hair-back", "hair-line"]);
/** 얼굴에 납작하게 붙은 부위. 머리와 같은 굴곡으로 빛을 받는다 */
const ON_FACE = new Set(["cheek", "eye", "eye-line", "mouth"]);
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

/** 같은 이름으로 같은 선과 색을 구우면 같은 그림이다 */
const keyOf = (name: string, inks: IInk[]) => {
  let hash = 2166136261;
  const mix = (v: number) => {
    hash = Math.imul(hash ^ v, 16777619);
  };
  const mixText = (text: string | undefined) => {
    for (const letter of text ?? "-") mix(letter.charCodeAt(0));
  };
  for (const { points, fill, stroke, width, fillOpacity, strokeOpacity, clip } of inks) {
    for (const v of points) mix(Math.round(v * 16));
    mixText(fill);
    mixText(stroke);
    for (const v of [width, fillOpacity, strokeOpacity]) mix(Math.round(v * 100));
    for (const { points: edge } of clip ?? []) for (const v of edge) mix(Math.round(v * 16));
  }
  return `${name}:${inks.length}:${hash >>> 0}`;
};

/** ratio는 그림 한 칸을 구울 화소 수다 */
export const createFigurePainter = (gpu: Gpu, programs: { sprite: IProgram; shade: IProgram }, kiln: TKiln, ratio: number) => {
  const sprites = createSpriteCache(gpu, kiln, SPRITE_LIMIT);
  const figures = new WeakMap<IFigure, IPart[]>();
  /** 자리마다 마지막으로 다 구워 그린 차림. 새 차림을 굽는 몇 프레임 동안 이것을 그린다 */
  const worn: ILook[] = [];

  /** 인형을 따로 구울 조각으로 나눈다. 같은 인형이면 다시 나누지 않는다 */
  const partsOf = ({ figure, spec }: ILook): IPart[] => {
    const cached = figures.get(figure);
    if (cached) return cached;
    const parts: IPart[] = [];
    const [, hairColor] = spec.hair;
    const add = (part: string, inks: IInk[], role?: IPart["role"]) => {
      if (inks.length === 0) return;
      const isLashed = part === "eye" && !!spec.lashes;
      const merge = part === "hair-front" && figure.hidesSeam && figure.head ? { back: figure.hairBack, front: [figure.head, ...figure.groups.flatMap(group => (group.part === "ear" ? group.inks : []))] } : undefined;
      const bake = () => {
        if (part === "eye") return eyeSheet(inks, ratio * 1.4, isLashed);
        if (part === "cheek") return cheekSheet(inks, ratio);
        if (part === "eye-line" || part === "mouth") return faceSheet(inks, ratio * 1.4);
        if (role === "cover") return plainSheet(inks, ratio);
        return bakeInks(inks, {
          ratio,
          roundness: ROUNDNESS[part] ?? CLOTH_ROUNDNESS,
          skin: spec.skin ?? "#ffe3cf",
          // 후드 안쪽 머리는 얼굴 구멍으로 잘라 둔 조각이다. 묶은 끈은 머리 부위에 있어도 천이다.
          isHair: ink => (HAIR_PARTS.has(part) || (part === "hood-front" && !!ink.clip)) && ink.fill !== undefined && (ink.fill !== spec.back?.[1] || ink.fill === hairColor),
          merge,
        });
      };
      // 굽는 데 쓰는 것은 모두 열쇠에 넣는다. 뒷머리만 바꿔도 앞머리의 이음매가 달라진다.
      const key = keyOf([part, role, isLashed, spec.skin].join(), merge ? [...inks, ...merge.back, ...merge.front] : inks);
      parts.push({ part, role, key, bake });
    };

    const isSeen = new Set<string>();
    for (const [index, { part, inks }] of figure.groups.entries()) {
      if (part === "eye") {
        // 왼눈과 오른눈 사이에 눈썹이 끼어 나뉘어 있어도 한 장에 굽는다.
        if (!isSeen.has(part)) add(part, figure.groups.filter(group => group.part === part).flatMap(group => group.inks));
        isSeen.add(part);
      } else if (part === "hair-line") {
        // 앞머리에 새긴 머릿결이라 앞머리와 같이 굽는다.
        if (figure.groups[index - 1]?.part !== "hair-front") add(part, inks);
      } else if (part === "hair-front") {
        const next = figure.groups[index + 1];
        add(part, next?.part === "hair-line" ? [...inks, ...next.inks] : inks);
      } else if (part.startsWith("arm")) {
        add(part, inks.filter(ink => ink.cap === "butt" && !ink.fill), "cover");
        add(part, inks.filter(ink => ink.cap !== "butt" || !!ink.fill));
      } else if (part.startsWith("leg")) {
        add(part, inks.slice(0, 1), "shin");
        add(part, inks.slice(1));
      } else add(part, inks);
    }
    if (figure.lids.length > 0) parts.push({ part: "lids", key: keyOf("lids", figure.lids), bake: () => faceSheet(figure.lids, ratio * 1.4) });
    figures.set(figure, parts);
    return parts;
  };

  /** 차림에 쓸 그림을 모은다. 아직 못 구운 조각이 있으면 비운다 */
  const gather = (look: ILook) => {
    const pieces: IPiece[] = [];
    const parts = partsOf(look);
    for (const { part, role, key, bake } of parts) {
      const sprite = sprites.get(key, () => createSprite(gpu, bake(), part.startsWith("arm") || part.startsWith("leg") ? LIMB_GRID : undefined));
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
      const pieces = all.filter(({ part }) => part !== "lids");
      const [lids, head, torso] = ["lids", "head", "torso"].map(spriteAt);
      // 앞머리가 얼굴에 그늘을 드리운다.
      const fringe = spriteAt("hair-front");
      const fringeCast = fringe && {
        u_cast: fringe.soft,
        u_castBox: rectOf(fringe.box),
        u_castShift: fringeShiftOf(figure, pose),
        u_castTint: ON_SKIN,
      };
      const raised = new Set<string>();
      if (pose.armL > ARM_FRONT && figure.arms[0] !== "front") raised.add("arm-l");
      if (pose.armR > ARM_FRONT && figure.arms[1] !== "front") raised.add("arm-r");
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
          u_haze: [0, 0, 0, 0],
          u_bites: BITTEN,
          u_biteCount: part === "food" ? pose.bites : 0,
        });
      };

      for (const piece of pieces) {
        if (raised.has(piece.part) || (isSeated && isLeg(piece.part))) continue;
        drawPiece(piece);
        const isLastTorso = piece.part === "torso" && pieces.findLast(({ part }) => part === "torso") === piece;
        // 앉으면 앞으로 뻗은 신발이 옷자락 위로 올라온다.
        if (isSeated && isLastTorso) for (const leg of pieces) if (isLeg(leg.part) && !(figure.coversShins && leg.role === "shin")) drawPiece(leg);
      }
      for (const piece of pieces) if (raised.has(piece.part) && piece.role !== "cover") drawPiece(piece);
    },
    sweep: () => sprites.sweep(),
  };
};
