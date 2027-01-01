import { BLUSH, HalfEye, OpenEye, ShutEye } from "./bits";
import { lineOf, partsOf, type IJoint } from "./puppet";
import type { IMood } from "./mind";
import type { ICritter } from "./types";

/** 탕에 몸을 담근 카피바라. 물 위로 등과 머리만 나와 있고 머리에 유자를 얹었다. y = 0이 물의 겉이고 오른쪽을 본다 */
const K = 0.54;
const LINE = lineOf(K);
const FUR = "#c19a76";
const FUR_DARK = "#a57e5e";
const HAIR = "#8d6a50";

const NAPE = [14, -18] as const;
const EYE = { x: 36, y: -36.4, w: 2.9, h: 2.7, iris: "#6d4a3a", pupil: [0.7, 0.74], lash: 1.15 } as const;

const parts = partsOf(K, () => ({
  back: [
    <g key="back">
      <path d="M-58 2 C-61 -9 -55 -22 -41 -28 C-24 -34.6 0 -35 15 -37 C26 -34 30 -12 30 0 C6 6 -36 6 -58 0 Z" fill={FUR} stroke="none" />
      <path d="M-58 -1 C-60.4 -11 -55 -22 -41 -28 C-24 -34.6 0 -35 15 -37" fill="none" strokeWidth={LINE} />
      <path d="M-47 -17 l4.4 1.4 M-37 -21 l4.6 1.2 M-25 -23.6 l4.6 1 M-41 -9.6 l4.4 1.2 M-29 -13.6 l4.6 1 M-16 -16.4 l4.6 0.8 M-12 -24.8 l4.6 0.8 M-20 -7.4 l4.4 0.8 M-4 -11 l4.4 0.6 M-53 -8 l3.6 1.2" fill="none" stroke={HAIR} strokeWidth={LINE * 1.3} />
    </g>,
    -14,
    2,
  ],
  earFar: [<path key="far" d="M20 -44 C18.4 -49 20.4 -52.6 24 -52.6 C27 -52 28 -48.4 26.6 -44 Z" fill={FUR_DARK} />, 23, -44],
  head: [
    <g key="head">
      <path d="M4 -2 C2 -18 6 -34 16 -41 C24 -45.6 34 -45 43 -43.4 C52 -42 60 -41 63.4 -36 C66 -31 65.6 -19 62.6 -13 C60 -7.4 53 -5.6 46 -4 C36 -1.6 30 2 20 3 C12 3.4 6 2 4 -2 Z" fill={FUR} stroke="none" />
      <path d="M53 -42 C59 -41 62 -39 63.4 -36 C66 -31 65.6 -19 62.6 -13 C61 -9.6 58 -7.6 54 -6.2 C57 -12 57.4 -17 55.6 -22 C53 -28 51.6 -36 53 -42 Z" fill={FUR_DARK} stroke="none" />
      <path d="M9 -33 C11 -37 13 -39.4 16 -41 C24 -45.6 34 -45 43 -43.4 C52 -42 60 -41 63.4 -36 C66 -31 65.6 -19 62.6 -13 C60 -7.4 53 -5.6 46 -4 C40 -2.6 35 -0.6 30 1" fill="none" strokeWidth={LINE} />
      <path d="M58.4 -36 C60 -37.4 62 -36.4 62.2 -34.4" fill="none" stroke="#6b4c3c" strokeWidth={2.3} />
      <path d="M63.4 -22 C61.6 -18.6 57 -16.4 52 -15.6 C49.6 -15.2 48 -15.8 47.2 -17.2" fill="none" strokeWidth={LINE * 1.1} />
      <path d="M50 -25 h0.01 M52.6 -22.4 h0.01 M49 -21 h0.01" fill="none" stroke={HAIR} strokeWidth={1.1} />
      <path d="M15 -22 l4 1.2 M12 -14 l4 1 M22 -15 l4 1 M19 -30 l4 1.4 M26 -25 l4 1 M30 -12 l4 0.8 M12.6 -33 l3.4 1.6" fill="none" stroke={HAIR} strokeWidth={LINE * 1.3} />
      <ellipse cx="38.6" cy="-27" rx="3.9" ry="2.3" fill={BLUSH} fillOpacity={0.6} stroke="none" />
    </g>,
    ...NAPE,
  ],
  chin: [<path key="chin" d="M48 -15 C52 -14.6 58 -16 62 -19 C61.6 -12 55 -10 49.6 -11.4 Z" fill="#7d5b4a" strokeWidth={LINE * 1.6} />, 48, -15],
  ear: [
    <g key="ear">
      <path d="M10 -40 C6.4 -46 8.6 -52 13.4 -52.6 C18.6 -52.6 20.4 -46.6 18 -40.6 Z" fill={FUR_DARK} />
      <path d="M12 -42 C10.4 -46 11.6 -49.4 13.8 -49.6 C16 -49.4 16.8 -45.6 15.6 -42 Z" fill="#8a6650" stroke="none" />
    </g>,
    14,
    -41,
  ],
  yuzu: [
    <g key="yuzu">
      <circle cx="31" cy="-52.6" r="8.8" fill="#f4cb5f" />
      <path d="M27 -49.4 h0.01 M33.6 -47.4 h0.01 M36 -52 h0.01 M29 -55 h0.01" fill="none" stroke="#dca945" strokeWidth={1.2} />
      <path d="M31 -61 C32.4 -66 38 -67.4 41.4 -65 C39.6 -60.6 35 -59.4 31 -61 Z" fill="#86b27a" />
      <path d="M31 -60.6 v-2" fill="none" strokeWidth={LINE * 1.6} />
    </g>,
    31,
    -44,
  ],
  open: [<OpenEye key="open" {...EYE} />, EYE.x, EYE.y],
  half: [<HalfEye key="half" {...EYE} lid={FUR} />, EYE.x, EYE.y],
  shut: [<ShutEye key="shut" {...EYE} w={3.2} bulge={0.8} />, EYE.x, EYE.y],
}), ["back", "earFar", "head", "ear", "half", "yuzu"]);

const easeOf = (m: IMood) => Math.max(m.pet, m.doing("doze") * 0.8, m.glad * 0.5);
/** 서두르지 않는다. 쳐다볼 때도 고개만 천천히 든다 */
const headOf = (m: IMood): IJoint => {
  const ease = easeOf(m);
  return { y: -m.breath * 0.72 + 2.4 * ease, turn: 0.07 * ease - 0.06 * m.near * (1 - ease) - 0.07 * m.doing("sigh") + 0.02 * m.rub, x: 0.8 * m.look };
};

export const CAPYBARA: ICritter = {
  k: K,
  still: parts.still,
  node: parts.node,
  tall: 66,
  ripple: [-2, 62],
  span: [-61, 67],
  touch: { head: [14, -46], back: [-20, -27] },
  mind: {
    idles: [
      { name: "flick", seconds: 0.8 },
      { name: "chew", seconds: 3.2 },
      { name: "doze", seconds: 5 },
      { name: "sigh", seconds: 2.6 },
    ],
    breath: 4.2,
    rest: [3, 8],
  },
  limbs: m => ({ head: [[NAPE, headOf(m)]], back: [[[0, 0], { y: -m.breath * 0.9 }]] }),
  draw(pen, m) {
    const p = parts();
    const ease = easeOf(m);
    const bob = m.breath * 0.9;
    const chew = m.doing("chew") * Math.sin(m.since("chew") * 9);
    const sigh = m.doing("sigh");
    pen.put(p.back, { y: -bob, sy: 1 + m.breath * 0.012 });
    pen.join(NAPE, headOf(m), () => {
      const flick = m.doing("flick") * Math.sin(m.since("flick") * 30);
      const fold = -0.5 * ease;
      pen.put(p.earFar, { turn: fold + flick * 0.3 });
      pen.put(p.head);
      if (sigh > 0.2 || Math.abs(chew) > 0.1) pen.put(p.chin, { y: Math.max(sigh * 1.2, chew * 0.7), sy: 0.5 + sigh * 0.5 });
      pen.put(p.ear, { turn: fold + flick * 0.5 });
      const lid = Math.max(m.lid, ease * 1.3, sigh);
      pen.put(lid > 0.66 ? p.shut : lid > 0.26 || m.near < 0.4 ? p.half : p.open);
      pen.put(p.yuzu, { turn: Math.sin(m.time * 1.5) * 0.03 + m.rub * 0.07 - 0.05 * sigh, y: Math.abs(chew) * -0.3 });
    });
  },
};
