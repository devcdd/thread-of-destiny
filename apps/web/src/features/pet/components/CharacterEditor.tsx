import { memo, useState } from "react";
import { Button } from "@/shared/ui/ui";
import { lookViewOf, pressTile, rememberWorn, type ILookColor, type ILookGroup, type TLastWorn, type TLookTab } from "@/features/pet/lookTabs";
import { useScrollToPicked } from "@/features/pet/panelScroll";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { isSameLook, itemId, tabLabelOf, WEAR_TABS, type TSlot } from "@/features/pet/wardrobe";
import { CategoryBar, type ICategory } from "./CategoryBar";
import { Character } from "./Character";
import { CapIcon, FaceIcon, GlassesIcon, HairIcon, HandIcon, LockIcon, ShirtIcon, ShoesIcon, ShortsIcon } from "./PetIcons";
import { LazyArt, PickTile, ShopTile } from "./PickTile";
import type { IShopStart } from "./ShopPanel";
import { WornRow } from "./WornRow";

const TABS: (ICategory & { label: TLookTab })[] = [
  { label: "머리", icon: HairIcon },
  { label: "얼굴", icon: FaceIcon },
  { label: "모자", icon: CapIcon },
  { label: "안경", icon: GlassesIcon },
  { label: "상의", icon: ShirtIcon },
  { label: "하의", icon: ShortsIcon },
  { label: "신발", icon: ShoesIcon },
  { label: "소품", icon: HandIcon },
];
const tabOf = (label?: string) => TABS.find(tab => tab.label === label) ?? TABS[0]!;

/** 이 칸의 옷을 파는 상점 분류. 머리나 얼굴처럼 팔지 않는 것은 undefined다 */
const shopLabelOf = (slot?: TSlot) => WEAR_TABS.find(({ slots }) => slot && slots.includes(slot))?.label;

/** 고른 것의 이름과 색 줄을 두지 않는 분류. 고를 색이 없거나 색이 곧 칸이다 */
const TABS_WITHOUT_ROW = new Set<TLookTab>(["얼굴", "신발"]);

/** 분류를 바꾸자마자 그릴 칸 수. 넓은 화면(6열)에서 처음 보이는 네 줄이다 */
const EAGER_TILES = 24;

/**
 * 외형 고르개. 미리 보기는 화면 위쪽 캐릭터가 맡고, 저장은 부르는 쪽이 한다.
 * canWear가 false인 상점 옷은 목록에서 뺀다. 잠긴 색은 눌러서 먼저 입혀 보고, 여는 값은 저장할 때 낸다
 */
export const CharacterEditor = ({
  spec,
  onChange,
  canWear,
  gifted,
  openShop,
  hasBackHair = true,
}: {
  spec: ICharacterSpec;
  onChange: (spec: ICharacterSpec) => void;
  canWear: (id: string) => boolean;
  /** 꾸미러 온 받은 선물의 상품 id. 처음에 그 분류를 펼치고 칸에 표시한다 */
  gifted: string[];
  /** 상점의 같은 분류를 연다. 상점이 없는 예전 서버면 넘기지 않는다 */
  openShop?: (start: IShopStart) => void;
  /** false면 뒷머리를 숨긴다. 남자 캐릭터는 뒷머리가 없다 */
  hasBackHair?: boolean;
}) => {
  const [tab, setTab] = useState(() => tabOf(gifted.map(id => tabLabelOf(id, WEAR_TABS)).find(label => label !== undefined)));
  const [last, setLast] = useState<TLastWorn>({});
  const bodyRef = useScrollToPicked(tab.label);
  const view = lookViewOf(tab.label, spec, { hasBackHair, last });

  const wear = (next: ICharacterSpec) => {
    setLast(prev => rememberWorn(prev, spec));
    onChange(next);
  };
  const isLocked = ({ slot }: ILookColor, name: string) => slot !== undefined && !canWear(itemId(slot, name));

  return (
    <>
      <CategoryBar label="외형 분류" items={TABS} value={tab.label} onChange={label => setTab(tabOf(label))}>
        {!view.blocked && !TABS_WITHOUT_ROW.has(tab.label) && (
          <WornRow name={view.name} colors={view.colors} isLocked={isLocked} onPick={(color, name) => wear(color.wear(name))} />
        )}
      </CategoryBar>
      <div key={tab.label} ref={bodyRef} className="min-h-56 space-y-4 pt-3">
        {view.blocked && (
          <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
            <p className="text-[0.9rem] text-balance break-keep text-muted">{view.blocked}</p>
            <Button onClick={() => setTab(tabOf("상의"))}>상의 바꾸기</Button>
          </div>
        )}
        {view.groups.map((group, index) => (
          <LookGroup
            key={group.label}
            group={group}
            hasTitle={view.groups.length > 1}
            eagerCount={index === 0 ? EAGER_TILES : EAGER_TILES - Object.keys(view.groups[0]!.items).length}
            canWear={canWear}
            gifted={gifted}
            isLocked={name => group.color !== undefined && isLocked(group.color, name)}
            onPick={name => wear(pressTile(group, name))}
            openShop={openShop}
          />
        ))}
      </div>
    </>
  );
};

/** 묶음 하나의 그림 칸. 상점에서 파는 묶음이면 끝에 상점으로 가는 칸을 둔다 */
const LookGroup = ({
  group,
  hasTitle,
  eagerCount,
  canWear,
  gifted,
  isLocked,
  onPick,
  openShop,
}: {
  group: ILookGroup;
  hasTitle: boolean;
  /** 기다리지 않고 바로 그릴 칸 수 */
  eagerCount: number;
  canWear: (id: string) => boolean;
  gifted: string[];
  isLocked: (name: string) => boolean;
  onPick: (name: string) => void;
  openShop?: (start: IShopStart) => void;
}) => {
  const shopLabel = shopLabelOf(group.slot);
  const names = Object.keys(group.items).filter(name => !group.slot || canWear(itemId(group.slot, name)));
  return (
    <div role="group" aria-label={group.label}>
      {hasTitle && (
        <p aria-hidden className="mb-1.5 px-0.5 text-[0.8rem] text-muted">
          {group.label}
        </p>
      )}
      <div className="grid grid-cols-4 items-start gap-2 sm:grid-cols-6">
        {names.map((name, index) => {
          const locked = isLocked(name);
          return (
            <PickTile
              key={name}
              label={locked ? `${group.items[name]}, 실타래로 열어야 해요` : group.items[name]!}
              isOn={name === group.value}
              isGifted={group.slot !== undefined && gifted.includes(itemId(group.slot, name))}
              corner={locked && <LockIcon className="size-3.5" />}
              onClick={() => onPick(name)}
            >
              <LazyArt isEager={index < eagerCount} className="aspect-square">
                <LookArt spec={group.previewOf(name)} crop={group.cropOf(name)} />
              </LazyArt>
            </PickTile>
          );
        })}
        {shopLabel && openShop && <ShopTile label={group.label} verb="더 보기" onClick={() => openShop({ label: shopLabel })} />}
      </div>
    </div>
  );
};

// 연인 키우기 화면은 1초마다 다시 그려진다. 모습이 그대로인 칸까지 SVG를 새로 만들지 않게 모습이 바뀐 칸만 그린다.
const LookArt = memo(
  ({ spec, crop }: { spec: ICharacterSpec; crop: string }) => <Character spec={spec} label="" plain isFill crop={crop} className="size-full" />,
  (prev, next) => prev.crop === next.crop && isSameLook(prev.spec, next.spec),
);
