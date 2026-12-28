import type { IFrameText } from "@/features/booth/frames";
import { DEFAULT_FONT_CHOICE, frameFontOf, type IFontChoice } from "@/features/booth/typefaces";
import { daysTogether } from "@/shared/lib/dates";

export type TCaptionKind = "frame" | "days" | "phrase" | "custom" | "none";

/** 하단 멘트. frame은 프레임마다 정한 글(대개 두 사람 이름)이고 none은 멘트 줄을 뺀다. date를 끄면 날짜 줄도 뺀다. font는 이름과 멘트, 날짜 줄에 쓸 글꼴이다 */
export interface ICaption {
  kind: TCaptionKind;
  phrase: string;
  custom: string;
  date: boolean;
  font: IFontChoice;
}

/** 따로 고르지 않았을 때의 멘트 */
export const DEFAULT_PHRASE = "Thread Of Destiny";

export const CAPTION_PHRASES = [DEFAULT_PHRASE, "오늘도 사랑해", "우리의 하루", "보고 싶었어", "또 만나자", "언제나 네 편", "오늘을 기억해"];

/** 직접 쓰는 멘트의 길이. 더 길면 프레임이 글자를 너무 줄여서 읽기 어렵다 */
export const CUSTOM_CAPTION_MAX = 20;

export const DEFAULT_CAPTION: ICaption = { kind: "phrase", phrase: DEFAULT_PHRASE, custom: "", date: true, font: DEFAULT_FONT_CHOICE };

export const sheetDateOf = (day: string) => day.replaceAll("-", ".");

export const daysCaptionOf = (startedOn: string | undefined, today: string) => (startedOn ? `함께한 지 ${daysTogether(startedOn, today).toLocaleString("ko-KR")}일` : undefined);

/** 프레임 키트에 넘기는 멘트 줄. null이면 프레임 기본 글, 빈 문자열이면 줄을 뺀다. 직접 쓰기를 골라 놓고 비워 두면 기본 멘트로 둔다 */
export const captionLineOf = (caption: ICaption, daysText: string | undefined): string | null => {
  switch (caption.kind) {
    case "frame":
      return null;
    case "days":
      return daysText ?? null;
    case "phrase":
      return caption.phrase;
    case "custom":
      return caption.custom.trim() || DEFAULT_PHRASE;
    case "none":
      return "";
  }
};

export const frameTextOf = (
  names: { mine: string; partner: string },
  today: string,
  caption: ICaption,
  daysText: string | undefined,
): IFrameText => {
  const date = sheetDateOf(today);
  const font = frameFontOf(caption.font);
  return { a: names.mine, b: names.partner, date, line: captionLineOf(caption, daysText), sub: caption.date ? date : "", ...(font ? { font } : {}) };
};
