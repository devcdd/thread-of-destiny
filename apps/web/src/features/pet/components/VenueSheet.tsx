import type { ReactNode } from "react";
import { SIGN_ICONS } from "@/features/pet/meet/venueArt";
import { VENUE_IDS, venueLabelOf, type TOutdoorId, type TVenueId } from "@/features/pet/meet/venues";
import { haptic } from "@/shared/lib/haptics";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { cx } from "@/shared/ui/ui";

const HOUSE = "M-18 -112 v-18 l14 -13 l14 13 v18 Z";
const ROOF = "M-23 -128 l19 -18 l19 18";

const HOME_ICONS: Record<Exclude<TVenueId, TOutdoorId>, ReactNode> = {
  myHome: (
    <>
      <path d={HOUSE} fill="#fff6ec" />
      <path d={ROOF} stroke="#e8695a" strokeWidth={3.4} />
      <path d="M-8 -112 v-11 h8 v11" fill="#f6cf5f" strokeWidth={2} />
    </>
  ),
  partnerHome: (
    <>
      <path d={HOUSE} fill="#fff6ec" />
      <path d={ROOF} stroke="#f39ab3" strokeWidth={3.4} />
      <path d="M-4 -115 c-5 -3 -7 -6 -7 -9 c0 -2.4 1.8 -3.6 3.6 -3.6 c1.6 0 2.8 1 3.4 2.2 c0.6 -1.2 1.8 -2.2 3.4 -2.2 c1.8 0 3.6 1.2 3.6 3.6 c0 3 -2 6 -7 9 Z" fill="#e8695a" strokeWidth={1.8} />
    </>
  ),
  ourRoom: (
    <>
      <path d="M-20 -124 c0 -12 32 -12 32 0 v8 h-32 Z" fill="#f7b2c4" />
      <path d="M-26 -122 c0 -4 7 -4 7 0 v5 h30 v-5 c0 -4 7 -4 7 0 v13 h-44 Z" fill="#fbd0da" />
      <path d="M-20 -109 v4 M12 -109 v4 M-4 -117 v-14" strokeWidth={2.2} />
      <path d="M-4 -138 c-4 -2.6 -6 -5 -6 -7.4 c0 -2 1.4 -3 3 -3 c1.3 0 2.4 0.8 3 1.9 c0.6 -1.1 1.7 -1.9 3 -1.9 c1.6 0 3 1 3 3 c0 2.4 -2 4.8 -6 7.4 Z" fill="#e8695a" strokeWidth={1.8} />
    </>
  ),
};

const VenueIcon = ({ id }: { id: TVenueId }) => (
  <svg viewBox="-31 -154 54 54" className="h-11 w-11" fill="none" stroke="#2d2b28" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {id === "myHome" || id === "partnerHome" || id === "ourRoom" ? HOME_ICONS[id] : SIGN_ICONS[id]}
  </svg>
);

/** 만나기에서 갈 곳을 고르는 시트. mateAt은 상대 캐릭터가 있는 장소고, 상대 이름을 그 칸에 붙인다 */
export const VenueSheet = ({
  here,
  mateAt,
  mateName,
  partnerName,
  onPick,
  onClose,
}: {
  here: TVenueId;
  mateAt: TVenueId;
  mateName: string;
  partnerName: string;
  onPick: (id: TVenueId) => void;
  onClose: () => void;
}) => (
  <BottomSheet label="어디로 갈까요" onClose={onClose}>
    {close => (
      <div className="px-4 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <h2 className="px-1 pb-2 text-[1.05rem] font-bold">어디로 갈까요</h2>
        <div className="grid max-h-[64dvh] grid-cols-3 gap-2 overflow-y-auto overscroll-contain">
          {VENUE_IDS.map(id => {
            const isHere = id === here;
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
                className={cx("flex min-w-0 flex-col items-center rounded-2xl px-1 pt-2 pb-1.5", isHere ? "bg-ink/10" : "bg-ink/[0.04] active:bg-ink/10")}
              >
                <VenueIcon id={id} />
                <span className="mt-0.5 w-full truncate text-center text-[0.9rem] font-bold">{venueLabelOf(id, partnerName)}</span>
                <span className="flex h-5 max-w-full items-center gap-1 text-[0.7rem]">
                  {id === mateAt && <span className="min-w-0 truncate rounded-full bg-[#ffe1e8] px-1.5 font-bold text-[#2d2b28]">{mateName}</span>}
                  {isHere && <span className="shrink-0 text-muted">지금 여기</span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    )}
  </BottomSheet>
);
