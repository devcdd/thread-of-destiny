import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { IFoodItem } from "../../api";
import { formatEatenDay } from "../../foods";
import type { IKakaoMap, IKakaoMaps } from "../../kakaoMap";
import type { TNudge } from "../../mapPairs";
import { navigate } from "../../router";
import { LinkedNote } from "../LinkedNote";
import { BucketIcon } from "../decide/BucketIcon";
import { FoodMark } from "../mapMarkers";
import { Button, CloseIcon } from "../ui";
import { FoodBookIcon } from "./FoodBookIcon";

/** 장소가 붙은 음식만 지도에 띄운다 */
export type TPlacedFood = IFoodItem & { place: NonNullable<IFoodItem["place"]> };

export const isPlacedFood = (food: IFoodItem): food is TPlacedFood => food.place !== null;

/** 카카오 JavaScript 지도 위의 먹도감 음식. 누르면 카드를 띄우거나 닫는다 */
export const FoodMarker = ({
  maps,
  map,
  food,
  isSelected,
  nudge,
  onPress,
}: {
  maps: IKakaoMaps;
  map: IKakaoMap;
  food: TPlacedFood;
  isSelected: boolean;
  /** 같은 자리의 깃발과 묶였을 때 비켜 놓는 거리(px) */
  nudge: TNudge | undefined;
  onPress: (food: TPlacedFood) => void;
}) => {
  const [holder] = useState(() => document.createElement("div"));
  const { lat, lng } = food.place;
  useEffect(() => {
    // 깃발과 같은 높이에 두고, 고른 것만 다른 표시에 가리지 않게 올린다.
    const overlay = new maps.CustomOverlay({ map, position: new maps.LatLng(lat, lng), content: holder, xAnchor: 0.5, yAnchor: 0.5, zIndex: isSelected ? 1 : 0, clickable: true });
    return () => overlay.setMap(null);
  }, [maps, map, holder, lat, lng, isSelected]);
  return createPortal(
    <button
      type="button"
      aria-label={`먹도감 ${food.name}`}
      aria-pressed={isSelected}
      onClick={() => onPress(food)}
      className="block active:opacity-60"
      style={nudge && { transform: `translate(${nudge.x}px, ${nudge.y}px)` }}
    >
      <FoodMark name={food.name} isEaten={food.eatenOn !== null} isSelected={isSelected} />
    </button>,
    holder,
  );
};

/** 지도에서 먹도감 음식을 누르면 아래쪽에 뜨는 카드. 수정하기로 먹도감의 고치기 창을 지도 위에 띄운다 */
export const FoodPlaceCard = ({ food, today, onEdit, onClose }: { food: TPlacedFood; today: string; onEdit: (food: TPlacedFood) => void; onClose: () => void }) => (
  <section
    data-map-block
    aria-label={`먹도감 ${food.name}`}
    className="absolute right-3 bottom-[4.25rem] z-10 w-[min(19rem,calc(100%-1.5rem))] rounded-2xl bg-card p-3 text-ink shadow-[0_4px_16px_rgb(0_0_0/0.25)]"
  >
    <div className="flex items-start gap-2.5">
      {food.photo ? (
        <img src={food.photo.thumbUrl} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
      ) : (
        // 아이콘 선이 검정이라 어두운 테마의 카드 위에서도 보이게 밝은 바탕을 깐다.
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#fff6ec]">
          <FoodBookIcon className="size-9" />
        </span>
      )}
      <span className="min-w-0 flex-1 pt-0.5 leading-tight">
        <span className="block truncate font-bold">{food.name}</span>
        <span className="mt-0.5 block truncate text-[0.8rem] text-muted">{food.place.label}</span>
        <span className="mt-0.5 block text-[0.8rem] text-muted">{food.eatenOn ? `${formatEatenDay(food.eatenOn, today)}에 같이 먹음` : "아직 못 먹음"}</span>
        {/* 줄바꿈이 있는 메모도 truncate가 줄을 이어 붙여 한 줄로 줄인다. */}
        {food.memo && <span className="mt-0.5 block truncate text-[0.8rem]">{food.memo}</span>}
      </span>
      <button type="button" aria-label="닫기" onClick={onClose} className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-muted active:opacity-60">
        <CloseIcon />
      </button>
    </div>
    {food.bucket && <LinkedNote icon={<BucketIcon className="size-[1.15rem]" />} kind="버킷리스트" name={food.bucket.title} className="mt-2.5" onOpen={() => navigate("/decide/bucket")} />}
    <div className="mt-3 flex justify-end">
      <Button size="sm" onClick={() => onEdit(food)}>
        수정하기
      </Button>
    </div>
  </section>
);
