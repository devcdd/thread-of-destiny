import { useEffect, useRef, useState, type RefObject } from "react";
import { useMeetKeepsakeCounts } from "@/features/pet/queries";
import { haptic } from "@/shared/lib/haptics";
import { KEEPSAKES, keepsakeKindOf, type TKeepsakeKind } from "./keepsakes";
import type { TMeetStage } from "./meetStage";
import type { TVenueId } from "./venueIds";

/** 만나기에 남기는 글. 놀 것을 쓰면 시트를 열고, 남은 글을 장면에 넘겨 쪽지와 자물쇠와 우체통을 그리게 한다 */
export const useKeepsakes = ({ stageRef, venue, startAt }: { stageRef: RefObject<TMeetStage | undefined>; venue: TVenueId; startAt: TVenueId }) => {
  const counts = useMeetKeepsakeCounts().data;
  const [kind, setKind] = useState<TKeepsakeKind>();
  const isOpen = kind !== undefined;
  const unread = counts?.letter.unread ?? 0;
  /** 우체통을 열어 봤을 때의 안 읽은 편지 수. 그보다 늘기 전에는 편지가 왔다고 다시 알리지 않는다 */
  const [seen, setSeen] = useState(0);
  if (seen > unread) setSeen(unread);

  /** 방금 남긴 글의 종류. 시트가 내려간 뒤 장면에 한 번 넘긴다 */
  const leftRef = useRef<TKeepsakeKind>(undefined);

  // 시트가 장면을 가리는 동안에는 미뤄 둔다. 그래야 글을 남기고 시트가 내려간 뒤에 달리는 모습이 보인다.
  useEffect(() => {
    if (!counts || isOpen) return;
    stageRef.current?.setKeepsakes(counts, leftRef.current);
    leftRef.current = undefined;
  }, [counts, isOpen, startAt, stageRef]);

  return {
    /** 시트를 연 글의 종류 */
    kind,
    isOpen,
    unread,
    /** 동네에 있는데 우체통에 아직 열어 보지 않은 편지가 있다 */
    hasMail: venue === KEEPSAKES.letter.venue && unread > seen,
    /** 글을 남기는 놀 것을 썼을 때 부른다 */
    open: (toyId: string) => {
      const next = keepsakeKindOf(toyId);
      if (!next) return;
      haptic("selection");
      setKind(next);
      if (next === "letter") setSeen(unread);
    },
    close: () => setKind(undefined),
    goToMail: () => stageRef.current?.goTo(KEEPSAKES.letter.toy),
    /** 글을 남긴 뒤 시트가 닫힐 때 부른다. 내 캐릭터가 그 글을 직접 달거나 넣는다 */
    leave: (left: TKeepsakeKind) => {
      leftRef.current = left;
    },
  };
};

export type TKeepsakes = ReturnType<typeof useKeepsakes>;
