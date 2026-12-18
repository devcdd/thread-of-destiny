// 설정에서 고르는 손글씨 글꼴. 눈누 CDN은 한글 전체가 든 파일이라 커서 고른 글꼴만 그때 내려받는다.

export interface IHandFont {
  id: string;
  label: string;
  family: string;
  href: string;
  /** 같은 px에서도 글꼴마다 글자가 커 보이는 정도가 달라서 기준 크기를 따로 둔다 */
  size: number;
}

const noonnu = (pkg: string) => `https://cdn.jsdelivr.net/npm/@noonnu/${pkg}@0.1.0/index.css`;

export const HAND_FONTS: IHandFont[] = [
  { id: "kyobo-2019", label: "교보손글씨 2019", family: "KyoboHand", href: noonnu("kyobo-hand"), size: 17 },
  { id: "kyobo-2020", label: "교보손글씨 2020 박도연", family: "KyoboHandwriting2020A", href: noonnu("kyobo-handwriting2020-a"), size: 17 },
  { id: "bareun-hipi", label: "나눔손글씨 바른히피", family: "Bareun_hipi", href: noonnu("bareun-hipi"), size: 18 },
  { id: "fairytale", label: "나눔손글씨 동화또박", family: "Fairytale_ddobak", href: noonnu("fairytale-ddobak"), size: 18 },
  { id: "dovemayo", label: "둘기마요", family: "Dovemayo-Medium", href: noonnu("dovemayo-medium"), size: 16 },
  { id: "gowun-dodum", label: "고운돋움", family: "GowunDodum-Regular", href: noonnu("gowun-dodum-regular"), size: 16 },
  { id: "nanum-barunpen", label: "나눔바른펜", family: "NanumBarunpen", href: noonnu("nanum-barunpen"), size: 16 },
];

export const DEFAULT_HAND_FONT = HAND_FONTS[0]!;

export const findHandFont = (id: string | null | undefined) =>
  HAND_FONTS.find(font => font.id === id) ?? DEFAULT_HAND_FONT;

const loaded = new Set<string>();

/** 글꼴 CSS를 한 번만 붙이고, 화면 전체의 손글씨 글꼴과 기준 크기를 바꾼다 */
export const applyHandFont = (font: IHandFont) => {
  if (!loaded.has(font.id)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = font.href;
    document.head.append(link);
    loaded.add(font.id);
  }
  const root = document.documentElement.style;
  root.setProperty("--hand-family", `"${font.family}"`);
  root.setProperty("--hand-size", `${font.size}px`);
};

export type TTextSize = "small" | "normal" | "large" | "xlarge";

/** 설정에서 고르는 글자 크기. scale을 글꼴마다 정한 기준 크기에 곱한다. 앱은 확대를 막아 두고 iOS 글자 크기 설정도 웹에 닿지 않아서 여기서 고른다 */
export const TEXT_SIZES: { id: TTextSize; label: string; scale: number }[] = [
  { id: "small", label: "작게", scale: 0.92 },
  { id: "normal", label: "보통", scale: 1 },
  { id: "large", label: "크게", scale: 1.1 },
  { id: "xlarge", label: "아주 크게", scale: 1.2 },
];

export const findTextSize = (id: string | null | undefined) => TEXT_SIZES.find(size => size.id === id) ?? TEXT_SIZES[1]!;

/** 화면 전체의 글자 크기를 바꾼다. index.css가 html의 font-size에 --text-scale을 곱해서 rem으로 잡은 크기가 모두 같이 커진다 */
export const applyTextSize = (id: TTextSize) => {
  document.documentElement.style.setProperty("--text-scale", String(findTextSize(id).scale));
};
