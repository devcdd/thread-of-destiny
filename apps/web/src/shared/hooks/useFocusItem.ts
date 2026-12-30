import { useCallback, useEffect, useState } from "react";
import { dropQueryParam } from "@/app/router";
import { isScreenHeld, useIsScreenActive } from "@/app/screenStack";
import { focusStepOf, type TFocusState } from "@/shared/lib/focusItem";
import { smoothScroll, useIsOverlayOpen } from "@/shared/ui/ui";

/** element가 화면 가운데 오게 내려가서 잠깐 강조한다 */
export const flashIntoView = (element: HTMLElement) => {
  element.scrollIntoView({ block: "center", behavior: smoothScroll() });
  element.classList.remove("focus-flash");
  // 같은 항목을 다시 강조할 때 애니메이션이 처음부터 돌게 스타일을 한 번 계산시킨다.
  void element.offsetWidth;
  element.classList.add("focus-flash");
  element.addEventListener("animationend", () => element.classList.remove("focus-flash"), { once: true });
};

// 쌓아 두고 숨긴 화면에 같은 목록이 있으면 같은 id가 둘이라, 그려져 있는 쪽을 고른다.
const shownElementOf = (id: string) => [...document.querySelectorAll<HTMLElement>(`[id="${id}"]`)].find(element => element.getClientRects().length > 0);

interface IFocusQuery {
  isFetching: boolean;
  dataUpdatedAt: number;
  errorUpdatedAt: number;
  refetch: () => unknown;
}

/**
 * 알림 주소로 받은 항목까지 내려가 잠깐 강조한다. 목록을 받을 때까지 기다리고, 거르기에 가려 있으면 reveal로 보이게 한 뒤 내려간다.
 * 받은 id는 주소에서 바로 빼고 따로 들어서, 새로 고치거나 다른 화면에 다녀와도 다시 강조하지 않는다.
 * 지워진 항목이면 onMissing을 부르고, 내려가기 전에 화면을 떠나면 조용히 그만둔다.
 * 돌려준 함수에 id를 넘기면 방금 추가한 항목처럼 주소로 받지 않은 것도 똑같이 강조한다
 */
export const useFocusItem = ({
  id,
  param,
  stateOf,
  query,
  reveal,
  onMissing,
  onShown,
  elementId,
}: {
  /** 주소에서 받은 항목 id */
  id: string | undefined;
  /** 그 id를 담은 쿼리 이름 */
  param: string;
  stateOf: (id: string) => TFocusState;
  /** 항목이 든 목록의 쿼리 */
  query: IFocusQuery;
  /** 거르기나 탭을 풀어 항목이 그려지게 한다 */
  reveal?: (id: string) => void;
  /** 다시 받은 목록에도 항목이 없을 때. 주지 않으면 조용히 그만둔다 */
  onMissing?: (id: string) => void;
  /** 항목이 화면이 아니라 창 안에 있을 때 준다. 내려가는 대신 이것을 불러 창을 열게 한다 */
  onShown?: (id: string) => void;
  elementId: (id: string) => string;
}) => {
  const isActive = useIsScreenActive();
  const isOverlayShown = useIsOverlayOpen();
  const [pending, setPending] = useState<{ id: string; since: number }>();
  useEffect(() => {
    if (!id || !isActive) return;
    setPending({ id, since: Date.now() });
    dropQueryParam(param);
  }, [id, param, isActive]);

  const step =
    pending &&
    focusStepOf({
      state: stateOf(pending.id),
      isFetching: query.isFetching,
      updatedAt: Math.max(query.dataUpdatedAt, query.errorUpdatedAt),
      since: pending.since,
      isBlocked: isOverlayShown,
    });
  useEffect(() => {
    if (!pending || !step) return;
    if (!isActive || step === "drop") {
      setPending(undefined);
      if (isActive) onMissing?.(pending.id);
      return;
    }
    if (step === "refetch") void query.refetch();
    if (step === "reveal") reveal?.(pending.id);
    if (step !== "scroll") return;
    // 앱에서 화면이 옆에서 들어오는 동안에는 붙잡혀 있어서 창이 스크롤되지 않는다. 다 들어온 뒤에 내려간다.
    let frame = requestAnimationFrame(function scroll() {
      if (isScreenHeld()) {
        frame = requestAnimationFrame(scroll);
        return;
      }
      setPending(undefined);
      if (onShown) return onShown(pending.id);
      const element = shownElementOf(elementId(pending.id));
      if (element) flashIntoView(element);
    });
    return () => cancelAnimationFrame(frame);
  }, [pending, step, isActive]);

  return useCallback((added: string) => setPending({ id: added, since: Date.now() }), []);
};
