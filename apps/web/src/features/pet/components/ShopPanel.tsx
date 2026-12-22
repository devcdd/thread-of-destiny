import { useRef, useState, type ReactNode } from "react";
import { josa } from "@/shared/lib/josa";
import { Button, CheckIcon, cx, Modal, TAP_AREA_Y } from "@/shared/ui/ui";
import { Character } from "./Character";
import { CategoryBar, type ICategory } from "./CategoryBar";
import { Chip, ChipRow } from "./ChipRow";
import { applyHomeItem, FURNITURE_LABELS, furnitureReplacedBy, homeItemsOf, ZONE_LABELS, type IHome, type TFurnitureZone } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { CapIcon, ClaimedIcon, CurtainIcon, FloorIcon, GiftIcon, GlassesIcon, HandIcon, LampIcon, RollerIcon, ShirtIcon, ShortsIcon, TagIcon, VaseIcon } from "./PetIcons";
import { EarnPointsHint } from "./EarnPointsHint";
import { FloatingBar } from "./FloatingBar";
import { Scenery } from "./Scenery";
import { PriceRow } from "./shop/PriceRow";
import { ShopExtras, type IShopExtras } from "./shop/ShopExtras";
import { formatNumber, YarnCount } from "./shop/YarnCount";
import { browseTab, SHOP_TABS, type IShopItem } from "@/features/pet/shop";
import { applyItem, HOME_TABS, isHomeSlot, itemLabelOf, splitItem, wornItemsOf } from "@/features/pet/wardrobe";

const TAB_ICONS: Record<string, (props: { className?: string }) => ReactNode> = {
  모자: CapIcon,
  안경: GlassesIcon,
  상의: ShirtIcon,
  하의: ShortsIcon,
  소품: HandIcon,
  벽지: RollerIcon,
  바닥: FloorIcon,
  커튼: CurtainIcon,
  가구: LampIcon,
  오브제: VaseIcon,
};

/** 이름 변경권과 성별 교환권이 있는 분류 */
const EXTRAS_LABEL = "기타";

/** 산 것을 어떻게 쓰는지. 옷은 입히고 방 물건은 놓는다 */
const buyVerbOf = (items: IShopItem[]) => {
  const homeCount = items.filter(item => isHomeSlot(splitItem(item.id).slot)).length;
  return homeCount === 0 ? "입히기" : homeCount === items.length ? "놓기" : "꾸미기";
};

/** 상점을 열 때 바로 펼칠 분류와 자리 */
export interface IShopStart {
  label: string;
  zone?: TFurnitureZone;
}

/**
 * 의상과 가구 상점. 누른 것은 picks에 담기고 위쪽 방에서 한꺼번에 미리 입어 보거나 놓아 본다.
 * 하단 버튼으로 담은 것을 확인 팝업에 모아 보여 주고, 한 번 더 눌러야 산다.
 * 구매하기는 내가 키우는 상대 캐릭터에, 선물하기는 상대가 키우는 내 캐릭터에 들어간다.
 * 이미 산 것은 다시 사지 못하고, 내 캐릭터의 외형(giftOwned)에 없을 때만 선물하려고 담을 수 있다
 */
export const ShopPanel = ({
  spec,
  home,
  mine,
  partnerName,
  shop,
  owned,
  giftOwned,
  points,
  picks,
  isBusy,
  start,
  onToggle,
  onBuy,
  rename,
  genderSwap,
}: IShopExtras & {
  spec: ICharacterSpec;
  home: IHome;
  /** 상대가 키우는 내 캐릭터와 방. 선물할 것은 여기에 입혀 보여 준다 */
  mine?: { spec: ICharacterSpec; home: IHome };
  partnerName: string;
  shop: IShopItem[];
  owned: Set<string>;
  /** 상대가 키우는 내 캐릭터의 외형에 있는 것. 선물은 여기로 간다 */
  giftOwned: Set<string>;
  points: number;
  picks: string[];
  isBusy: boolean;
  start?: IShopStart;
  onToggle: (id: string) => void;
  /** 담은 것을 사서 입히거나 놓는다. gift면 내 캐릭터의 외형에 넣고 선물로 알린다. 끝나면 true */
  onBuy: (gift: boolean) => Promise<boolean>;
}) => {
  const rootRef = useRef<HTMLElement>(null);
  // 기타에는 이름 변경권과 성별 교환권만 있다. 둘 다 못 쓰는 캐릭터면 탭을 숨긴다.
  const hasExtras = Boolean(rename || genderSwap);
  const categories: ICategory[] = [
    ...SHOP_TABS.map(({ label }) => ({ label, icon: TAB_ICONS[label]!, startsGroup: label === HOME_TABS[0]!.label })),
    ...(hasExtras ? [{ label: EXTRAS_LABEL, icon: TagIcon, startsGroup: true }] : []),
  ];
  const [tabLabel, setTabLabel] = useState(categories.find(({ label }) => label === start?.label)?.label ?? SHOP_TABS[0]!.label);
  const [zoneChoice, setZoneChoice] = useState(start?.zone);
  const [isUnownedOnly, setIsUnownedOnly] = useState(false);
  const tab = SHOP_TABS.find(({ label }) => label === tabLabel);
  const { zones, zone, sections } = tab ? browseTab(shop, tab, owned, { isUnownedOnly, zone: zoneChoice }) : { zones: [], zone: undefined, sections: [] };
  // 확인 팝업을 연 버튼. 구매하기와 선물하기는 사고 입히는 것이 같고 선물하기만 상대에게 알린다.
  const [confirming, setConfirming] = useState<"buy" | "gift" | null>(null);
  // 옷은 입고 있는지, 가구는 방에 놓여 있는지를 같은 "쓰는 중"으로 본다.
  const worn = new Set([...wornItemsOf(spec), ...homeItemsOf(home)]);
  const picked = shop.filter(item => picks.includes(item.id));
  const total = picked.reduce((sum, item) => sum + item.price, 0);
  const canBuy = picked.every(item => !owned.has(item.id));
  const canGift = picked.every(item => !giftOwned.has(item.id));
  const lacks = total - points;
  // 선물은 내 캐릭터에 들어가서 내 캐릭터에 입혀 보여 준다.
  const giftLook = mine ?? { spec, home };

  const buy = async (gift = false) => {
    if (await onBuy(gift)) setConfirming(null);
  };

  // 스크롤은 이 화면을 감싼 PanelScroll이 맡는다. 다른 목록을 펼치면 첫 상품부터 보이게 그 칸을 올린다.
  const scrollToTop = () => rootRef.current?.parentElement?.scrollTo({ top: 0 });
  const changeTab = (label: string) => {
    setTabLabel(label);
    setZoneChoice(undefined);
    scrollToTop();
  };

  return (
    <section ref={rootRef}>
      <CategoryBar label="상점 분류" items={categories} value={tabLabel} onChange={changeTab}>
        {tab && (
          <ChipRow
            label="놓을 자리"
            items={zones.length > 0 ? [{ key: "all" as const, label: "전체" }, ...zones.map(key => ({ key, label: ZONE_LABELS[key] }))] : []}
            value={zone ?? "all"}
            onChange={key => {
              setZoneChoice(key === "all" ? undefined : key);
              scrollToTop();
            }}
            lead={
              <Chip
                isOn={isUnownedOnly}
                onClick={() => {
                  setIsUnownedOnly(!isUnownedOnly);
                  scrollToTop();
                }}
              >
                안 가진 것만
              </Chip>
            }
          />
        )}
      </CategoryBar>
      {!tab && <ShopExtras rename={rename} genderSwap={genderSwap} points={points} isBusy={isBusy} />}
      {tab && sections.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          {isUnownedOnly && <ClaimedIcon className="size-12" />}
          <p className="text-[0.9rem] text-muted">{isUnownedOnly ? "여기 것은 모두 모았어요" : "아직 파는 것이 없어요"}</p>
          {isUnownedOnly && <Button onClick={() => setIsUnownedOnly(false)}>가진 것도 보기</Button>}
        </div>
      )}
      {sections.map(section => (
        <section key={section.zone ?? "all"} aria-label={section.zone && ZONE_LABELS[section.zone]} className="mt-3">
          {section.zone && !zone && (
            <h3 className="mb-1.5 flex items-baseline gap-2 px-0.5 text-[0.85rem] font-bold">
              {ZONE_LABELS[section.zone]}
              {section === sections[0] && <span className="text-[0.75rem] font-normal text-muted">같은 자리에는 하나만 놓여요</span>}
            </h3>
          )}
          <ul className="grid grid-cols-3 gap-2">
            {section.items.map(item => {
              const isPicked = picks.includes(item.id);
              const isOwned = owned.has(item.id);
              const isGiftOnly = isOwned && !giftOwned.has(item.id);
              return (
                <li key={item.id}>
                  {/* 이미 산 것은 다시 사지 못한다. 입히는 것은 외형이나 집 꾸미기에서 하고, 내 캐릭터의 외형에 없으면 선물만 할 수 있다. */}
                  <button
                    type="button"
                    aria-pressed={isPicked}
                    disabled={isOwned && !isGiftOnly}
                    onClick={() => onToggle(item.id)}
                    className={cx(
                      "relative flex w-full flex-col items-center rounded-2xl border bg-paper px-1 pt-1 pb-2 active:scale-95 disabled:pointer-events-none disabled:opacity-45",
                      isPicked ? "border-ink ring-2 ring-ink" : "border-line hover:border-ink/30",
                    )}
                  >
                    <ItemThumb item={item} spec={isGiftOnly ? giftLook.spec : spec} home={isGiftOnly ? giftLook.home : home} />
                    <span className="mt-0.5 text-[0.85rem] font-bold whitespace-nowrap">{itemLabelOf(item.id)}</span>
                    <span className="flex h-5 items-center gap-0.5 text-[0.78rem] text-muted tabular-nums">
                      {isGiftOnly ? (
                        "내 캐릭터용 선물"
                      ) : worn.has(item.id) ? (
                        isHomeSlot(splitItem(item.id).slot) ? "놓여 있음" : "입고 있음"
                      ) : isOwned ? (
                        "갖고 있음"
                      ) : (
                        <YarnCount value={item.price} iconClassName="size-3.5" />
                      )}
                    </span>
                    {isPicked && (
                      <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-ink text-[0.7rem] font-bold text-paper">
                        <CheckIcon className="size-3.5" />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {picked.length > 0 && (
        <FloatingBar>
          {canGift && (
            <Button variant={canBuy ? undefined : "primary"} disabled={isBusy} onClick={() => setConfirming("gift")} className={cx("h-12", canBuy ? "px-5" : "flex-1")}>
              <GiftIcon className="size-6" />
              {canBuy ? "선물하기" : `${picked.length}개 선물하기`}
            </Button>
          )}
          {canBuy && (
            <Button variant="primary" disabled={isBusy} onClick={() => setConfirming("buy")} className="h-12 flex-1">
              {picked.length}개 구매하기
              <YarnCount value={total} className={cx("font-normal", lacks > 0 ? "rounded-full bg-thread px-1.5 text-white" : "opacity-80")} />
            </Button>
          )}
          {!canGift && !canBuy && (
            <Button disabled className="h-12 flex-1">
              선물할 것과 살 것을 따로 골라 주세요
            </Button>
          )}
        </FloatingBar>
      )}

      {confirming && picked.length > 0 && (confirming === "gift" ? canGift : canBuy) && (
        <Modal
          label={confirming === "gift" ? "선물할 목록" : "구매할 목록"}
          title={confirming === "gift" ? `${picked.length}개를 선물할까요?` : `${picked.length}개를 살까요?`}
          onClose={() => !isBusy && setConfirming(null)}
        >
          {confirming === "gift" && (
            <p className="-mt-1 mb-1 text-[0.85rem] break-keep text-muted">
              {partnerName}님이 키우는 내 캐릭터의 외형에 들어가요. {partnerName}님이 나를 꾸밀 때 써요
            </p>
          )}
          <ul className="divide-y divide-line">
            {picked.map(item => (
              <li key={item.id} className="flex items-center gap-3 py-2">
                <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-paper">
                  <ItemThumb item={item} spec={confirming === "gift" ? giftLook.spec : spec} home={confirming === "gift" ? giftLook.home : home} size={44} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{itemLabelOf(item.id)}</span>
                  {confirming === "buy" && <ReplacedNote home={home} id={item.id} />}
                </span>
                <YarnCount value={item.price} />
                <button
                  type="button"
                  aria-label={`${itemLabelOf(item.id)} 빼기`}
                  disabled={isBusy}
                  onClick={() => onToggle(item.id)}
                  className={cx("flex h-8 shrink-0 items-center rounded-full px-3 text-[0.8rem] text-muted hover:bg-paper active:opacity-60", TAP_AREA_Y)}
                >
                  빼기
                </button>
              </li>
            ))}
          </ul>
          <dl className="mt-3 space-y-1 rounded-2xl bg-paper px-4 py-3 text-[0.9rem] tabular-nums">
            <PriceRow label="합계" value={total} isBold />
            <PriceRow label="지금 실타래" value={points} />
            <PriceRow label="사고 남는 실타래" value={points - total} />
          </dl>
          <Button variant="primary" disabled={isBusy || points < total} onClick={() => void buy(confirming === "gift")} className="mt-4 h-12 w-full">
            {points < total
              ? `실타래가 ${formatNumber(total - points)}개 모자라요`
              : isBusy
                ? confirming === "gift"
                  ? "선물하는 중"
                  : "사는 중"
                : `${josa(`${picked.length}개`, "을", "를")} ${confirming === "gift" ? "선물하기" : `사서 ${buyVerbOf(picked)}`}`}
          </Button>
          {points < total && <EarnPointsHint />}
        </Modal>
      )}
    </section>
  );
};

// 온몸을 그리면 안경과 옷의 핏이 작아서 안 보인다. 썸네일 높이가 모두 같게 가로세로 비율은 온몸 그림과 맞춘다.
const THUMB_CROP: Record<string, string> = { glasses: "36 18 128 154", top: "13 8 174 209", bottom: "13 8 174 209" };

export const ItemThumb = ({ item, spec, home, size = 84 }: { item: IShopItem; spec: ICharacterSpec; home: IHome; size?: number }) => {
  const { slot, part } = splitItem(item.id);
  if (!isHomeSlot(slot)) return <Character spec={applyItem(spec, item.id)} label={itemLabelOf(item.id)} size={size} plain crop={THUMB_CROP[slot]} />;
  // 가구는 그 가구만 놓인 자리를 크게, 벽지나 바닥은 지금 방에 바꿔 본 모습으로 보여 준다.
  const preview = slot === "home" ? { ...home, furniture: [part] } : applyHomeItem(home, slot, part);
  return (
    <span className="flex items-center overflow-hidden rounded-xl" style={{ height: Math.round((size * 101) / 84) }}>
      <Scenery home={preview} focus={slot === "home" ? part : undefined} width={Math.round((size * 100) / 84)} className="pointer-events-none" />
    </span>
  );
};

/** 가구를 사면 같은 자리에 놓여 있던 가구가 빠진다고 알린다 */
const ReplacedNote = ({ home, id }: { home: IHome; id: string }) => {
  const { slot, part } = splitItem(id);
  const replaced = slot === "home" ? furnitureReplacedBy(home, part) : undefined;
  return replaced ? <span className="block truncate text-[0.8rem] text-muted">{FURNITURE_LABELS[replaced]} 대신 놓여요</span> : null;
};
