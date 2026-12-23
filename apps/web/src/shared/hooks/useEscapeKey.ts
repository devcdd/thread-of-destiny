import { useEffect } from "react";
import { nextOrder, topOverlay, type IOverlay } from "@/shared/lib/overlays";
import { useLatestRef } from "./useLatestRef";

interface IEscapeTarget {
  order: number;
  owner?: IOverlay;
}

/**
 * Esc를 받을 곳 하나를 고른다. 팝업에 딸린 곳은 그 팝업이 맨 위일 때만, 딸리지 않은 곳은 맨 위 팝업이 열린 뒤에 걸렸을 때만 받는다.
 * 받을 수 있는 곳 가운데 가장 나중에 걸린 것이 받아서, 팝업 안에서 연 펼침 목록이 팝업보다 먼저 닫힌다
 */
export const pickEscapeTarget = <T extends IEscapeTarget>(targets: Iterable<T>, top: Pick<IOverlay, "order"> | undefined) => {
  let picked: T | undefined;
  for (const target of targets) {
    const canTake = target.owner ? target.owner === top : !top || target.order > top.order;
    if (canTake && (!picked || target.order > picked.order)) picked = target;
  }
  return picked;
};

interface ITarget extends IEscapeTarget {
  run: () => void;
}

const targets = new Set<ITarget>();

// Esc로는 닫히지 않지만 Android의 뒤로 가기는 받는 곳.
const backOnlyTargets = new Set<ITarget>();

// 곳마다 window에 따로 걸면 겹친 팝업이 한 번에 다 닫혀서, 하나만 걸고 그중 하나에만 넘긴다.
const handleKeyDown = (event: KeyboardEvent) => {
  if (event.key !== "Escape" || event.isComposing) return;
  pickEscapeTarget(targets, topOverlay())?.run();
};

/** Android에서 뒤로 가기를 눌렀을 때 Esc를 누른 것처럼 맨 위에 열린 것 하나를 닫는다. 받을 곳이 없으면 false다 */
export const closeByBackButton = () => {
  const target = pickEscapeTarget([...targets, ...backOnlyTargets], topOverlay());
  target?.run();
  return target !== undefined;
};

/** Esc로 닫히지 않는 팝업이 Android의 뒤로 가기를 받을 때 쓴다. 뒤로 가기는 잘못 누르는 일이 드물어서 제목 줄의 닫기 버튼처럼 다룬다 */
export const useBackButton = (onBack: () => void, enabled: boolean, owner: IOverlay) => {
  const onBackRef = useLatestRef(onBack);
  useEffect(() => {
    if (!enabled) return;
    const target = { order: nextOrder(), owner, run: () => onBackRef.current() };
    backOnlyTargets.add(target);
    return () => void backOnlyTargets.delete(target);
  }, [enabled, owner]);
};

/**
 * enabled인 동안 Esc를 누르면 부른다. 한글을 조합하는 중에 누른 Esc는 조합만 끝내게 둔다.
 * 팝업이 쓸 때는 useScrollLock이 돌려준 팝업을 owner로 넘겨서 맨 위 팝업일 때만 받는다
 */
export const useEscapeKey = (onEscape: () => void, enabled = true, owner?: IOverlay) => {
  const onEscapeRef = useLatestRef(onEscape);
  useEffect(() => {
    if (!enabled) return;
    const target = { order: nextOrder(), owner, run: () => onEscapeRef.current() };
    if (targets.size === 0) window.addEventListener("keydown", handleKeyDown);
    targets.add(target);
    return () => {
      targets.delete(target);
      if (targets.size === 0) window.removeEventListener("keydown", handleKeyDown);
    };
  }, [enabled, owner]);
};
