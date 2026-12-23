import { memo, useState, type ReactNode } from "react";
import { Button } from "@/shared/ui/ui";
import { lookViewOf, pressTile, rememberWorn, type ILookColor, type ILookGroup, type TLastWorn, type TLookTab } from "@/features/pet/lookTabs";
import { useScrollTopOn } from "@/features/pet/panelScroll";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { isSameLook, itemId, WEAR_TABS, type TSlot } from "@/features/pet/wardrobe";
import { CategoryBar, type ICategory } from "./CategoryBar";
import { Character } from "./Character";
import { CapIcon, FaceIcon, GlassesIcon, HairIcon, HandIcon, LockIcon, ShirtIcon, ShoesIcon, ShortsIcon } from "./PetIcons";
import { LazyArt, PickTile, ShopTile } from "./PickTile";
import type { IShopStart } from "./ShopPanel";
import { UnlockColorModal } from "./UnlockColorModal";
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
const tabOf = (label: string) => TABS.find(tab => tab.label === label) ?? TABS[0]!;

/** 이 칸의 옷을 파는 상점 분류. 머리나 얼굴처럼 팔지 않는 것은 undefined다 */
const shopLabelOf = (slot?: TSlot) => WEAR_TABS.find(({ slots }) => slot && slots.includes(slot))?.label;

/** 분류를 바꾸자마자 그릴 칸 수. 넓은 화면(6열)에서 처음 보이는 네 줄이다 */
const EAGER_TILES = 24;

/**
 * 외형 고르개. 미리 보기는 화면 위쪽 캐릭터가 맡고, 저장은 부르는 쪽이 한다.
 * canWear가 false인 상점 옷은 목록에서 빼고, 잠긴 색은 누르면 unlock으로 실타래를 내고 연다
 */
export const CharacterEditor = ({
  spec,
  onChange,
  canWear,
  openShop,
  unlock,
  hasBackHair = true,
}: {
  spec: ICharacterSpec;
  onChange: (spec: ICharacterSpec) => void;
  canWear: (id: string) => boolean;
  /** 상점의 같은 분류를 연다. 상점이 없는 예전 서버면 넘기지 않는다 */
  openShop?: (start: IShopStart) => void;
  /** false면 뒷머리를 숨긴다. 남자 캐릭터는 뒷머리가 없다 */
  hasBackHair?: boolean;
  /** 잠긴 색을 실타래로 연다. earnHint는 실타래가 모자랄 때 보여 주는 모으는 법이고, onUnlock은 열었으면 true */
  unlock?: { points: number; earnHint: ReactNode; priceOf: (id: string) => number; isUnlocking: boolean; onUnlock: (id: string) => Promise<boolean> };
}) => {
  const [tab, setTab] = useState(TABS[0]!);
  const [last, setLast] = useState<TLastWorn>({});
  const [unlocking, setUnlocking] = useState<{ id: string; hex: string; look: ICharacterSpec }>();
  const bodyRef = useScrollTopOn(tab.label);
  const view = lookViewOf(tab.label, spec, { hasBackHair, last });

  const wear = (next: ICharacterSpec) => {
    setLast(prev => rememberWorn(prev, spec));
    onChange(next);
  };
  const isLocked = ({ slot }: ILookColor, name: string) => slot !== undefined && !canWear(itemId(slot, name));
  const pickColor = (color: ILookColor, name: string) => {
    if (isLocked(color, name)) setUnlocking({ id: itemId(color.slot!, name), hex: color.hexes[name]!, look: color.wear(name) });
    else wear(color.wear(name));
  };
  const confirmUnlock = async () => {
    if (!unlock || !unlocking || !(await unlock.onUnlock(unlocking.id))) return;
    wear(unlocking.look);
    setUnlocking(undefined);
  };

  return (
    <>
      <CategoryBar label="외형 분류" items={TABS} value={tab.label} onChange={label => setTab(tabOf(label))}>
        <WornRow name={view.name} colors={view.colors} isLocked={isLocked} onPick={pickColor} />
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
            isLocked={name => group.color !== undefined && isLocked(group.color, name)}
            onPick={name => (group.color ? pickColor(group.color, name) : wear(pressTile(group, name)))}
            openShop={openShop}
          />
        ))}
      </div>
      {unlocking && unlock && (
        <UnlockColorModal
          id={unlocking.id}
          hex={unlocking.hex}
          price={unlock.priceOf(unlocking.id)}
          points={unlock.points}
          earnHint={unlock.earnHint}
          isBusy={unlock.isUnlocking}
          onUnlock={() => void confirmUnlock()}
          onClose={() => setUnlocking(undefined)}
        />
      )}
    </>
  );
};

/** 묶음 하나의 그림 칸. 상점에서 파는 묶음이면 끝에 상점으로 가는 칸을 둔다 */
const LookGroup = ({
  group,
  hasTitle,
  eagerCount,
  canWear,
  isLocked,
  onPick,
  openShop,
}: {
  group: ILookGroup;
  hasTitle: boolean;
  /** 기다리지 않고 바로 그릴 칸 수 */
  eagerCount: number;
  canWear: (id: string) => boolean;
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
  ({ spec, crop }: { spec: ICharacterSpec; crop: string }) => <Character spec={spec} label="" plain crop={crop} className="size-full [&>svg]:size-full" />,
  (prev, next) => prev.crop === next.crop && isSameLook(prev.spec, next.spec),
);
