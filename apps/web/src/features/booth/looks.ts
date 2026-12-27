/**
 * 필터 한 벌의 보정 값. 셰이더(glFilter)가 이 순서대로 칠한다.
 * exposure는 밝기(스톱), bright는 중간 밝기, warmth와 tint는 색온도와 분홍/초록 쪽 기울기, fade는 검은색을 띄워 바랜 느낌을 낸다.
 * split은 어두운 곳에 shadow, 밝은 곳에 highlight 색을 섞는 양이고, gray는 grayMix 비율로 흑백을 섞는다.
 * glow는 흐리게 번진 사진을 스크린으로 얹어 빛이 번지게 하고, soft는 흐린 사진 쪽으로 섞어 초점을 무르게 한다.
 * smooth는 피부 쪽 잡티를 경계는 남기고 문지르는 양이다
 */
export interface IGrade {
  exposure: number;
  bright: number;
  contrast: number;
  saturation: number;
  warmth: number;
  tint: number;
  fade: number;
  split: number;
  shadow: TRgb;
  highlight: TRgb;
  gray: number;
  grayMix: TRgb;
  glow: number;
  soft: number;
  vignette: number;
  grain: number;
  smooth: number;
}

export type TRgb = [number, number, number];

const NEUTRAL: TRgb = [0.5, 0.5, 0.5];
const LUMA: TRgb = [0.299, 0.587, 0.114];

export const PLAIN_GRADE: IGrade = {
  exposure: 0,
  bright: 0,
  contrast: 0,
  saturation: 0,
  warmth: 0,
  tint: 0,
  fade: 0,
  split: 0,
  shadow: NEUTRAL,
  highlight: NEUTRAL,
  gray: 0,
  grayMix: LUMA,
  glow: 0,
  soft: 0,
  vignette: 0,
  grain: 0,
  smooth: 0,
};

export type TLookId =
  | "plain"
  | "bright"
  | "glow"
  | "peach"
  | "cool"
  | "vivid"
  | "film"
  | "vintage"
  | "dream"
  | "mono"
  | "softMono"
  | "filmMono";

export interface ILook {
  id: TLookId;
  name: string;
  /** 고를 때 피부 보정 막대를 이 값으로 맞춘다 */
  smooth: number;
  grade: Partial<Omit<IGrade, "smooth">>;
}

// 포토부스들이 내세우는 룩(뽀얗게 날린 흑백, 필름 톤, 복숭아빛 보정)을 참고해서, 강도를 끝까지 올렸을 때의 값으로 적는다.
export const LOOKS: ILook[] = [
  { id: "plain", name: "원본", smooth: 0, grade: {} },
  {
    id: "bright",
    name: "뽀샤시",
    smooth: 0.6,
    grade: { exposure: 0.22, bright: 0.18, contrast: -0.14, saturation: -0.06, tint: 0.08, fade: 0.05, glow: 0.5, highlight: [0.56, 0.5, 0.5], split: 0.3 },
  },
  {
    id: "glow",
    name: "화사하게",
    smooth: 0.3,
    grade: { exposure: 0.14, bright: 0.12, contrast: 0.06, saturation: 0.16, warmth: 0.08, glow: 0.22 },
  },
  {
    id: "peach",
    name: "복숭아",
    smooth: 0.4,
    grade: { exposure: 0.1, bright: 0.14, contrast: -0.06, saturation: -0.04, warmth: 0.16, tint: 0.2, glow: 0.3, split: 0.5, shadow: [0.52, 0.46, 0.5], highlight: [0.6, 0.52, 0.46] },
  },
  {
    id: "cool",
    name: "청량",
    smooth: 0.2,
    grade: { exposure: 0.1, bright: 0.06, contrast: 0.12, saturation: 0.1, warmth: -0.24, tint: -0.05, split: 0.35, shadow: [0.44, 0.5, 0.56], highlight: [0.48, 0.53, 0.55] },
  },
  {
    id: "vivid",
    name: "쨍하게",
    smooth: 0.1,
    grade: { exposure: 0.04, contrast: 0.26, saturation: 0.3, vignette: 0.15 },
  },
  {
    id: "film",
    name: "필름",
    smooth: 0.2,
    grade: { contrast: 0.08, saturation: -0.14, warmth: 0.2, fade: 0.16, split: 0.6, shadow: [0.44, 0.5, 0.52], highlight: [0.58, 0.53, 0.44], grain: 0.4, vignette: 0.22 },
  },
  {
    id: "vintage",
    name: "빈티지",
    smooth: 0.2,
    grade: { contrast: -0.1, saturation: -0.34, warmth: 0.18, tint: 0.04, fade: 0.28, split: 0.7, shadow: [0.56, 0.48, 0.42], highlight: [0.6, 0.55, 0.44], grain: 0.5, vignette: 0.38 },
  },
  {
    id: "dream",
    name: "몽환",
    smooth: 0.4,
    grade: { exposure: 0.12, contrast: -0.12, saturation: -0.12, warmth: -0.04, tint: 0.08, fade: 0.14, glow: 0.6, soft: 0.38, split: 0.4, highlight: [0.54, 0.5, 0.58] },
  },
  {
    id: "mono",
    name: "흑백",
    smooth: 0.2,
    grade: { gray: 1, contrast: 0.12, bright: 0.04 },
  },
  {
    id: "softMono",
    name: "뽀얀 흑백",
    smooth: 0.6,
    grade: { gray: 1, exposure: 0.2, bright: 0.16, contrast: -0.06, glow: 0.42, grayMix: [0.42, 0.48, 0.1] },
  },
  {
    id: "filmMono",
    name: "필름 흑백",
    smooth: 0.2,
    grade: { gray: 1, contrast: 0.3, fade: 0.08, grain: 0.55, vignette: 0.32, grayMix: [0.46, 0.44, 0.1] },
  },
];

export const lookOf = (id: TLookId) => LOOKS.find(look => look.id === id) ?? LOOKS[0]!;

/** 필터를 고른 상태. strength는 룩을 얼마나 세게 입힐지, smooth는 피부 보정의 세기다. 둘 다 0~1이다 */
export interface IFilterChoice {
  look: TLookId;
  strength: number;
  smooth: number;
}

export const DEFAULT_FILTER: IFilterChoice = { look: "plain", strength: 0.8, smooth: 0 };

/**
 * 셰이더에 넘길 값. 강도를 줄이면 원본 쪽으로 다가가지만, 흑백 룩은 흑백인 채로 나머지 보정만 약해진다.
 * forceGray는 신문이나 영수증처럼 사진을 흑백으로 넣는 프레임에서 켠다
 */
export const gradeOf = (choice: IFilterChoice, forceGray = false): IGrade => {
  const look = lookOf(choice.look);
  const full = { ...PLAIN_GRADE, ...look.grade };
  const k = Math.min(1, Math.max(0, choice.strength));
  const grade: IGrade = { ...PLAIN_GRADE, shadow: full.shadow, highlight: full.highlight, grayMix: full.grayMix, gray: full.gray, smooth: Math.min(1, Math.max(0, choice.smooth)) };
  for (const key of ["exposure", "bright", "contrast", "saturation", "warmth", "tint", "fade", "split", "glow", "soft", "vignette", "grain"] as const) grade[key] = full[key] * k;
  if (forceGray && grade.gray < 1) return { ...grade, gray: 1, grayMix: full.gray ? full.grayMix : LUMA };
  return grade;
};

const SCALARS = ["exposure", "bright", "contrast", "saturation", "warmth", "tint", "fade", "split", "gray", "glow", "soft", "vignette", "grain", "smooth"] as const;

/** 아무것도 바꾸지 않는 값이면 셰이더를 건너뛰고 원본을 그대로 쓴다. split과 gray가 0이면 색 값은 쓰이지 않는다 */
export const isPlainGrade = (grade: IGrade) => SCALARS.every(key => grade[key] === 0);

/** 같은 사진을 같은 값으로 다시 칠하지 않게 캐시 열쇠로 쓴다 */
export const gradeKeyOf = (grade: IGrade) => JSON.stringify(grade, (_, value: unknown) => (typeof value === "number" ? Math.round(value * 1000) / 1000 : value));

