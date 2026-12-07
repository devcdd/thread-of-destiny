/** 파츠 이름과 색. 색은 #rrggbb이고 보조 색은 줄무늬나 리본처럼 두 번째 색이 필요한 파츠만 쓴다 */
export type TPart = [name: string, color?: string | null, accent?: string | null];

/** 캐릭터 한 명의 파츠 조합. design/tamagotchi/cast.mjs의 한 줄과 같은 모양이다 */
export interface ICharacterSpec {
  name?: string;
  seed?: number;
  skin?: string;
  hair: TPart;
  back?: TPart;
  hat?: TPart;
  top: TPart;
  bottom: TPart;
  shoes?: string;
  eyes?: string;
  mouth?: string;
  lashes?: boolean;
  lash?: string;
  glasses?: boolean;
  /** 머리와 모자 위에 덧그리는 효과(EFFECT). 저장하는 값이 아니고 캐릭터의 기분 표정에만 쓴다 */
  effect?: string;
  /** 있으면 눈을 깜빡인다. 값(초)만큼 깜빡임을 앞당겨 여러 명이 같이 깜빡이지 않게 한다 */
  blink?: number;
  /** 눈물 웅덩이에 엎어진 모습. 연인 키우기 게이지가 모두 0일 때만 쓴다 */
  collapsed?: boolean;
  left?: TPart;
  right?: TPart;
  both?: TPart;
}

export const INK: string;
export const BLUSH: string;
export const HAIR_FRONT: Record<string, unknown>;
export const HAIR_BACK: Record<string, unknown>;
export const HAT: Record<string, unknown>;
export const TOP: Record<string, unknown>;
export const BOTTOM: Record<string, unknown>;
export const HELD: Record<string, unknown>;
export const FOOD: Record<string, unknown>;
export const FRONT: Record<string, unknown>;
export const EFFECT: Record<string, unknown>;
export const FACE: { eyes: Record<string, unknown>; mouth: Record<string, unknown> };
export const character: (spec: ICharacterSpec) => string;
/** id는 SVG filter id다. 한 문서에 여러 명을 그릴 때 겹치지 않게 다르게 준다 */
export const svgOf: (spec: ICharacterSpec, size?: number, id?: string) => string;
