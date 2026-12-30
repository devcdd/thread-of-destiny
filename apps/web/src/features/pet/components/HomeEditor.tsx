import { useState, type CSSProperties } from "react";
import { Button, ChevronIcon, cx } from "@/shared/ui/ui";
import {
  applyHomeItem,
  CURTAINS,
  FLOORS,
  FURNITURE_LABELS,
  FURNITURE_TAB_ZONES,
  FURNITURE_ZONES,
  HOME_LABELS,
  OBJET_TAB_ZONES,
  PATTERNS,
  WALLS,
  ZONE_LABELS,
  type IHome,
  type TFurnitureZone,
  type THomeSlot,
} from "@/features/pet/home";
import { useScrollTopOn } from "@/features/pet/panelScroll";
import { HOME_TABS, isHomeSlot, itemId, splitItem, tabLabelOf } from "@/features/pet/wardrobe";
import { CategoryBar, type ICategory } from "./CategoryBar";
import { ChipRow } from "./ChipRow";
import { HomeItemArt } from "./HomeItemArt";
import { CurtainIcon, FloorIcon, LampIcon, RollerIcon, RoomIcon, VaseIcon } from "./PetIcons";
import { LazyArt, PickTile, ShopTile } from "./PickTile";
import type { IShopStart } from "./ShopPanel";

interface IField {
  slot: THomeSlot;
  label: string;
  /** 가구와 오브제는 놓는 자리별로 묶는다 */
  zone?: TFurnitureZone;
}

interface IHomeCategory extends ICategory {
  fields: IField[];
}

const TAB_ICONS: Record<string, ICategory["icon"]> = { 벽지: RollerIcon, 바닥: FloorIcon, 커튼: CurtainIcon, 가구: LampIcon, 오브제: VaseIcon };
const SLOT_LABELS: Record<THomeSlot, string> = { wall: "벽지 색", pattern: "벽지 무늬", floor: "바닥", curtain: "커튼", home: "가구" };

const NOW: IHomeCategory = { label: "지금", icon: RoomIcon, fields: [] };
// 점선 칸이 상점의 같은 분류를 열 수 있게 분류 이름과 순서를 상점과 같이 쓴다.
const TABS: IHomeCategory[] = [
  NOW,
  ...HOME_TABS.map(({ label, slots, zones }) => ({
    label,
    icon: TAB_ICONS[label] ?? RoomIcon,
    fields: zones ? zones.map(zone => ({ slot: "home" as const, label: ZONE_LABELS[zone], zone })) : slots.filter(isHomeSlot).map(slot => ({ slot, label: SLOT_LABELS[slot] })),
  })),
];
const tabOf = (label?: string) => TABS.find(tab => tab.label === label) ?? NOW;

/** 분류를 바꾸자마자 그릴 칸 수. 방 그림은 칸마다 무거워서 처음에 보이는 만큼만 그린다 */
const EAGER_TILES = 12;

const placedIn = (home: IHome, zone: TFurnitureZone) => home.furniture.find(name => FURNITURE_ZONES[name] === zone);
const isUsed = (home: IHome, slot: THomeSlot, part: string) => (slot === "home" ? home.furniture.includes(part) : home[slot] === part);
const without = (home: IHome, name: string): IHome => ({ ...home, furniture: home.furniture.filter(other => other !== name) });

/**
 * 집 꾸미기 고르개. 미리 보기는 화면 위쪽 방이 맡고, 저장은 부르는 쪽이 한다.
 * canUse가 false인 상품은 아직 사지 않은 것이라 빼고, 그 자리에서 상점으로 보낸다
 */
export const HomeEditor = ({
  home,
  onChange,
  canUse,
  gifted,
  openShop,
  onOurRoom,
}: {
  home: IHome;
  onChange: (home: IHome) => void;
  canUse: (id: string) => boolean;
  /** 꾸미러 온 받은 선물의 상품 id. 처음에 그 분류와 자리를 펼치고 칸에 표시한다 */
  gifted: string[];
  /** 상점의 같은 분류와 자리를 연다. 상점이 없는 예전 서버면 넘기지 않는다 */
  openShop?: (start: IShopStart) => void;
  /** 만나기의 우리 방으로 간다 */
  onOurRoom: () => void;
}) => {
  const firstGift = gifted.find(id => tabLabelOf(id, HOME_TABS));
  const [tab, setTab] = useState(() => tabOf(firstGift && tabLabelOf(firstGift, HOME_TABS)));
  const [zone, setZone] = useState<TFurnitureZone | "all">(() => (firstGift ? FURNITURE_ZONES[splitItem(firstGift).part] : undefined) ?? "all");
  const bodyRef = useScrollTopOn(`${tab.label} ${zone}`);
  const goTo = (label: string) => {
    setTab(tabOf(label));
    setZone("all");
  };

  const zones = tab.fields.flatMap(field => (field.zone ? [{ key: field.zone, label: field.label }] : []));
  const fields = tab.fields
    .filter(field => zone === "all" || field.zone === zone)
    .map(field => ({
      ...field,
      parts: Object.keys(HOME_LABELS[field.slot]).filter(part => canUse(itemId(field.slot, part)) && (!field.zone || FURNITURE_ZONES[part] === field.zone)),
    }));
  const eager = new Set(fields.flatMap(({ slot, parts }) => parts.map(part => itemId(slot, part))).slice(0, EAGER_TILES));

  return (
    <>
      <CategoryBar label="집 꾸미기 분류" items={TABS} value={tab.label} onChange={goTo}>
        {zones.length > 0 && <ChipRow<TFurnitureZone | "all"> key={tab.label} label={`${tab.label} 자리`} items={[{ key: "all", label: "전체" }, ...zones]} value={zone} onChange={setZone} />}
      </CategoryBar>
      <div key={`${tab.label} ${zone}`} ref={bodyRef} className="min-h-56 space-y-4 pt-3">
        {tab === NOW && <NowPanel home={home} onRemove={name => onChange(without(home, name))} onGo={goTo} onOurRoom={onOurRoom} />}
        {zones.length > 0 && <p className="px-0.5 text-[0.8rem] break-keep text-muted">자리마다 하나씩 놓여요. 놓은 것을 다시 누르면 치워져요</p>}
        {fields.map(({ slot, label, zone: fieldZone, parts }) => {
          const used = fieldZone ? placedIn(home, fieldZone) : parts.find(part => isUsed(home, slot, part));
          return (
            <div key={fieldZone ?? slot} role="group" aria-label={label}>
              {tab.fields.length > 1 && (
                <p className="mb-1.5 flex items-baseline gap-1.5 px-0.5">
                  <span className="text-[0.85rem] font-bold">{label}</span>
                  <span className="min-w-0 truncate text-[0.75rem] text-muted">{used ? HOME_LABELS[slot][used] : "비어 있음"}</span>
                </p>
              )}
              {parts.length > 0 && (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {parts.map(part => {
                    const isOn = isUsed(home, slot, part);
                    const id = itemId(slot, part);
                    return (
                      <PickTile
                        key={part}
                        label={HOME_LABELS[slot][part]!}
                        isOn={isOn}
                        isGifted={gifted.includes(id)}
                        onClick={() => onChange(slot === "home" && isOn ? without(home, part) : applyHomeItem(home, slot, part))}
                      >
                        <RoomPicture isEager={eager.has(id)} home={home} slot={slot} part={part} />
                        <span className={cx("w-full truncate px-1 py-1 text-center text-[0.75rem]", isOn && "font-bold")}>{HOME_LABELS[slot][part]}</span>
                      </PickTile>
                    );
                  })}
                  {openShop && <ShopTile label={label} verb="더 보기" onClick={() => openShop({ label: tab.label, zone: fieldZone })} />}
                </div>
              )}
              {parts.length === 0 && openShop && <ShopTile label={label} verb="고르기" isWide onClick={() => openShop({ label: tab.label, zone: fieldZone })} />}
            </div>
          );
        })}
      </div>
    </>
  );
};

/** 지금 방에 쓰는 것을 모은 첫 분류. 벽지, 바닥, 커튼은 누르면 그 분류로 가고, 놓은 것은 누르면 치워진다 */
const NowPanel = ({ home, onRemove, onGo, onOurRoom }: { home: IHome; onRemove: (name: string) => void; onGo: (label: string) => void; onOurRoom: () => void }) => {
  const surfaces: { tab: string; slot: THomeSlot; part: string; name: string }[] = [
    { tab: "벽지", slot: "pattern", part: home.pattern, name: home.pattern === "none" ? WALLS[home.wall].label : `${WALLS[home.wall].label}, ${PATTERNS[home.pattern]}` },
    { tab: "바닥", slot: "floor", part: home.floor, name: FLOORS[home.floor].label },
    { tab: "커튼", slot: "curtain", part: home.curtain, name: CURTAINS[home.curtain].label },
  ];
  const placed = [...FURNITURE_TAB_ZONES, ...OBJET_TAB_ZONES].flatMap(zone => {
    const name = placedIn(home, zone);
    return name ? [{ zone, name }] : [];
  });
  return (
    <>
      <button type="button" onClick={onOurRoom} className="game-tile flex w-full items-center gap-3 rounded-2xl py-2 pr-3 pl-2.5 text-left transition-[translate] active:translate-y-0.5">
        <span className="game-plate flex size-11 shrink-0 items-center justify-center" style={{ "--plate": "#a8ddd0" } as CSSProperties}>
          <RoomIcon className="size-8" />
        </span>
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block text-[0.9rem] font-bold">우리 방 꾸미러 가기</span>
          <span className="block truncate text-[0.75rem] text-muted">둘이 함께 쓰는 방에 가구를 끌어다 놓아요</span>
        </span>
        <ChevronIcon direction="right" />
      </button>
      <div role="group" aria-label="벽지, 바닥, 커튼">
        <Title text="벽지, 바닥, 커튼" hint="누르면 바꾸러 가요" />
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {surfaces.map(({ tab, slot, part, name }) => (
            <PickTile key={tab} label={`${tab} 바꾸기, 지금은 ${name}`} corner={<ChevronIcon direction="right" />} onClick={() => onGo(tab)}>
              <RoomPicture isEager home={home} slot={slot} part={part} />
              <Caption place={tab} name={name} />
            </PickTile>
          ))}
        </div>
      </div>
      <div role="group" aria-label="놓은 가구와 오브제">
        <Title text="놓은 가구와 오브제" hint={placed.length > 0 ? "누르면 치워져요" : "아직 없어요"} />
        {placed.length > 0 ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {placed.map(({ zone, name }, index) => (
              <PickTile key={name} label={`${ZONE_LABELS[zone]}, ${FURNITURE_LABELS[name]} 치우기`} corner={<RemoveIcon />} onClick={() => onRemove(name)}>
                <RoomPicture isEager={index < EAGER_TILES} home={home} slot="home" part={name} />
                <Caption place={ZONE_LABELS[zone]} name={FURNITURE_LABELS[name]!} />
              </PickTile>
            ))}
          </div>
        ) : (
          <div className="flex gap-2">
            <Button onClick={() => onGo("가구")} className="flex-1">
              가구 놓기
            </Button>
            <Button onClick={() => onGo("오브제")} className="flex-1">
              오브제 놓기
            </Button>
          </div>
        )}
      </div>
    </>
  );
};

const Title = ({ text, hint }: { text: string; hint: string }) => (
  <p className="mb-1.5 flex items-baseline gap-1.5 px-0.5">
    <span className="text-[0.85rem] font-bold">{text}</span>
    <span className="text-[0.75rem] text-muted">{hint}</span>
  </p>
);

const Caption = ({ place, name }: { place: string; name: string }) => (
  <span className="flex flex-col px-1 py-1 text-center leading-tight">
    <span className="truncate text-[0.7rem] text-muted">{place}</span>
    <span className="truncate text-[0.75rem] font-bold">{name}</span>
  </span>
);

const RemoveIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="size-3" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

const RoomPicture = ({ isEager, home, slot, part }: { isEager: boolean; home: IHome; slot: THomeSlot; part: string }) => (
  <LazyArt isEager={isEager} className="aspect-[12/11]">
    <HomeItemArt home={home} slot={slot} part={part} />
  </LazyArt>
);
