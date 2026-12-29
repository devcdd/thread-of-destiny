// 닫힌 주는 조금만 벌려도 끝까지 열리고, 열린 주는 조금만 오므려도 닫힌다.
const COMMIT = 0.2;
// 손을 뗀 뒤 이만큼 더 움직였을 자리로 열지 닫을지 정한다.
const PROJECT_MS = 120;
// 다 열린 뒤에도 손가락을 따라오되 뻑뻑해지는 정도
const RUBBER = 0.15;
const SPRING = 0.016;

/** 손가락을 벌린 배율(ratio)만큼 주의 높이를 늘린 진행도. 0이 닫힌 높이, 1이 다 열린 높이다 */
export const stretchProgress = ({ from, ratio, base, open }: { from: number; ratio: number; base: number; open: number }) => {
  const progress = ((base + (open - base) * from) * ratio - base) / (open - base);
  return progress > 1 ? 1 + Math.min(progress - 1, 1) * RUBBER : Math.max(0, progress);
};

/** 손을 뗐을 때 갈 곳. velocity는 1ms에 움직인 진행도다 */
export const stretchTarget = (from: number, progress: number, velocity: number): 0 | 1 =>
  progress + velocity * PROJECT_MS > (from > 0.5 ? 1 - COMMIT : COMMIT) ? 1 : 0;

/** 손을 뗄 때의 속도를 이어받아 출렁이지 않고 target에 멈추는 스프링의 t ms 뒤 자리 */
export const springAt = (start: number, target: number, velocity: number, t: number) => {
  const offset = start - target;
  return target + (offset + (velocity + SPRING * offset) * t) * Math.exp(-SPRING * t);
};

/** 다 열린 주가 머리와 하단 탭 사이에 오게 할 위쪽 자리. 화면보다 길면 위를 맞춘다 */
export const restingTop = (top: number, height: number, view: { top: number; bottom: number }) => Math.max(view.top, Math.min(top, view.bottom - height));
