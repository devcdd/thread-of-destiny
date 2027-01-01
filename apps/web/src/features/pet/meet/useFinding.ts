import { useEffect, useRef, useState } from "react";
import { useMeetFindMutation } from "@/features/pet/mutations";
import { petSound } from "@/features/pet/sound/player";
import { haptic } from "@/shared/lib/haptics";
import { findItemOf, findKindOf, type IFindItem, type IFindKind, type IFound, type TFindId } from "./finds";

/** 서버는 1.5초(MeetFindGap) 안에 다시 찾는 것을 막는다. 요청이 늦게 닿는 만큼 넉넉히 둔다 */
const FIND_GAP_MS = 1700;

/** 잠깐 떠 있는 카드에 보일 것 */
export interface IShownFind {
  /** 같은 것을 잇달아 찾아도 카드가 처음부터 다시 뜨게 하는 열쇠 */
  key: number;
  item: IFindItem;
  /** 내가 찾은 것이면 그 결과와 종류. 상대가 찾은 것이면 없다 */
  mine?: { found: IFound; kind: IFindKind };
}

/** 만나기에서 놀 것을 쓸 때마다 무엇을 찾았는지 서버에 묻고, 찾은 것을 카드로 띄운다. onShare는 같은 장소의 상대에게도 알릴 만한 것을 찾았을 때 부른다 */
export const useFinding = ({ onShare }: { onShare: (id: TFindId) => void }) => {
  const [shown, setShown] = useState<IShownFind>();
  const [isLooking, setIsLooking] = useState(false);
  const askedAtRef = useRef(-Infinity);
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  const isGoneRef = useRef(false);
  const { mutateAsync } = useMeetFindMutation();
  useEffect(() => {
    const timers = timersRef.current;
    isGoneRef.current = false;
    return () => {
      isGoneRef.current = true;
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const reveal = (item: IFindItem, kind: IFindKind, found: IFound) => {
    const isRare = item.tier === "rare";
    setIsLooking(false);
    setShown({ key: Date.now(), item, mine: { found, kind } });
    haptic(found.isNew || isRare ? "success" : "light");
    petSound.play(found.isSetDone ? "levelUp" : isRare ? "gift" : found.isNew ? "acquire" : "cuddle");
    // 낚시는 잇달아 할 수 있어서, 늘 나오는 것까지 알리면 상대 화면을 계속 가린다.
    if (found.isNew || isRare) onShare(item.id);
  };

  return {
    shown,
    /** 놀 것을 써서 무엇이 나올지 기다리는 중이다. 곧 카드가 뜬다 */
    isLooking,
    dismiss: () => setShown(undefined),
    /** 놀 것을 쓸 때마다 부른다. 찾을 수 있는 것이 아니면 아무 일도 없다 */
    use: (venue: string, toy: string, value: number) => {
      const kind = findKindOf(venue, toy, value);
      const at = performance.now();
      if (!kind || at - askedAtRef.current < FIND_GAP_MS) return;
      askedAtRef.current = at;
      setIsLooking(true);
      mutateAsync({ venue, toy }).then(
        found => {
          const item = findItemOf(found.item);
          if (isGoneRef.current) return;
          if (!item) return setIsLooking(false);
          const timer = setTimeout(() => {
            timersRef.current.delete(timer);
            reveal(item, kind, found);
          }, Math.max(0, at + kind.revealMs - performance.now()));
          timersRef.current.add(timer);
        },
        () => setIsLooking(false),
      );
    },
    /** 같은 장소의 상대가 찾은 것. 내 카드가 떠 있으면 그대로 둔다 */
    showMate: (id: TFindId) => {
      const item = findItemOf(id);
      if (item) setShown(prev => (prev?.mine ? prev : { key: Date.now(), item }));
    },
  };
};
