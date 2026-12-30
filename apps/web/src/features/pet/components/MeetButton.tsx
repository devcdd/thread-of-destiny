import { navigate } from "@/app/router";
import { isVenueId, type TVenueId } from "@/features/pet/meet/venueIds";
import { haptic } from "@/shared/lib/haptics";
import { MeetIcon } from "./MeetIcons";
import { DoodleButton } from "./PetIcons";

/**
 * 방 위에 띄우는 만나기 버튼. 상대가 만나기에 와 있으면 점을 달고 상대가 있는 장소에서 시작한다.
 * onGo를 넘기면 바로 옮기지 않고 옮기는 일을 넘겨서, 저장하지 않은 꾸미기가 있을 때 먼저 물을 수 있다
 */
export const MeetButton = ({ startAt, partnerAt, onGo = go => go() }: { startAt: TVenueId; partnerAt?: string | null; onGo?: (go: () => void) => void }) => {
  const isWaiting = isVenueId(partnerAt);
  const at = isWaiting ? partnerAt : startAt;
  return (
    <DoodleButton
      label={isWaiting ? "만나기, 상대가 와 있어요" : "만나기"}
      onClick={() => {
        haptic("light");
        onGo(() => navigate(`/gifts/pet/meet?at=${at}`));
      }}
    >
      <MeetIcon className="size-8" />
      {isWaiting && <span aria-hidden className="absolute -top-1 -right-1.5 size-3 rounded-full border-2 border-white bg-[#e8695a]" />}
    </DoodleButton>
  );
};
