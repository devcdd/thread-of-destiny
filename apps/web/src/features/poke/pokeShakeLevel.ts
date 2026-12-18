// 일반 찌르기는 한 번에 200번(pokesPerRequestMax)까지라 200부터가 가장 센 단계다. 500부터는 1000번까지 담는 슈퍼 찌르기에서만 나온다.
// maxVibration이면 진동을 쉬지 않고 가장 촘촘히 울린다.
const STEPS: { from: number; ms: number; amp: number; maxVibration?: boolean }[] = [
  { from: 1000, ms: 5000, amp: 22, maxVibration: true },
  { from: 500, ms: 3500, amp: 15, maxVibration: true },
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
  const { ms, amp, maxVibration = false } = STEPS.find(({ from }) => pokes >= from) ?? STEPS.at(-1)!;
  return { ms, amp, maxVibration };
};
