import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import type { IHome } from "@/features/pet/home";
import nightMap from "@/features/pet/meet/map/night.webp";
import dayMap from "@/features/pet/meet/map/day.webp";
import { drawMapHouse } from "@/features/pet/meet/mapHouse";
import { GARDEN, gardenTodoOf, type IGarden } from "@/features/pet/meet/garden";
import { KEEPSAKES } from "@/features/pet/meet/keepsakes";
import { MAP, MAP_HOUSE, MAP_SPOTS } from "@/features/pet/meet/venueMap";
import { VENUE_IDS, venueLabelOf, type IHomes, type TVenueId } from "@/features/pet/meet/venues";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { haptic } from "@/shared/lib/haptics";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { cx } from "@/shared/ui/ui";
import { CharacterFace } from "./Character";
import { HarvestBadge, WaterBadge } from "./GardenIcons";
import { MailBadge } from "./KeepsakeIcons";

const percent = (value: number, whole: number) => `${(value / whole) * 100}%`;
const spotStyle = (id: TVenueId): CSSProperties => ({ left: percent(MAP_SPOTS[id][0], MAP.width), top: percent(MAP_SPOTS[id][1], MAP.height) });

/** 지도 끝에 이만큼 가까우면 다 민 것으로 본다 */
const MORE_PX = 12;

/** 이름표의 오른쪽 위 귀퉁이 */
const BADGE = "absolute bottom-3.5 left-[calc(50%+0.9rem)]";

export interface IMapPerson {
  at: TVenueId;
  name: string;
  spec: ICharacterSpec | undefined;
  color: string;
}

/** 만나기에서 갈 곳을 고르는 지도. 길로 이어진 장소마다 이름표를 누르고, 두 사람이 있는 자리에는 얼굴 핀이 꽂힌다 */
export const VenueSheet = ({
  me,
  mate,
  partnerName,
  homes,
  hasMail,
  garden,
  isNight,
  onPick,
  onClose,
}: {
  me: IMapPerson;
  mate: IMapPerson;
  partnerName: string;
  homes: IHomes;
  /** 동네 우체통에 안 읽은 편지가 있다 */
  hasMail: boolean;
  /** 목장의 텃밭. 거둘 것이 있거나 오늘 아직 물을 안 줬으면 목장에 표시한다 */
  garden: IGarden | undefined;
  isNight: boolean;
  onPick: (id: TVenueId) => void;
  onClose: () => void;
}) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const here = me.at;
  const [more, setMore] = useState({ up: false, down: false });
  const updateMore = () => {
    const { scrollTop, clientHeight, scrollHeight } = frameRef.current!;
    const up = scrollTop > MORE_PX;
    const down = scrollHeight - clientHeight - scrollTop > MORE_PX;
    setMore(prev => (prev.up === up && prev.down === down ? prev : { up, down }));
  };
  // 지도가 화면보다 길어서 지금 있는 곳이 가운데에 오게 연다.
  useLayoutEffect(() => {
    const frame = frameRef.current!;
    frame.scrollTop = (frame.scrollHeight * MAP_SPOTS[here][1]) / MAP.height - frame.clientHeight / 2;
    updateMore();
  }, [here]);
  const looks: readonly (readonly [TVenueId, IHome])[] = [
    ["myHome", homes.mine],
    ["ourRoom", { ...homes.ours.look, furniture: [] }],
    ["partnerHome", homes.partner],
  ];
  return (
    <BottomSheet label="어디로 갈까요" onClose={onClose}>
      {close => (
        <div className="-mx-1 pb-1">
          <h2 className="px-2 pb-2.5 text-[1.05rem] font-bold">어디로 갈까요</h2>
          <div className="map-frame relative mx-auto max-w-120">
            {more.up && <MapMore direction="up" />}
            {more.down && <MapMore direction="down" />}
            {/* 시트에서 제목과 손잡이, 아래 여백을 뺀 높이다. 더 크면 지도와 시트가 따로 밀린다. */}
            <div ref={frameRef} onScroll={updateMore} className="max-h-[min(80dvh-7.5rem-env(safe-area-inset-bottom),44rem)] lying:max-h-[calc(92dvh-7.5rem-env(safe-area-inset-bottom))] overflow-y-auto overscroll-none rounded-[1.1rem]">
              <div className="relative [container-type:inline-size]" style={{ aspectRatio: `${MAP.width} / ${MAP.height}` }}>
                <img src={isNight ? nightMap : dayMap} alt="" draggable={false} className="absolute inset-0 size-full" />
                {looks.map(([id, home], index) => (
                  <MapHouse key={id} id={id} home={home} isNight={isNight} order={index} />
                ))}
                {VENUE_IDS.map(id => {
                  const isHere = id === here;
                  const isMailHere = hasMail && id === KEEPSAKES.letter.venue;
                  const todo = garden && id === GARDEN.venue ? gardenTodoOf(garden) : undefined;
                  return (
                    <button
                      key={id}
                      type="button"
                      {...OWN_SOUND}
                      disabled={isHere}
                      aria-label={[venueLabelOf(id, partnerName), isHere && "지금 여기", id === mate.at && `${mate.name} 있음`, isMailHere && "안 읽은 편지 있음", todo === "harvest" && "텃밭에 거둘 것 있음", todo === "water" && "텃밭에 오늘 물을 아직 안 줌"].filter(Boolean).join(", ")}
                      onClick={() => {
                        haptic("selection");
                        onPick(id);
                        close();
                      }}
                      // 상징물부터 이름표까지가 누르는 자리다. 이웃한 장소와 겹치지 않는 크기로 둔다.
                      className="map-spot absolute flex h-[31cqw] w-[31cqw] -translate-x-1/2 -translate-y-[72%] items-end justify-center"
                      style={spotStyle(id)}
                    >
                      {isHere && <span aria-hidden className="map-ring" />}
                      <span className={cx("game-key relative max-w-full truncate rounded-full px-2.5 py-0.5 text-[0.82rem] font-bold", isHere && "[--key:#ffb65c]")}>{venueLabelOf(id, partnerName)}</span>
                      {isMailHere && <MailBadge className={BADGE} />}
                      {todo === "harvest" && <HarvestBadge plant={garden!.plant} className={BADGE} />}
                      {todo === "water" && <WaterBadge className={BADGE} />}
                    </button>
                  );
                })}
                <MapPin person={mate} dx={here === mate.at ? 6 : 0} />
                <MapPin person={me} dx={here === mate.at ? -6 : 0} isMe />
              </div>
            </div>
          </div>
        </div>
      )}
    </BottomSheet>
  );
};

/** 그쪽으로 지도가 더 있다는 표시. 이름표를 덮지 않게 액자 테두리에 걸치고, 밑에 있는 장소를 누를 수 있게 터치는 받지 않는다 */
const MapMore = ({ direction }: { direction: "up" | "down" }) => (
  <span aria-hidden className={cx("game-key pointer-events-none absolute left-1/2 z-10 flex size-8 -translate-x-1/2 items-center justify-center rounded-full", direction === "up" ? "top-0 -translate-y-1/3" : "bottom-0 translate-y-1/3")}>
    <svg viewBox="0 0 24 24" className={cx("size-5 motion-safe:animate-[map-more_1.4s_ease-in-out_infinite]", direction === "up" && "-scale-y-100")} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9.5l6 6 6-6" />
    </svg>
  </span>
);

/** 꾸민 색으로 칠한 집. 시트가 올라오는 동안 굽느라 끊기지 않게 다 올라온 뒤에 한 채씩 솟는다 */
const MapHouse = ({ id, home, isNight, order }: { id: TVenueId; home: IHome; isNight: boolean; order: number }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const { wall, curtain } = home;
  useLayoutEffect(() => {
    const timer = setTimeout(() => {
      const canvas = ref.current!;
      drawMapHouse(canvas, { wall, curtain }, isNight);
      canvas.dataset.up = "";
    }, 300 + order * 70);
    return () => clearTimeout(timer);
  }, [wall, curtain, isNight, order]);
  return <canvas ref={ref} aria-hidden className="map-house absolute" style={{ ...spotStyle(id), width: percent(MAP_HOUSE.width, MAP.width), aspectRatio: `${MAP_HOUSE.width} / ${MAP_HOUSE.height}` }} />;
};

/** 두 사람이 있는 자리에 꽂는 얼굴 핀. dx는 같은 곳에 있을 때 옆으로 비키는 만큼(%)이다 */
const MapPin = ({ person: { at, name, spec, color }, dx, isMe = false }: { person: IMapPerson; dx: number; isMe?: boolean }) => (
  <span aria-hidden className={cx("map-pin pointer-events-none absolute", isMe && "[animation-delay:-0.7s]")} style={{ ...spotStyle(at), marginLeft: `${dx}%`, "--pin": color } as CSSProperties}>
    <CharacterFace character={spec} label={name} color={color} size={36} />
  </span>
);
