/** 파츠 이름과 색. 색은 #rrggbb이고 보조 색은 줄무늬나 리본처럼 두 번째 색이 필요한 파츠만 쓴다 */
export type TPart = [name: string, color?: string | null, accent?: string | null];

/** 캐릭터 한 명의 파츠 조합. design/tamagotchi/cast.mjs의 한 줄과 같은 모양이다 */
export interface ICharacterSpec {
  name?: string;
  seed?: number;
  /** 키(cm). 그림은 그대로이고 무대에 세울 때의 배율(stature.ts)만 바뀐다 */
  height?: number;
  skin?: string;
  hair: TPart;
  back?: TPart;
  hat?: TPart;
  top: TPart;
  bottom: TPart;
  shoes?: string;
  /** 신발을 벗은 맨발. 저장하는 값이 아니고 만나기에서 물에 들어갈 때만 쓴다 */
  barefoot?: boolean;
  /** 뜨거운 물에 달아오른 볼. 저장하는 값이 아니고 만나기에서 몸을 담글 때만 쓴다 */
  flushed?: boolean;
  eyes?: string;
  mouth?: string;
  lashes?: boolean;
  lash?: string;
  glasses?: TPart;
  /** 머리와 모자 위에 덧그리는 효과(EFFECT). 저장하는 값이 아니고 캐릭터의 기분 표정에만 쓴다 */
  effect?: string;
  /** 두 손으로 입에 대고 먹는 음식(FOOD). 팔을 입까지 올리는 것은 rig.ts가 해서 canvas에서만 쓴다 */
  nibble?: string;
  /** 눈물 웅덩이에 엎어진 모습. 연인 키우기 게이지가 모두 0일 때만 쓴다 */
  collapsed?: boolean;
  /** 뒤에서 본 모습. 저장하는 값이 아니고 만나기에서 화면 안쪽으로 걸을 때만 쓴다. rig.ts의 rearOf로 만든다 */
  isBack?: boolean;
  left?: TPart;
  right?: TPart;
  both?: TPart;
}

export const INK: string;
/** 물건을 든 왼손 자리. 옆으로 들 때, 가슴 앞에 두 손으로 들 때, 입에 대고 먹을 때다 */
export const HOLD_HAND: readonly [number, number];
export const FRONT_HAND: readonly [number, number];
export const NIBBLE_HAND: readonly [number, number];
/** 덮는 모자를 쓰면 앞머리 대신 모자 밑 옆머리만 그린다 */
export const COVERING_HATS: Set<string>;
export const BLUSH: string;
export const HAIR_FRONT: Record<string, unknown>;
export const HAIR_BACK: Record<string, unknown>;
export const HAT: Record<string, unknown>;
export const GLASSES: Record<string, unknown>;
export const TOP: Record<string, unknown>;
export const BOTTOM: Record<string, unknown>;
export const HELD: Record<string, unknown>;
export const FOOD: Record<string, unknown>;
export const FRONT: Record<string, unknown>;
export const EFFECT: Record<string, unknown>;
export const FACE: { eyes: Record<string, unknown>; mouth: Record<string, unknown> };
/** 깜빡일 때 눈알 대신 긋는 감은 눈. 눈알이 있는 쪽만 그린다 */
export const lids: (hasLeft: boolean, hasRight: boolean, isLashed: boolean) => string;
/** 화났을 때 등 뒤로 치솟는 불길의 밑동 y */
export const FIRE_BASE: number;
/** SVG 조각에 적힌 색을 모두 화면에 보이는 바랜 색으로 바꾼다. character와 lids는 이미 거친 것을 준다. 색 하나만 넣어도 된다 */
export const fade: (svg: string) => string;
/** 갈색 잉크 선을 스스로 두르고 색도 바래게 한 조각이라, 밖에서 선 색과 굵기를 정하지 않아도 된다 */
export const character: (spec: ICharacterSpec) => string;
/** character에서 표정에 따라 바뀌는 부위(볼, 눈, 입, 눈썹)만 그린 조각 */
export const faces: (spec: ICharacterSpec) => string;
/** armShape.ts가 휘어 쓸 팔. arm-l은 내린 팔, arm-r은 겨드랑이에 가리던 데까지 그린 온전한 팔이다 */
export const limbs: (spec: ICharacterSpec) => string;
/** id는 SVG filter id다. 한 문서에 여러 명을 그릴 때 겹치지 않게 다르게 준다 */
export const svgOf: (spec: ICharacterSpec, size?: number, id?: string) => string;
