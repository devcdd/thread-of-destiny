/** 움직이는 동안에는 화면이 그릴 수 있는 만큼 그린다 */
const QUICK_MS = 6;
/** 가만히 있을 때는 배터리를 아끼려고 초당 30번만 그린다 */
const IDLE_MS = 31;
/** 창이 덮은 동안에는 가장자리로 보이는 구름과 비가 굳지 않을 만큼만, 초당 12번 그린다 */
const BEHIND_MS = 80;

/** 방과 풍경을 다음에 그릴 때까지 두는 가장 짧은 틈(ms). isBaking은 프레임마다 나눠 굽는 그림이 남아 있는지다. 창이 떠 있어도 굽는 것은 늦추지 않는다 */
export const frameGapOf = ({ isQuick, isBehind, isBaking }: { isQuick: boolean; isBehind: boolean; isBaking: boolean }) => {
  if (isBehind && !isBaking) return isQuick ? IDLE_MS : BEHIND_MS;
  return isQuick ? QUICK_MS : IDLE_MS;
};
