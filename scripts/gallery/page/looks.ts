import type { ICharacterSpec } from "@/features/pet/parts.js";
import { DEFAULT_HEIGHTS } from "@/features/pet/stature";

/** 갤러리에 세우는 두 캐릭터의 차림 */

export type TWho = "male" | "female";

export const WHO_LABELS: Record<TWho, string> = { male: "남자", female: "여자" };

/** 성별을 고르면 처음 입는 모습. GenderSetup의 GENDER_CHOICES, 서버의 petGenderDefaults와 같다 */
export const FIRST: Record<TWho, ICharacterSpec> = {
  male: { height: DEFAULT_HEIGHTS.male, hair: ["spiky", "#3a312b"], top: ["tee", "#ffffff"], bottom: ["shorts", "#7f9ccb"] },
  female: { height: DEFAULT_HEIGHTS.female, hair: ["fringe", "#3a312b"], back: ["bob"], top: ["tee", "#ffffff"], bottom: ["skirt", "#7f9ccb"], lashes: true },
};

/** 개발 서버의 시드(server/internal/seed)가 입히는 모습. 앱 화면을 찍은 그림과 견줄 때 본다 */
export const DRESSED: Record<TWho, ICharacterSpec> = {
  male: { height: DEFAULT_HEIGHTS.male, hair: ["spiky", "#3a312b"], hat: ["cap", "#8fb4e3"], top: ["hoodie", "#f5a55a"], bottom: ["shorts", "#7f9ccb"], shoes: "#e8695a", eyes: "smile" },
  female: { height: DEFAULT_HEIGHTS.female, hair: ["fringe", "#7a5238"], back: ["twintail", "#e8695a"], top: ["sweater", "#f7b2c4", "#e8695a"], bottom: ["skirt", "#7f9ccb"], lashes: true, right: ["icecream"], mouth: "open" },
};

/** 하나씩 입혀 볼 때의 바탕. 흰 옷은 주름과 단추가 잘 안 보여서 색을 넣는다 */
export const PLAIN: Record<TWho, ICharacterSpec> = {
  male: { ...FIRST.male, top: ["tee", "#8fb4e3", "#e8695a"], shoes: "#e8695a" },
  female: { ...FIRST.female, hair: ["fringe", "#7a5238"], top: ["tee", "#f7b2c4", "#e8695a"] },
};

/** 동작을 볼 때의 차림. 머리와 치마가 흔들리는 것까지 보이고, 물건을 들면 팔을 덜 움직여서 빈손이다. 웃는 눈은 깜빡이지 않아서 뺀다 */
export const MOVING: Record<TWho, ICharacterSpec> = {
  male: { ...DRESSED.male, hat: undefined, eyes: undefined, top: ["stripe", "#8fb4e3", "#ffffff"] },
  female: { ...DRESSED.female, right: undefined, mouth: "smile" },
};

/** 동작 판에 세울 차림. 둘이 하는 동작은 who가 청하고 mate가 받는다 */
export type TLooks = Record<TWho, ICharacterSpec> & { mate: ICharacterSpec };

/** 동작 판에 세운 캐릭터(who)와 상대(mate)에게 wear와 mateWear를 덧입힌 차림. 머리나 모자, 키가 다를 때 동작이 어떻게 보이는지 볼 때 쓴다 */
export const wornLooks = (
  who: TWho,
  { mate = who === "male" ? "female" : "male", wear, mateWear }: { mate?: TWho; wear?: Partial<ICharacterSpec>; mateWear?: Partial<ICharacterSpec> } = {},
): TLooks => ({ ...MOVING, [who]: { ...MOVING[who], ...wear }, mate: { ...MOVING[mate], ...mateWear } });
