// ©, ®, ™처럼 글자로도 쓰는 것은 그림으로 바꾸는 표시(FE0F)가 붙었을 때만 이모지로 본다.
const PICTURE = String.raw`(?:(?!\p{Regional_Indicator})\p{Emoji_Presentation}|(?![©®™])\p{Extended_Pictographic}|\p{Emoji}(?=\u{FE0F}))\u{FE0F}?\p{Emoji_Modifier}?[\u{E0020}-\u{E007F}]*`;
/** 이모지 하나에 맞는 정규식 조각. u 플래그와 함께 쓴다 */
export const EMOJI_PATTERN = String.raw`(?:\p{Regional_Indicator}{2}|[0-9#*]\u{FE0F}?\u{20E3}|${PICTURE}(?:\u{200D}${PICTURE})*)`;

const EMOJI = new RegExp(EMOJI_PATTERN, "gu");

/** 글을 이모지와 나머지로 나눈다. 이어 붙이면 원래 글이다 */
export const splitEmoji = (text: string) => {
  const parts: { text: string; isEmoji: boolean }[] = [];
  let end = 0;
  for (const { 0: emoji, index } of text.matchAll(EMOJI)) {
    if (index > end) parts.push({ text: text.slice(end, index), isEmoji: false });
    parts.push({ text: emoji, isEmoji: true });
    end = index + emoji.length;
  }
  if (end < text.length) parts.push({ text: text.slice(end), isEmoji: false });
  return parts;
};
