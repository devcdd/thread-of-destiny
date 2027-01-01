import { DUET_VARIANTS, FIVE_AT, HUG_AT, HUG_END, KISS_AT, type TAct } from "./actor";
import type { TFace } from "./expression";

/** 안무가 없는 동작이 때마다 짓는 얼굴. 웃음은 살짝(smile)에서 활짝(happy)으로 커졌다가 여운(tender, shy)으로 가라앉는다 */

interface IActing {
  name: TAct;
  t: number;
  seconds: number;
  duet?: { isLead: boolean; variant: number };
}

const embraceFace = ({ t, duet }: IActing): TFace => {
  // 달려와 안기는 안아주기는 받는 쪽이 놀란다.
  if (duet?.variant === 2 && !duet.isLead && t > HUG_AT - 0.1 && t < HUG_AT + 0.4) return "surprised";
  if (t < HUG_AT + 0.25) return t < 0.2 ? "smile" : "happy";
  if (t < HUG_END) return "tender";
  return duet?.isLead ? "smile" : "shy";
};

/** 뽀뽀한 쪽은 활짝 웃고, 받은 쪽은 놀라거나 웃었다가 수줍어한다 */
const kissFace = ({ name, t, duet }: IActing): TFace | undefined => {
  const isGiver = name === "kiss";
  const isCheek = !!duet && duet.variant % DUET_VARIANTS.kiss === 0;
  if (isGiver) return t < KISS_AT - 0.25 ? "smile" : t < (isCheek ? 1.25 : 1.1) ? "kiss" : t < 2 ? "happy" : "tender";
  if (isCheek && t > KISS_AT && t < KISS_AT + 0.9) return "surprised";
  if (t < KISS_AT) return isCheek ? undefined : "smile";
  if (t <= 1.25 && !isCheek) return "tender";
  return t < 2 ? "happy" : "shy";
};

export const faceOfAct = (act: IActing): TFace | undefined => {
  const { name, t, seconds, duet } = act;
  const left = seconds - t;
  switch (name) {
    case "hop":
    case "land":
      return left < 0.2 ? "smile" : "happy";
    case "wave":
      return t < 0.25 ? undefined : left < 0.4 ? "smile" : "happy";
    case "cheer":
      return left < 0.4 ? "proud" : "happy";
    // 춤추는 내내 눈을 감고 있지 않고 가끔 눈을 떠 이쪽을 본다.
    case "dance":
      return t % 3.2 > 2.1 && left > 0.4 ? "eager" : "happy";
    case "show":
      return t < 0.9 ? "eager" : "proud";
    case "embrace":
      return embraceFace(act);
    case "kiss":
    case "blush":
      return kissFace(act);
    case "five":
      return t < FIVE_AT - 0.1 ? "eager" : left < 0.3 ? "smile" : "happy";
    case "caress":
      return left < 0.3 ? "smile" : "tender";
    case "petted":
      if (duet?.variant === 2 && t > 0.5 && t < 2.12) return "pinched";
      return left < 0.5 ? "shy" : t < 0.5 ? "smile" : "tender";
    case "admire":
    case "stroke":
    case "stroll":
      return "smile";
    case "love":
      return t < 0.3 ? "smile" : left < 0.5 ? "shy" : "happy";
    case "yawn":
      return "sleepy";
    case "sulk":
      return "sulky";
    default:
      return undefined;
  }
};
