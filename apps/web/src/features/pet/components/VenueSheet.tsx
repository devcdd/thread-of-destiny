import { useEffect, useRef } from "react";
import { FURNITURE_ZONES, type IHome } from "@/features/pet/home";
import { VENUE_IDS, venueLabelOf, type IHomes, type TVenueId } from "@/features/pet/meet/venues";
import { haptic } from "@/shared/lib/haptics";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { cx } from "@/shared/ui/ui";

/** 바깥 장소의 풍경. pnpm venues로 다시 뽑는다 */
const VIEWS = import.meta.glob<string>("../meet/views/*.webp", { eager: true, query: "?url", import: "default" });

/** 방 그림에서 칸에 보일 자리. 가로세로 비율은 풍경 그림과 같다 */
const ROOM_VIEW = [8, 26, 330, 230.6] as const;

const RoomView = ({ home }: { home: IHome }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const look = JSON.stringify(home);
  useEffect(() => {
    let stop: (() => void) | undefined;
    let isGone = false;
    void import("@/features/pet/homeArt").then(({ mountHomeArt }) => {
      if (!isGone && ref.current) stop = mountHomeArt(ref.current, JSON.parse(look) as IHome, ROOM_VIEW);
    });
    return () => {
      isGone = true;
      stop?.();
    };
  }, [look]);
  return <canvas ref={ref} aria-hidden className="size-full object-cover" />;
};

const roomOf = (id: TVenueId, { mine, partner, ours }: IHomes): IHome | undefined => {
  if (id === "myHome") return mine;
  if (id === "partnerHome") return partner;
  if (id !== "ourRoom") return undefined;
  // 우리 방은 아무 데나 놓는 방이라 이 그림에는 자리마다 하나씩만 옮겨 놓는다.
  const byZone = new Map(ours.items.map(({ name }) => [FURNITURE_ZONES[name], name]));
  return { ...ours.look, furniture: [...byZone.values()] };
};

/** 만나기에서 갈 곳을 고르는 시트. mateAt은 상대 캐릭터가 있는 장소고, 상대 이름을 그 칸에 붙인다 */
export const VenueSheet = ({
  here,
  mateAt,
  mateName,
  partnerName,
  homes,
  isNight,
  onPick,
  onClose,
}: {
  here: TVenueId;
  mateAt: TVenueId;
  mateName: string;
  partnerName: string;
  homes: IHomes;
  isNight: boolean;
  onPick: (id: TVenueId) => void;
  onClose: () => void;
}) => (
  <BottomSheet label="어디로 갈까요" onClose={onClose}>
    {close => (
      <div className="px-3 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <h2 className="px-2 pb-2 text-[1.05rem] font-bold">어디로 갈까요</h2>
        <div className="grid max-h-[64dvh] grid-cols-2 gap-x-3 gap-y-3.5 overflow-y-auto overscroll-contain px-1 pt-1 pb-3 min-[24rem]:grid-cols-3 min-[24rem]:gap-x-2.5 sm:grid-cols-4">
          {VENUE_IDS.map(id => {
            const isHere = id === here;
            const room = roomOf(id, homes);
            return (
              <button
                key={id}
                type="button"
                disabled={isHere}
                onClick={() => {
                  haptic("selection");
                  onPick(id);
                  close();
                }}
                className={cx("game-tile relative aspect-[372/300] min-w-0 rounded-2xl p-1 pb-6.5 transition-transform", isHere ? "ring-3 ring-[#ff9d3c]" : "active:translate-y-0.5")}
              >
                <span className="relative block size-full overflow-hidden rounded-xl bg-ink/10">
                  {room ? <RoomView home={room} /> : <img src={VIEWS[`../meet/views/${id}.webp`]} alt="" draggable={false} className="size-full object-cover" />}
                  {isNight && !room && <span className="absolute inset-0 bg-[#7484d6] mix-blend-multiply" />}
                </span>
                <span className="absolute inset-x-1 bottom-1 truncate text-center text-[0.9rem] leading-5 font-bold">{venueLabelOf(id, partnerName)}</span>
                <span className="absolute inset-x-0 -top-1 flex justify-center gap-1 px-1 text-[0.7rem] leading-4 font-bold">
                  {isHere && <span className="shrink-0 rounded-full bg-[#ff9d3c] px-1.5 py-0.5 text-[#3b2214] shadow-sm">지금 여기</span>}
                  {id === mateAt && <span className="min-w-0 truncate rounded-full bg-[#ff8fab] px-1.5 py-0.5 text-[#3b1420] shadow-sm">{mateName}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    )}
  </BottomSheet>
);
