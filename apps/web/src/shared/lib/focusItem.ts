/**
 * 알림이 가리킨 항목이 지금 어떤 상태인지.
 * loading은 목록을 아직 못 받았고, missing은 받은 목록에 없고, hidden은 거르기나 탭에 가려 있고, shown은 화면에 그려져 있다
 */
export type TFocusState = "loading" | "missing" | "hidden" | "shown";

export type TFocusStep = "wait" | "refetch" | "drop" | "reveal" | "scroll";

/**
 * 항목까지 내려가려면 지금 무엇을 할지 정한다. since는 알림 주소를 받은 때이고 updatedAt은 목록을 마지막으로 받거나 받다 실패한 때다.
 * 알림을 받기 전에 남아 있던 목록에 항목이 없으면 한 번 다시 받고, 그 뒤에 받은 목록에도 없으면 지워진 것으로 보고 그만둔다.
 * isBlocked는 팝업이 body를 붙잡고 있어서 스크롤할 수 없는 동안이다
 */
export const focusStepOf = ({
  state,
  isFetching,
  updatedAt,
  since,
  isBlocked,
}: {
  state: TFocusState;
  isFetching: boolean;
  updatedAt: number;
  since: number;
  isBlocked: boolean;
}): TFocusStep => {
  if (state === "loading") return "wait";
  if (state === "missing") {
    if (isFetching) return "wait";
    return updatedAt >= since ? "drop" : "refetch";
  }
  if (state === "hidden") return "reveal";
  return isBlocked ? "wait" : "scroll";
};
