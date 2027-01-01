import { useCallback, useMemo, useState, type ReactNode } from "react";
import { EarnPointsDialog } from "@/features/gifts/components/PointsShortage";
import { useLatestRef } from "@/shared/hooks/useLatestRef";
import { Button } from "@/shared/ui/ui";
import { CategoryBar, type ICategory } from "./CategoryBar";
import { Chip, ChipRow } from "./ChipRow";
import { homeItemsOf, KIND_LABELS, type IHome, type TFurnitureKind } from "@/features/pet/home";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { CapIcon, ClaimedIcon, CurtainIcon, FloorIcon, GlassesIcon, HandIcon, LampIcon, RollerIcon, ShirtIcon, ShortsIcon, TagIcon, VaseIcon } from "./PetIcons";
import { CheckoutModal } from "./shop/CheckoutModal";
import { ItemTile } from "./shop/ItemTile";
import { DoneBar } from "./shop/DoneBar";
import { PickBar } from "./shop/PickBar";
import { ShopExtras, type IShopExtras } from "./shop/ShopExtras";
import { TileSections } from "./shop/TileSections";
import { bottomCoverOf, browseTab, itemsInTab, SHOP_TABS, summarizePicks, type IShopItem } from "@/features/pet/shop";
import { useScrollTopOn } from "@/features/pet/panelScroll";
import { lookOf } from "@/features/pet/room/roomPlan";
import { useNewShopItems } from "@/features/pet/useNewShopItems";
import { HOME_TABS, wornItemsOf } from "@/features/pet/wardrobe";
import { josa } from "@/shared/lib/josa";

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

/** 값이 같으면 먼저 받은 객체를 돌려준다 */
const useStable = <T,>(value: T): T => {
  const key = JSON.stringify(value);
  return useMemo(() => value, [key]);
};

/** 상점을 열 때 바로 펼칠 분류와 종류 */
export interface IShopStart {
  label: string;
  kind?: TFurnitureKind;
}

/**
 * 의상과 가구 상점. 누른 것은 picks에 담기고 위쪽 방에서 한꺼번에 입어 보거나 놓아 본다.
 * 값과 남는 실타래가 적힌 막대(PickBar)에서 바로 사서 입히거나 놓고, 그 자리에서 방으로 보러 간다. 선물은 상대에게 가는 것이라 확인 창을 한 번 거친다.
 * 산 것은 내가 키우는 상대 캐릭터에, 선물은 상대가 키우는 내 캐릭터에 들어간다
 */
export const ShopPanel = ({
  myId,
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
  done,
  onToggle,
  onBuy,
  onSee,
  onOpenLevel,
  rename,
  genderSwap,
}: IShopExtras & {
  myId: string;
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
  /** 방금 입히거나 놓은 것을 두고 하는 말. 다음 것을 담으면 사라진다 */
  done?: string;
  onToggle: (id: string) => void;
  /** 담은 것을 사서 입히거나 놓는다. gift면 내 캐릭터의 외형에 넣고 선물로 알린다. 끝나면 true */
  onBuy: (gift: boolean) => Promise<boolean>;
  /** 산 것을 입은 모습을 넓은 방에서 보러 간다 */
  onSee: () => void;
  onOpenLevel: () => void;
}) => {
  // PetGame이 1초마다 다시 그려지면서 같은 값도 새 객체로 넘긴다. 상품 칸까지 매번 다시 그려지지 않게 바뀐 것만 새로 넘긴다.
  const thumbSpec = useStable(spec);
  // 상품 그림에는 놓여 있는 가구가 안 나와서, 가구를 놓을 때 칸이 다시 그려지지 않게 뺀다.
  const thumbHome = useStable({ ...lookOf(home), furniture: [] });
  const toggleRef = useLatestRef(onToggle);
  const toggle = useCallback((id: string) => toggleRef.current(id), []);
  const [tabLabel, setTabLabel] = useState((SHOP_TABS.find(({ label }) => label === start?.label) ?? SHOP_TABS[0]!).label);
  const [kindChoice, setKindChoice] = useState(start?.kind);
  const [isUnownedOnly, setIsUnownedOnly] = useState(false);
  const tab = SHOP_TABS.find(({ label }) => label === tabLabel);
  // 사자마자 그 칸이 뒤로 가면 방금 누른 것을 놓쳐서, 분류를 펼칠 때 가지고 있던 것만 뒤로 보낸다.
  const ownedBefore = useMemo(() => owned, [tabLabel]);
  const { kinds, kind, sections } = tab
    ? browseTab(shop, tab, owned, { isUnownedOnly: isUnownedOnly && !!tab.kinds, kind: kindChoice, last: ownedBefore })
    : { kinds: [], kind: undefined, sections: [] };
  const { newIds, markSeen } = useNewShopItems(myId, shop, tab);
  const categories: ICategory[] = [
    ...SHOP_TABS.map(each => ({
      label: each.label,
      icon: TAB_ICONS[each.label]!,
      hasNew: itemsInTab(shop, each).some(({ id }) => newIds.has(id)),
      startsGroup: each.label === HOME_TABS[0]!.label,
    })),
    // 기타에는 이름 변경권과 성별 교환권만 있다. 둘 다 못 쓰는 캐릭터면 탭을 숨긴다.
    ...(rename || genderSwap ? [{ label: EXTRAS_LABEL, icon: TagIcon, startsGroup: true }] : []),
  ];
  const inUse = new Set([...wornItemsOf(spec), ...homeItemsOf(home)]);
  const summary = summarizePicks(shop, picks, { owned, inUse, giftOwned, points });
  const bottomCover = bottomCoverOf(spec, picks);
  const [confirming, setConfirming] = useState<"use" | "gift">();
  const [isEarning, setIsEarning] = useState(false);
  // 확인 창에서 모두 빼면 닫은 것으로 둔다. 그대로 두면 다음에 하나만 담아도 창이 다시 열린다.
  if (confirming && !(confirming === "gift" ? summary.canGift : summary.items.length > 0)) setConfirming(undefined);
  // 선물은 내 캐릭터에 들어가서 내 캐릭터에 입혀 보여 준다.
  const confirmLook = (confirming === "gift" && mine) || { spec, home };

  const listKey = `${tabLabel} ${kind ?? ""} ${isUnownedOnly}`;
  const rootRef = useScrollTopOn<HTMLElement>(listKey);
  const changeTab = (label: string) => {
    if (label !== tabLabel) markSeen();
    setTabLabel(label);
    setKindChoice(undefined);
  };

  return (
    <section ref={rootRef}>
      <CategoryBar label="상점 분류" items={categories} value={tabLabel} onChange={changeTab}>
        {/* 종류가 없는 분류는 안 가진 것이 앞에 모여 있어서 칩 줄을 두지 않고 그만큼 목록을 더 보여 준다. */}
        {tab && kinds.length > 0 && (
          <ChipRow
            key={tabLabel}
            label="종류"
            items={[{ key: "all" as const, label: "전체" }, ...kinds.map(key => ({ key, label: KIND_LABELS[key] }))]}
            value={kind ?? "all"}
            onChange={key => setKindChoice(key === "all" ? undefined : key)}
            lead={
              <Chip isOn={isUnownedOnly} onClick={() => setIsUnownedOnly(!isUnownedOnly)}>
                안 가진 것만
              </Chip>
            }
          />
        )}
      </CategoryBar>
      {!tab && <ShopExtras rename={rename} genderSwap={genderSwap} points={points} isBusy={isBusy} onOpenLevel={onOpenLevel} />}
      {tab && sections.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          {isUnownedOnly && <ClaimedIcon className="size-12" />}
          <p className="text-[0.9rem] text-muted">{isUnownedOnly ? "여기 것은 모두 모았어요" : "아직 파는 것이 없어요"}</p>
          {isUnownedOnly && <Button onClick={() => setIsUnownedOnly(false)}>가진 것도 보기</Button>}
        </div>
      )}
      {bottomCover && tab?.slots.includes("bottom") && (
        <p className="px-0.5 pt-3 text-[0.8rem] break-keep text-muted">{josa(bottomCover, "이", "가")} 하의를 덮고 있어요. 상의를 바꾸면 보여요</p>
      )}
      <TileSections key={listKey} sections={sections} hasTitles={!kind}>
        {item => (
          <ItemTile
            key={item.id}
            item={item}
            spec={thumbSpec}
            home={thumbHome}
            isOwned={owned.has(item.id)}
            isInUse={inUse.has(item.id)}
            isNew={newIds.has(item.id)}
            isPicked={picks.includes(item.id)}
            onToggle={toggle}
          />
        )}
      </TileSections>

      {summary.items.length > 0 && (
        <PickBar
          summary={summary}
          spec={thumbSpec}
          home={thumbHome}
          points={points}
          isBusy={isBusy}
          onUse={() => void onBuy(false)}
          onShort={() => setIsEarning(true)}
          onGift={() => setConfirming("gift")}
          onOpenList={() => setConfirming(!summary.useLabel && summary.canGift ? "gift" : "use")}
        />
      )}
      {done && summary.items.length === 0 && <DoneBar text={done} points={points} onSee={onSee} />}
      {isEarning && <EarnPointsDialog onClose={() => setIsEarning(false)} onOpenLevel={onOpenLevel} />}
      {confirming && (
        <CheckoutModal
          isGift={confirming === "gift"}
          summary={summary}
          spec={confirmLook.spec}
          home={confirmLook.home}
          bottomCover={bottomCover}
          partnerName={partnerName}
          points={points}
          isBusy={isBusy}
          onToggle={onToggle}
          onConfirm={() => void onBuy(confirming === "gift").then(done => done && setConfirming(undefined))}
          onOpenLevel={onOpenLevel}
          onClose={() => setConfirming(undefined)}
        />
      )}
    </section>
  );
};
