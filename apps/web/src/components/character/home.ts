/** 다마고치 방 꾸미기. 벽지와 바닥, 커튼은 무료로 고르고 가구는 상점에서 산 것만 놓는다 */

export const WALLS = {
  cream: { label: "크림", color: "#fdf3e6" },
  pink: { label: "분홍", color: "#fde4ea" },
  mint: { label: "민트", color: "#e3f4ec" },
  sky: { label: "하늘", color: "#e4eefb" },
  lavender: { label: "라벤더", color: "#ece6f8" },
  butter: { label: "버터", color: "#fff4cc" },
} as const;

export const PATTERNS = { none: "없음", dots: "물방울", stripes: "줄무늬" } as const;

export const FLOORS = {
  wood: { label: "나무", color: "#ecd6bb", line: "#d9b893" },
  pink: { label: "분홍 타일", color: "#f3c9d3", line: "#e6a9b8" },
  mint: { label: "민트 장판", color: "#cfe8d8", line: "#a9d0b8" },
  gray: { label: "회색 카펫", color: "#dcdbe0", line: "#c3c1ca" },
} as const;

/** 가구. 키는 상점 옷 id의 파츠(home:plant)와 같다 */
export const FURNITURE_LABELS: Record<string, string> = {
  frame: "하트 액자",
  plant: "화분",
  rug: "동그란 러그",
  lamp: "스탠드",
  shelf: "책장",
};

export type TWall = keyof typeof WALLS;
export type TPattern = keyof typeof PATTERNS;
export type TFloor = keyof typeof FLOORS;

export interface IHome {
  wall: TWall;
  pattern: TPattern;
  floor: TFloor;
  curtain: string;
  furniture: string[];
}

export const DEFAULT_HOME: IHome = { wall: "cream", pattern: "none", floor: "wood", curtain: "#f7b2c4", furniture: [] };

const isKey = <T extends object>(table: T, v: unknown): v is keyof T => typeof v === "string" && Object.hasOwn(table, v);

/** 서버 값을 거른다. 배경 SVG에 색을 그대로 넣어서 표에 없는 값은 기본값으로 바꾼다 */
export const sanitizeHome = (raw: unknown): IHome => {
  if (typeof raw !== "object" || raw === null) return DEFAULT_HOME;
  const r = raw as Record<string, unknown>;
  return {
    wall: isKey(WALLS, r.wall) ? r.wall : DEFAULT_HOME.wall,
    pattern: isKey(PATTERNS, r.pattern) ? r.pattern : DEFAULT_HOME.pattern,
    floor: isKey(FLOORS, r.floor) ? r.floor : DEFAULT_HOME.floor,
    curtain: typeof r.curtain === "string" && /^#[0-9a-f]{6}$/i.test(r.curtain) ? r.curtain : DEFAULT_HOME.curtain,
    furniture: Array.isArray(r.furniture) ? [...new Set(r.furniture.filter(name => isKey(FURNITURE_LABELS, name)))] : [],
  };
};

export const withFurniture = (home: IHome, name: string): IHome =>
  home.furniture.includes(name) ? home : { ...home, furniture: [...home.furniture, name] };
