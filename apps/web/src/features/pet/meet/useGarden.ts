import { useEffect, useState, useRef, type RefObject } from "react";
import { useGardenQuery } from "@/features/pet/queries";
import { haptic } from "@/shared/lib/haptics";
import { storage } from "@/shared/lib/storage";
import { gardenNewsOf, type IGarden } from "./garden";
import { WATERING_SECONDS } from "./routines/farm";
import { playMeetSound } from "./meetSound";
import type { TMeetStage } from "./meetStage";
import type { TVenueId } from "./venueIds";

/** 거둔 것을 어디까지 봤는지(round). 내가 없을 때 상대가 거둔 것을 들어와서 한 번 알려 주려고 기기에 둔다 */
const SEEN_KEY = "tod.meetGardenSeen";

/** 텃밭 시트에서 처음에 보일 쪽 */
export type TGardenView = "garden" | "seeds";

/** 만나기의 텃밭. 놀 것을 쓰면 시트를 열고, 바뀐 모습을 장면에 넘겨 물을 주고 거두는 것을 보여 준다 */
export const useGarden = ({ stageRef, startAt }: { stageRef: RefObject<TMeetStage | undefined>; startAt: TVenueId }) => {
  const garden = useGardenQuery().data;
  const [view, setView] = useState<TGardenView>();
  const isOpen = view !== undefined;
  /** 방금 거둔 것을 알리는 카드에 보일 텃밭 */
  const [harvested, setHarvested] = useState<IGarden>();
  const [isPouring, setIsPouring] = useState(false);
  const hasWateredRef = useRef(false);
  const drawnRef = useRef<IGarden>(undefined);

  // 시트가 장면을 가리는 동안에는 미뤄 둔다. 그래야 물을 주고 시트가 내려간 뒤에 자라는 모습이 보인다.
  useEffect(() => {
    if (!garden || isOpen) return;
    const news = drawnRef.current && gardenNewsOf(drawnRef.current, garden);
    drawnRef.current = garden;
    stageRef.current?.setGarden(garden, news);

    const seen = Number(storage.get(SEEN_KEY)) || 0;
    if (seen !== garden.round) storage.set(SEEN_KEY, String(garden.round));
    const isMissed = seen > 0 && garden.round > seen && !garden.last?.mine;
    if (news?.did !== "harvest" && !isMissed) return;
    if (garden.last?.mine) haptic("success");
    playMeetSound("harvest", garden.last?.mine ? "me" : "mate");
    setHarvested(garden);
  }, [garden, isOpen, startAt, stageRef]);

  useEffect(() => {
    if (!isPouring) return;
    const timer = setTimeout(() => setIsPouring(false), WATERING_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [isPouring]);

  return {
    /** 아직 받지 못했으면 없다 */
    state: garden,
    view,
    isOpen,
    harvested,
    /** 물을 주는 모습이나 거둔 것을 알리는 카드를 보여 주는 중이라, 같은 자리에 다른 카드를 띄우지 않는다 */
    isShowing: isPouring || !!harvested,
    open: (at: TGardenView = "garden") => {
      haptic("selection");
      setHarvested(undefined);
      setView(at);
    },
    setView,
    /** 물을 준 뒤에 부른다. 시트가 다 내려가면 물을 주는 모습이 나온다 */
    water: () => {
      hasWateredRef.current = true;
    },
    close: () => {
      setView(undefined);
      setIsPouring(hasWateredRef.current);
      hasWateredRef.current = false;
    },
    dismiss: () => setHarvested(undefined),
  };
};

export type TGarden = ReturnType<typeof useGarden>;
