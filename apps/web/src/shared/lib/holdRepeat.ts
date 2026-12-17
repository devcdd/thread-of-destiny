/** 이만큼 누르고 있어야 꾹 누르기로 보고 숫자를 올리기 시작한다 */
export const HOLD_DELAY_MS = 350;
/** 한 번 꾹 눌러서 올릴 수 있는 기본 최대 수 */
export const HOLD_MAX = 50;
const HOLD_START_MS = 200;
const HOLD_MIN_MS = 35;
const HOLD_DECAY = 0.92;

/** step번째(0부터) 숫자를 올린 뒤 다음까지 기다릴 시간. 누를수록 짧아지다가 HOLD_MIN_MS에서 멈춘다 */
export const holdInterval = (step: number) => Math.max(HOLD_MIN_MS, Math.round(HOLD_START_MS * HOLD_DECAY ** step));

/**
 * firstStep번째부터 max번째 전까지 onStep을 점점 빠르게 되풀이하고, 끝까지 가면 onMax를 부른다. 돌려준 함수로 멈춘다.
 * 누르는 순간 이미 한 번 센 버튼은 firstStep을 1로 줘서 모두 합쳐 max번이 되게 한다
 */
export const startHoldRepeat = (onStep: () => void, onMax: () => void, firstStep = 0, max = HOLD_MAX) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = (step: number) => {
    onStep();
    if (step + 1 >= max) {
      onMax();
      return;
    }
    timer = setTimeout(() => run(step + 1), holdInterval(step));
  };
  run(firstStep);
  return () => clearTimeout(timer);
};
