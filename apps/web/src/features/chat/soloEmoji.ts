// ©, ®, ™처럼 글자로도 쓰는 것은 그림으로 바꾸는 표시(FE0F)가 붙었을 때만 이모지로 본다.
const PICTURE = String.raw`(?:(?!\p{Regional_Indicator})\p{Emoji_Presentation}|(?![©®™])\p{Extended_Pictographic}|\p{Emoji}(?=\u{FE0F}))\u{FE0F}?\p{Emoji_Modifier}?[\u{E0020}-\u{E007F}]*`;
/** 이모지 하나에 맞는 정규식 조각. u 플래그와 함께 쓴다 */
export const EMOJI_PATTERN = String.raw`(?:\p{Regional_Indicator}{2}|[0-9#*]\u{FE0F}?\u{20E3}|${PICTURE}(?:\u{200D}${PICTURE})*)`;
const SOLO_EMOJI = new RegExp(`^${EMOJI_PATTERN}$`, "u");

/** 이모지 하나만 보낸 메시지인지. 가족이나 국기처럼 여러 글자로 된 이모지도 하나로 센다 */
export const isSoloEmoji = (body: string) => SOLO_EMOJI.test(body.trim());
