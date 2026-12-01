import type { IUser } from "./api";
import type { TDevKey } from "./api";

/** 설정에서 고를 수 있는 내 색. 밝은 화면과 어두운 화면 모두에서 글자로 읽히는 채도로 골랐다 */
export const PALETTE = ["#5b7fa6", "#c4697c", "#6f9a74", "#c58b4b", "#8a6fb0", "#4f9c9c", "#d0735a", "#7d7a74"];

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

/** 카드 배경에 사람 색을 살짝 섞는다. 투명도 대신 카드색에 섞어서 페이지 배경과 카드의 구분을 지킨다 */
export const tintOf = (color: string) => `color-mix(in srgb, ${color} 3%, var(--color-card))`;

/** 사람 색 테두리. 진한 색 그대로 두르면 카드가 무거워 보여서 카드색에 섞어 연하게 한다 */
export const strokeOf = (color: string) => `color-mix(in srgb, ${color} 60%, var(--color-card))`;

/** 사람 색 테두리 두께. 1px은 3% 배경과 함께 두면 색이 잘 구분되지 않는다 */
export const ANSWERED_BORDER_WIDTH = 2.5;

const MALE = "#5b7fa6";
const FEMALE = "#c4697c";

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
