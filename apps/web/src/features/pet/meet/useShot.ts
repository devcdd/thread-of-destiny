import { useEffect, useState } from "react";
import { useKeepMeetPhotoMutation } from "@/features/pet/mutations";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { newId } from "@/shared/lib/newId";
import { useToast } from "@/shared/ui/Toast";
import type { TVenueId } from "./venueIds";

interface IShot {
  /** 답을 못 받고 다시 남겨도 한 장만 남게 찍을 때 정한다 */
  id: string;
  venue: TVenueId;
  blob: Blob;
  url: string;
}

/** 찍어서 미리 보는, 아직 남기지 않은 사진. 미니게임이 열려 찍는 화면이 가려져도 잃지 않게 만나기 화면이 들고 있고, 기기에는 저장하지 않는다 */
export const useShot = () => {
  const [shot, setShot] = useState<IShot>();
  const toast = useToast();
  const { mutate, isPending } = useKeepMeetPhotoMutation({
    onKept: id => {
      haptic("success");
      toast("사진첩에 남겼어요");
      setShot(prev => (prev?.id === id ? undefined : prev));
    },
    onFailed: error => {
      haptic("error");
      toast(errorText(error), "error");
    },
  });
  useEffect(() => shot && (() => URL.revokeObjectURL(shot.url)), [shot]);

  return {
    shot,
    isKeeping: isPending,
    take: (venue: TVenueId, blob: Blob) => setShot({ id: newId(), venue, blob, url: URL.createObjectURL(blob) }),
    drop: () => setShot(undefined),
    /** 사진첩에 올린다 */
    keep: () => shot && mutate({ id: shot.id, venue: shot.venue, blob: shot.blob }),
  };
};

export type TShot = ReturnType<typeof useShot>;
