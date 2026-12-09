// 200번이 한 번에 찌를 수 있는 최대(pokesPerRequestMax)라서 가장 세게, 가장 오래 흔든다.
const STEPS: { from: number; ms: number; amp: number }[] = [
  { from: 200, ms: 3000, amp: 12 },
  { from: 150, ms: 2500, amp: 10.5 },
  { from: 100, ms: 2000, amp: 9 },
  { from: 50, ms: 1600, amp: 8 },
  { from: 20, ms: 1200, amp: 7 },
  { from: 6, ms: 800, amp: 6 },
  { from: 2, ms: 500, amp: 5 },
  { from: 1, ms: 300, amp: 4 },
];

/** 한 번에 찌른 횟수가 많을수록 화면을 오래, 크게 흔든다. ms는 흔들고 진동하는 시간, amp는 흔들리는 폭(px)이다 */
export const shakeOf = (pokes: number) => {
  const { ms, amp } = STEPS.find(({ from }) => pokes >= from) ?? STEPS.at(-1)!;
  return { ms, amp };
};
