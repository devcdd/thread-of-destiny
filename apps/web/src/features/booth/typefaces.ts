import type { IFrameFont } from "@/features/booth/frames";

/** 이름과 멘트, 날짜 줄에 고를 수 있는 글꼴. weights는 받아 쓰는 굵기라서 프레임이 부른 굵기와 가장 맞는 것으로 그린다 */
export interface ITypeface {
  id: string;
  name: string;
  family: string;
  weights: number[];
  /** 고르는 줄에서 이름 대신 느낌으로 알아보게 붙이는 말 */
  mood: string;
}

/**
 * 한글 글꼴. 프레임 기본 글꼴이 둥근 손글씨와 두꺼운 제목체에 몰려 있어서, 포토부스와 청첩장에서 많이 쓰는 고딕과 명조, 가는 장식체를 먼저 둔다.
 * Google Fonts처럼 글자 묶음으로 나눠 받는 글꼴만 넣는다. 통째로 받는 한글 글꼴은 몇 MB라서 견본을 그리는 것만으로 무겁다
 */
export const KO_TYPEFACES: ITypeface[] = [
  { id: "pretendard", name: "프리텐다드", family: "Pretendard Variable", weights: [400, 500, 600, 700, 800], mood: "깔끔한 고딕" },
  { id: "gowun-dodum", name: "고운돋움", family: "Gowun Dodum", weights: [400], mood: "부드러운 고딕" },
  { id: "hahmlet", name: "함렛", family: "Hahmlet", weights: [400, 700], mood: "단정한 명조" },
  { id: "nanum-myeongjo", name: "나눔명조", family: "Nanum Myeongjo", weights: [400, 700, 800], mood: "책 같은 명조" },
  { id: "gowun-batang", name: "고운바탕", family: "Gowun Batang", weights: [400, 700], mood: "포근한 바탕" },
  { id: "grandiflora", name: "그랜디플로라", family: "Grandiflora One", weights: [400], mood: "우아한 장식체" },
  { id: "diphylleia", name: "디필레이아", family: "Diphylleia", weights: [400], mood: "가녀린 장식체" },
  { id: "gasoek", name: "가석", family: "Gasoek One", weights: [400], mood: "굵은 제목체" },
  { id: "hi-melody", name: "하이멜로디", family: "Hi Melody", weights: [400], mood: "또박또박 손글씨" },
  { id: "nanum-pen", name: "나눔펜", family: "Nanum Pen Script", weights: [400], mood: "펜 손글씨" },
  { id: "orbit", name: "오르빗", family: "Orbit", weights: [400], mood: "레트로" },
  { id: "galmuri", name: "갈무리", family: "Galmuri11", weights: [400, 700], mood: "픽셀" },
];

/** 영문과 숫자 글꼴. 인스타 스토리의 클래식, 모던, 타자기, 굵은 글씨와 요즘 많이 쓰는 세리프와 필기체 조합에서 골랐다 */
export const EN_TYPEFACES: ITypeface[] = [
  { id: "playfair", name: "Playfair", family: "Playfair Display", weights: [400, 700], mood: "클래식 세리프" },
  { id: "cormorant", name: "Cormorant", family: "Cormorant Garamond", weights: [500, 700], mood: "가는 세리프" },
  { id: "instrument", name: "Instrument", family: "Instrument Serif", weights: [400], mood: "에디토리얼" },
  { id: "bodoni", name: "Bodoni", family: "Bodoni Moda", weights: [400, 500, 700, 900], mood: "패션 잡지" },
  { id: "dm-serif", name: "DM Serif", family: "DM Serif Display", weights: [400], mood: "굵은 세리프" },
  { id: "italiana", name: "Italiana", family: "Italiana", weights: [400], mood: "가는 장식체" },
  { id: "great-vibes", name: "Great Vibes", family: "Great Vibes", weights: [400], mood: "필기체" },
  { id: "pinyon", name: "Pinyon", family: "Pinyon Script", weights: [400], mood: "펜 필기체" },
  { id: "caveat", name: "Caveat", family: "Caveat", weights: [500, 700], mood: "손글씨" },
  { id: "courier", name: "Courier", family: "Courier Prime", weights: [400, 700], mood: "타자기" },
  { id: "gabarito", name: "Gabarito", family: "Gabarito", weights: [500, 700], mood: "모던" },
  { id: "shrikhand", name: "Shrikhand", family: "Shrikhand", weights: [400], mood: "레트로" },
];

/** 고른 글꼴의 id. null이면 한글은 프레임 기본 글꼴, 영문은 한글 글꼴에 든 영문을 쓴다 */
export interface IFontChoice {
  ko: string | null;
  en: string | null;
}

export const DEFAULT_FONT_CHOICE: IFontChoice = { ko: null, en: null };

const koOf = (id: string | null | undefined) => KO_TYPEFACES.find(face => face.id === id);
const enOf = (id: string | null | undefined) => EN_TYPEFACES.find(face => face.id === id);

/** 저장한 뒤 앱에서 빠진 글꼴은 고르지 않은 것으로 돌린다 */
export const fontChoiceOf = (raw: Partial<IFontChoice> | undefined): IFontChoice => ({ ko: koOf(raw?.ko)?.id ?? null, en: enOf(raw?.en)?.id ?? null });

/** 프레임 키트에 넘기는 글꼴. 아무것도 고르지 않았으면 undefined라서 프레임이 정한 글꼴로 그린다 */
export const frameFontOf = (choice: IFontChoice | undefined): IFrameFont | undefined => {
  const ko = koOf(choice?.ko);
  const en = enOf(choice?.en);
  if (!ko && !en) return undefined;
  return { ...(ko ? { ko: { family: ko.family, weights: ko.weights } } : {}), ...(en ? { en: { family: en.family, weights: en.weights } } : {}) };
};

export const TYPEFACES = [...KO_TYPEFACES, ...EN_TYPEFACES];
