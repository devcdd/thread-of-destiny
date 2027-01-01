import { heldArt } from "@/features/pet/heldProp";

/** 먹는 안무에서 손에 쥐는 음식. 쥐는 자리가 (0, 0)이고, 먹을수록 줄어드는 모습을 차례로 그려 둔다 */

const fill = (d: string, color: string, more = "") => `<path d="${d}" fill="${color}" ${more}/>`;
const flat = (d: string, color: string, more = "") => fill(d, color, `stroke="none" ${more}`);
const line = (d: string, color?: string, width = 0.9) => `<path d="${d}" fill="none" stroke-width="${width}"${color ? ` stroke="${color}"` : ""}/>`;

const BUN = "#e9a95c";
const BUN_DARK = "#c98544";
const BEAN = "#6d3a3c";
const TAIL = "C6.4 3.4 9 8 8 11 C4.6 10 2 9 0 7.6 C-2 9 -4.6 10 -8 11 C-9 8 -6.4 3.4 -3.4 0.6";
const FINS = line("M-2.6 4 L-4.6 8 M2.6 4 L4.6 8", BUN_DARK) + line("M-7.4 -7 C-3 -4.6 3 -4.6 7.4 -7", BUN_DARK);
/** 꼬리를 쥐고 머리를 위로 든 붕어빵. 머리부터 먹는다 */
export const BUNS = [
  heldArt(
    "bun",
    fill(`M0 -33 C7.6 -31 12 -21 10.4 -11.6 C9.4 -5.4 6 -1.6 3.4 0.6 ${TAIL} C-6 -1.6 -9.4 -5.4 -10.4 -11.6 C-12 -21 -7.6 -31 0 -33 Z`, BUN) +
      flat("M4.6 -30.4 C9 -26 11.4 -18 10.2 -11.6 C9.2 -5.4 6 -1.6 3.4 0.6 C5 -7 6.6 -19 4.6 -30.4 Z", BUN_DARK, 'opacity="0.55"') +
      line("M-8.4 -19.6 C-4 -16.4 4 -16.4 8.4 -19.6 M-9 -13.4 C-4 -10.6 4 -10.6 9 -13.4", BUN_DARK) +
      FINS +
      `<circle cx="-3.6" cy="-25" r="1.5" fill="#4a3436" stroke="none"/><circle cx="3.6" cy="-25" r="1.5" fill="#4a3436" stroke="none"/>`,
  ),
  heldArt(
    "bun-headless",
    fill(`M-10.6 -16 C-9.4 -20.4 -6.4 -20.6 -4.8 -17.2 C-3.4 -21.6 1.6 -21.8 2.8 -17.6 C4.6 -20.8 9 -20.2 10.6 -15.6 C10.8 -6.4 6 -1.6 3.4 0.6 ${TAIL} C-6 -1.6 -11 -6.4 -10.6 -16 Z`, BUN) +
      fill("M-8 -15.6 C-5 -19 5.4 -19 8.2 -15.2 C6.6 -11.6 -6 -11.4 -8 -15.6 Z", BEAN, 'stroke-width="0.7"') +
      flat("M-4.6 -15.8 h.01 M1 -14.6 h.01", BEAN) +
      FINS,
  ),
  heldArt("bun-tail", fill(`M-7.8 -4.8 C-6 -8 -3.8 -8 -2.6 -5.4 C-1.2 -8.4 2 -8.2 3 -5.2 C4.4 -7.6 7 -7 7.8 -4.4 C6.6 -2 5 -0.6 3.4 0.6 ${TAIL} C-5 -0.6 -6.8 -2 -7.8 -4.8 Z`, BUN) + fill("M-5.2 -4.6 C-3 -6.8 3.4 -6.6 5.2 -4.2 C3.8 -2.2 -3.6 -2 -5.2 -4.6 Z", BEAN, 'stroke-width="0.7"') + line("M-2.6 4 L-4.6 8 M2.6 4 L4.6 8", BUN_DARK)),
] as const;
/** 붕어빵마다 쥔 데서 윗면까지의 높이 */
export const BUN_TOPS = [33, 18, 6.5] as const;

const SOUP = "#f0b95a";
/** 밑을 받쳐 든 라면 그릇. 물결무늬는 노점 창가에 놓인 그릇과 같다 */
export const BOWL = heldArt(
  "ramen-bowl",
  fill("M-22.4 -17.6 C-20 -22 20 -22 22.4 -17.6 C20 -13.8 -20 -13.8 -22.4 -17.6 Z", SOUP) +
    line("M-15 -17.4 C-10 -20.6 -6 -15.4 -1 -18.4 C4 -21 7 -15.6 14 -18", "#fff0b8", 1.8) +
    fill("M-15.4 -18.6 a4.6 2.7 0 1 0 9.2 0 a4.6 2.7 0 1 0 -9.2 0 Z", "#ffffff", 'stroke-width="0.7"') +
    flat("M-12.8 -18.6 a2 1.3 0 1 0 4 0 a2 1.3 0 1 0 -4 0 Z", "#f6a94a") +
    fill("M-22.4 -17.6 C-20 -13.8 20 -13.8 22.4 -17.6 C21.8 -8 14 -0.6 8.4 0 H-8.4 C-14 -0.6 -21.8 -8 -22.4 -17.6 Z", "#e8695a") +
    line("M-17 -9.4 l4.2 -3.2 l4.3 3.2 l4.3 -3.2 l4.2 3.2 l4.3 -3.2 l4.2 3.2 l4.3 -3.2 l4.2 3.2", "#fff4e4", 1.5),
);
export const BOWL_RIM = 17;
/** 쥔 손에서 위로 뻗은 젓가락 */
export const CHOPSTICKS_LONG = 33;
export const CHOPSTICKS = heldArt("chopsticks", fill(`M-1.6 7 L-2.9 7 L-1.5 -${CHOPSTICKS_LONG} L-0.3 -${CHOPSTICKS_LONG} Z M2.9 7 L1.6 7 L0.5 -${CHOPSTICKS_LONG} L1.7 -${CHOPSTICKS_LONG} Z`, "#dcae86", 'stroke-width="0.8"'));
const STRANDS = [-4.4, -1.5, 1.5, 4.4];
const NOODLE_STEP = 4;
const NOODLES = Array.from({ length: 9 }, (_, index) => {
  const long = (index + 1) * NOODLE_STEP;
  const d = STRANDS.map((x, i) => {
    const wave = i % 2 ? 1.8 : -1.8;
    return `M${x} 0 C${x + wave} ${long * 0.3} ${x - wave} ${long * 0.66} ${x + wave * 0.4} ${long - (i % 2) * 1.6}`;
  }).join(" ");
  return heldArt(`noodles-${index}`, line(d, undefined, 3.3) + line(d, "#f9dc86", 2));
});
/** 위쪽 끝이 (0, 0)이고 아래로 long만큼 늘어진 면. 0에 가까우면 비운다 */
export const noodlesOf = (long: number) => NOODLES[Math.min(NOODLES.length, Math.round(long / NOODLE_STEP)) - 1];

const STICK = fill("M-1.5 9 L-1 -26 L1 -26 L1.5 9 Z", "#fffaf2", 'stroke-width="0.8"');
const FLUFF = (color: string, swirl: string) => [
  fill("M-13 -24 C-22 -27 -22 -38 -14.4 -41 C-16 -50 -6 -55.6 0.6 -51.4 C7.4 -56.6 17 -51 15.2 -41.6 C22 -38.6 21 -28 13.6 -25 C10 -17.6 3 -17.4 0 -20 C-3.6 -16.6 -10.4 -17.4 -13 -24 Z", color) + line("M-10.6 -29.6 C-7 -23 5.6 -23 10 -30.6 C12 -36 5.4 -41.4 -1 -39.6 C-6.4 -38 -6.4 -31.4 -1 -31.4 C2 -31.4 3.6 -33.2 2.8 -35", swirl, 1.3) + line("M-9 -44 C-6 -47.4 -3 -48 0 -47.4", "#ffffff", 1.8),
  fill("M-13 -24 C-22 -27 -22 -38 -14.4 -41 C-15 -46 -10.6 -50 -6.6 -48.4 C-5.6 -44 -1.6 -45.4 -0.6 -41.6 C3.6 -44 6.6 -40 9.4 -41.4 C12.6 -43 15 -41.4 15.2 -38.6 C21.4 -36.6 20.6 -28 13.6 -25 C10 -17.6 3 -17.4 0 -20 C-3.6 -16.6 -10.4 -17.4 -13 -24 Z", color) + line("M-10.6 -29.6 C-7 -23 5.6 -23 10 -30.6 C11 -34 7 -37.4 2.4 -37.6 M-6 -36 C-7.6 -32.4 -3.4 -30.4 -0.4 -32", swirl, 1.3),
  fill("M-12 -24 C-18.6 -27 -17.6 -33.6 -12 -34.4 C-9 -37.4 -6 -33 -3.4 -35 C-0.6 -37.4 1.6 -33 4.6 -34.8 C8 -36.6 9.6 -33 12.6 -33.6 C18 -31.6 17.6 -26.6 13 -24.4 C10 -17.6 3 -17.4 0 -20 C-3.6 -16.6 -10 -17.4 -12 -24 Z", color) + line("M-9 -27.4 C-5 -22 5 -22 9 -27.6", swirl, 1.3),
];
/** 수레에 꽂힌 솜사탕의 색. 왼쪽에서 오는 사람은 분홍을, 오른쪽에서 오는 사람은 노랑을 집는다 */
const CANDY_INKS = { pink: ["#fbc4d4", "#e8879f"], yellow: ["#fbe29a", "#dba93e"] } as const;
const candyOf = (name: keyof typeof CANDY_INKS) => {
  const [color, swirl] = CANDY_INKS[name];
  return {
    stages: FLUFF(color, swirl).map((fluff, index) => heldArt(`candy-${name}-${index}`, STICK + fluff)),
    tuft: heldArt(`candy-tuft-${name}`, fill("M-6.6 1.4 C-9.6 -2 -6 -6.4 -2.6 -5 C-0.4 -8.4 5.4 -7 5.4 -3 C9 -1.4 7.6 4 3.6 3.6 C1.4 6.6 -4.4 6 -6.6 1.4 Z", color) + line("M-3 0.4 C-1 2.4 2.4 1.4 2.4 -0.8", swirl, 1)),
    /** 코와 입가에 묻은 솜 */
    smear: heldArt(`candy-smear-${name}`, fill("M-4.6 1 C-6.6 -1.4 -4 -4 -1.8 -3 C-0.2 -5 3.6 -4 3.6 -1.4 C6 0 4.6 3 2.4 2.6 C0.6 4.4 -3.4 3.8 -4.6 1 Z", color, 'stroke-width="0.8"')),
  };
};
export const CANDIES = { pink: candyOf("pink"), yellow: candyOf("yellow") };

const CAKE = "#f4d09a";
const CAKE_DARK = "#d9a869";
const SKEWER = fill("M-1.3 9 L-1 -50 L0 -53 L1 -50 L1.3 9 Z", "#dcae86", 'stroke-width="0.8"');
// 얇은 어묵을 접어 꿰어서 물결처럼 겹쳐 보인다.
const folds = (count: number, bitten: boolean) => {
  const steps = Array.from({ length: count }, (_, index) => -12 - index * 7.4);
  return steps
    .map((y, index) => {
      const isTop = index === count - 1 && bitten;
      const [out, back] = index % 2 ? [9.4, 7.4] : [7.4, 9.4];
      return fill(isTop ? `M-${out} ${y} C-${out + 2} ${y - 4} -${out - 1} ${y - 7} -5 ${y - 5} C-3 ${y - 8.4} 0 ${y - 7.6} 1.4 ${y - 4.6} C4 ${y - 7.4} ${back} ${y - 6} ${back} ${y - 2} C${back + 1.6} ${y + 2} -4 ${y + 4} -${out} ${y} Z` : `M-${out} ${y} C-${out + 2.4} ${y - 5} -${out - 2} ${y - 8.6} 0 ${y - 8} C${back} ${y - 9} ${back + 2.6} ${y - 3} ${back} ${y} C4 ${y + 3.4} -4 ${y + 3.4} -${out} ${y} Z`, CAKE) + line(`M-${out - 2} ${y - 1.6} C-3 ${y + 1} 3 ${y + 1} ${back - 2} ${y - 1.6}`, CAKE_DARK, 1);
    })
    .join("");
};
/** 아래쪽을 쥔 어묵 꼬치. 끝에서부터 뜯어 먹는다 */
export const FISHCAKES = [heldArt("fishcake", SKEWER + folds(4, false)), heldArt("fishcake-bitten", SKEWER + folds(3, true)), heldArt("fishcake-last", SKEWER + folds(1, true)), heldArt("fishcake-stick", SKEWER)] as const;
