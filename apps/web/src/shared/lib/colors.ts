import type { IUser } from "@/shared/api/types";
import type { TDevKey } from "@/shared/api/client";

// index.css의 --color-paper, --color-thread, --color-line과 맞춘다(colors.test.ts가 견준다).
// 앱은 웹이 그려지기 전의 바탕, 탭바 배지, 화면 경계선을 직접 칠해서 이 색을 받아 둔다. paper는 브라우저 주소창 색으로도 쓴다.
export const SHELL_COLORS = {
  paper: { light: "#f7f7f5", dark: "#1b1a18" },
  thread: { light: "#c4463c", dark: "#e0675c" },
  line: { light: "#e8e6e1", dark: "#3a3834" },
};

/** 설정에서 고를 수 있는 내 색. 밝은 화면과 어두운 화면 모두에서 글자로 읽히는 채도로 골랐다 */
export const PALETTE = ["#5b7fa6", "#c4697c", "#6f9a74", "#c58b4b", "#8a6fb0", "#4f9c9c", "#d0735a", "#7d7a74"];

/** 깃발에만 쓰는 노랑. 밝은 화면에서 글자로 읽히지 않아서 내 색(PALETTE)에는 넣지 않는다 */
export const FLAG_YELLOW = "#e6b93e";

/** 깃발에서 고를 수 있는 색 */
export const FLAG_PALETTE = [...PALETTE, FLAG_YELLOW];

/** 화면 읽기 프로그램이 읽을 팔레트 색 이름 */
export const PALETTE_NAMES: Record<string, string> = {
  "#5b7fa6": "파랑",
  "#c4697c": "분홍",
  "#6f9a74": "초록",
  "#c58b4b": "주황",
  "#8a6fb0": "보라",
  "#4f9c9c": "청록",
  "#d0735a": "다홍",
  "#7d7a74": "회색",
  [FLAG_YELLOW]: "노랑",
};

// 사람 색은 글자로도 쓰여서 밝은 화면과 어두운 화면의 카드색 모두와 비교한다. index.css의 --color-card와 맞춘다.
const CARD_COLORS = ["#fdfdfc", "#252421"];

const luminance = (hex: string) => {
  const value = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [value >> 16, (value >> 8) & 255, value & 255].map(channel => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

const contrast = (a: string, b: string) => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
};

/** 직접 고른 색이 한쪽 화면에서 글자로 읽기 어려운지(WCAG 대비 2.5 미만). PALETTE에서 가장 낮은 값이 2.88이다 */
export const isHardToRead = (hex: string) => CARD_COLORS.some(card => contrast(hex, card) < 2.5);

/**
 * 사람 색을 글자색으로 쓸 때. 팔레트 색도 카드 위 대비가 3 안팎이라 글자색(ink)을 섞어 읽히게 한다.
 * ink는 화면 모드를 따라가서 밝은 화면에서는 진해지고 어두운 화면에서는 밝아진다
 */
export const inkOf = (color: string) => `color-mix(in srgb, ${color} 65%, var(--color-ink))`;

/** diary-page(index.css) 위의 사람 이름. 바탕에도 사람 색이 섞여 있어 inkOf로는 대비가 4.5를 넘지 못해서 글자색을 더 섞는다 */
export const pageInkOf = (color: string) => `color-mix(in srgb, ${color} 60%, var(--color-ink))`;

// index.css 라이트 모드의 --color-ink와 맞춘다.
const DARK_TEXT = "#2d2b28";
const LIGHT_TEXT = "#ffffff";

const isHex = (color: string) => /^#[0-9a-f]{6}$/i.test(color);

/** 사람 색을 배경으로 깐 말풍선과 배지의 글자색. 흰색과 진한 글자 중 대비가 큰 쪽을 고른다. hex가 아니면 흰색이다 */
export const onColorOf = (color: string) => {
  if (!isHex(color)) return LIGHT_TEXT;
  return contrast(color, LIGHT_TEXT) >= contrast(color, DARK_TEXT) ? LIGHT_TEXT : DARK_TEXT;
};

// WCAG가 본문 글자에 권하는 대비
const MIN_TEXT_CONTRAST = 4.5;
const FILL_STEP = 0.03;

const shift = (hex: string, target: number, ratio: number) => {
  const value = Number.parseInt(hex.slice(1), 16);
  const channels = [value >> 16, (value >> 8) & 255, value & 255];
  return `#${channels.map(channel => Math.round(channel + (target - channel) * ratio).toString(16).padStart(2, "0")).join("")}`;
};

const MALE = "#5b7fa6";
const FEMALE = "#c4697c";

/** 사람 색을 깔고 글자를 얹을 때의 배경과 글자색. 팔레트 색 그대로는 대비가 4 안팎인 것이 많아서, 읽힐 때까지 배경만 조금 어둡게 하거나 밝게 한다 */
export const fillOf = (color: string) => {
  // 기본 분홍은 진한 글자를 얹거나 배경을 더 어둡게 하면 칙칙해 보여서, 대비가 4.5에 조금 못 미쳐도 그대로 두고 흰 글자를 쓴다.
  if (color.toLowerCase() === FEMALE) return { background: color, color: LIGHT_TEXT };
  const text = onColorOf(color);
  let background = color;
  if (isHex(color)) {
    for (let ratio = FILL_STEP; contrast(background, text) < MIN_TEXT_CONTRAST; ratio += FILL_STEP) background = shift(color, text === LIGHT_TEXT ? 0 : 255, ratio);
  }
  return { background, color: text };
};

/** 카드 배경에 사람 색을 살짝 섞는다. 투명도 대신 카드색에 섞어서 페이지 배경과 카드의 구분을 지킨다 */
export const tintOf = (color: string) => `color-mix(in srgb, ${color} 3%, var(--color-card))`;

/** 사람 색 테두리. 진한 색 그대로 두르면 카드가 무거워 보여서 카드색에 섞어 연하게 한다 */
export const strokeOf = (color: string) => `color-mix(in srgb, ${color} 60%, var(--color-card))`;

/** 사람 색 테두리 두께. 1px은 3% 배경과 함께 두면 색이 잘 구분되지 않는다 */
export const ANSWERED_BORDER_WIDTH = 2.5;

/**
 * 고른 색이 있으면 그 색을 쓴다. 없으면 테스트 모드는 성별 색을, 아니면 id 순서로 두 기본 색을 나눠서
 * 모드를 바꿔도 사람마다 색이 같게 한다
 */
export const colorsOf = (user: IUser, partner: IUser | null, devKey?: TDevKey) => {
  const [mineDefault, partnerDefault] =
    devKey === "male"
      ? [MALE, FEMALE]
      : devKey === "female"
        ? [FEMALE, MALE]
        : !partner || user.id < partner.id
      ? [MALE, FEMALE]
      : [FEMALE, MALE];
  return { mine: user.color ?? mineDefault, partner: partner?.color ?? partnerDefault };
};

// 직접 고르기 동그라미. 아직 고르지 않았을 때 무지개로 "아무 색이나"를 보여 준다.
export const RAINBOW = "conic-gradient(#e05a5a, #e0c05a, #6fbf6f, #5aa8e0, #8a6fe0, #e05aa8, #e05a5a)";
