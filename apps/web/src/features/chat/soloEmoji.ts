import { EMOJI_PATTERN } from "@/shared/lib/emoji";

const SOLO_EMOJI = new RegExp(`^${EMOJI_PATTERN}$`, "u");

/** 이모지 하나만 보낸 메시지인지. 가족이나 국기처럼 여러 글자로 된 이모지도 하나로 센다 */
export const isSoloEmoji = (body: string) => SOLO_EMOJI.test(body.trim());
