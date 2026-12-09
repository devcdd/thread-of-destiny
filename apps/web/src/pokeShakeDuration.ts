// 1번, 2~5번, 6~19번, 20~49번, 50번 이상의 다섯 단계로 나눈다.
const STEPS: { from: number; ms: number }[] = [
  { from: 50, ms: 2600 },
  { from: 20, ms: 1900 },
  { from: 6, ms: 1300 },
  { from: 2, ms: 800 },
  { from: 1, ms: 400 },
];

/** 한 번에 찌른 횟수가 많을수록 화면을 오래 흔들고 진동도 오래 울린다 */
export const shakeMsOf = (pokes: number) => STEPS.find(({ from }) => pokes >= from)?.ms ?? 400;
