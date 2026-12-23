import type { TDiarySide } from "@/app/router";

/** 휴대폰 폭에서 날짜를 옮겼을 때 먼저 보여 줄 칸. 보던 칸을 그대로 두면 되면 undefined다 */
export const sideForDay = ({
  hasMine,
  hasPartner,
  isPartnerNew,
  picked,
}: {
  hasMine: boolean;
  hasPartner: boolean;
  /** 상대 글을 이 기기에서 아직 열지 않았는지 */
  isPartnerNew: boolean;
  /** 사용자가 탭으로 고른 칸. 고른 적이 없으면 undefined다 */
  picked: TDiarySide | undefined;
}): TDiarySide | undefined => {
  // 한 사람만 쓴 날은 그 글부터 보여 준다. 고른 칸은 두 사람이 다 쓴 날에 되살린다.
  if (hasMine !== hasPartner) return hasMine ? "mine" : "partner";
  return hasPartner && isPartnerNew ? "partner" : picked;
};
