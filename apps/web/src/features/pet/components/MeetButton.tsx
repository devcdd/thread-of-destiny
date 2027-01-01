import { navigate } from "@/app/router";
import { GARDEN, isGrown } from "@/features/pet/meet/garden";
import { KEEPSAKES } from "@/features/pet/meet/keepsakes";
import { isVenueId, type TVenueId } from "@/features/pet/meet/venueIds";
import { useGardenQuery, useMeetKeepsakeCounts } from "@/features/pet/queries";
import { haptic } from "@/shared/lib/haptics";
import { HarvestBadge } from "./GardenIcons";
import { HudKey } from "./HudParts";
import { MailBadge } from "./KeepsakeIcons";
import { MeetIcon } from "./MeetIcons";

/**
 * 방 위에 띄우는 만나기 버튼. 상대가 만나기에 와 있으면 점을 달고 상대가 있는 장소에서 시작한다. 안 읽은 편지가 있으면 봉투를 달고, 상대가 없을 때는 우체통이 있는 동네에서 시작한다.
 * 편지가 없고 텃밭에 거둘 것이 있으면 그 그림을 달고 목장에서 시작한다. 물을 안 준 날마다 달면 표시가 늘 붙어 있게 되어 물은 지도에만 표시한다.
 * onGo를 넘기면 바로 옮기지 않고 옮기는 일을 넘겨서, 저장하지 않은 꾸미기가 있을 때 먼저 물을 수 있다
 */
export const MeetButton = ({ startAt, partnerAt, onGo = go => go() }: { startAt: TVenueId; partnerAt?: string | null; onGo?: (go: () => void) => void }) => {
  const isWaiting = isVenueId(partnerAt);
  const hasMail = (useMeetKeepsakeCounts().data?.letter.unread ?? 0) > 0;
  const garden = useGardenQuery().data;
  const canHarvest = !!garden && isGrown(garden);
  const at = isWaiting ? partnerAt : hasMail ? KEEPSAKES.letter.venue : canHarvest ? GARDEN.venue : startAt;
  return (
    <HudKey
      label="만나기"
      name={["만나기", isWaiting && "상대가 와 있어요", hasMail && "안 읽은 편지가 있어요", canHarvest && "텃밭에 거둘 것이 있어요"].filter(Boolean).join(", ")}
      onClick={() => {
        haptic("light");
        onGo(() => navigate(`/gifts/pet/meet?at=${at}`));
      }}
      badge={
        <>
          {isWaiting && <span aria-hidden className="absolute -top-1 -right-1 size-3.5 rounded-full border-2 border-white bg-thread" />}
          {hasMail ? <MailBadge className="absolute -top-1.5 -left-1.5" /> : canHarvest && <HarvestBadge plant={garden.plant} className="absolute -top-1.5 -left-1.5" />}
        </>
      }
    >
      <MeetIcon className="size-8" />
    </HudKey>
  );
};
