/** 기본 화면 배치 시안. a는 유형별 묶음, b는 아래 한 줄, c는 지금 필요한 것만이다 */
export type THudDraft = "a" | "b" | "c";

const KEPT_KEY = "tod.hudDraft";

/** 주소의 ?hud=로 고른 시안. 돌보기에서 만나기로 옮기면 주소가 바뀌어서 탭을 닫을 때까지 기억하고, ?hud=off로 끈다 */
export const hudDraftOf = (): THudDraft | undefined => {
  const asked = new URLSearchParams(location.search).get("hud");
  if (asked) sessionStorage.setItem(KEPT_KEY, asked);
  const kept = asked ?? sessionStorage.getItem(KEPT_KEY);
  return kept === "a" || kept === "b" || kept === "c" ? kept : undefined;
};
