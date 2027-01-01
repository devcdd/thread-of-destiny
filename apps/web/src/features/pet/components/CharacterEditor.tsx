import { memo, useState } from "react";
import { Button } from "@/shared/ui/ui";
import { lookViewOf, pressTile, rememberWorn, type ILookColor, type ILookGroup, type TLastWorn, type TLookTab } from "@/features/pet/lookTabs";
import { useScrollToPicked } from "@/features/pet/panelScroll";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { BASE_HEIGHT } from "@/features/pet/stature";
import { isSameLook, itemId, tabLabelOf, WEAR_TABS } from "@/features/pet/wardrobe";
import { CategoryBar, type ICategory } from "./CategoryBar";
import { Character } from "./Character";
import { HeightPicker } from "./HeightPicker";
import { CapIcon, FaceIcon, GlassesIcon, HairIcon, HandIcon, HeightIcon, LockIcon, ShirtIcon, ShoesIcon, ShortsIcon } from "./PetIcons";
import { LazyArt, PickTile } from "./PickTile";
import { WornRow } from "./WornRow";

/** 키는 칸에서 고르지 않고 슬라이더로 정해서 lookTabs에 없다 */
const TABS: (ICategory & { label: TLookTab | "키" })[] = [
  { label: "머리", icon: HairIcon },
  { label: "얼굴", icon: FaceIcon },
  { label: "키", icon: HeightIcon },
  { label: "모자", icon: CapIcon },
  { label: "안경", icon: GlassesIcon },
  { label: "상의", icon: ShirtIcon },
  { label: "하의", icon: ShortsIcon },
  { label: "신발", icon: ShoesIcon },
  { label: "소품", icon: HandIcon },
];
const tabOf = (label?: string) => TABS.find(tab => tab.label === label) ?? TABS[0]!;

/** 고른 것의 이름과 색 줄을 두지 않는 분류. 고를 색이 없거나 색이 곧 칸이다 */
const TABS_WITHOUT_ROW = new Set<string>(["얼굴", "신발"]);

/** 분류를 바꾸자마자 그릴 칸 수. 넓은 화면(6열)에서 처음 보이는 네 줄이다 */
const EAGER_TILES = 24;
const TILE_GRID = "grid grid-cols-4 items-start gap-2 sm:grid-cols-6 lying:grid-cols-4";

/**
 * 외형 고르개. 미리 보기는 화면 위쪽 캐릭터가 맡고, 저장은 부르는 쪽이 한다.
 * 아직 사지 않은 옷은 가진 것 아래에 값을 달아 따로 모은다. 안 산 옷과 잠긴 색은 눌러서 먼저 입혀 보고, 값은 저장할 때 낸다
 */
export const CharacterEditor = ({
  spec,
  onChange,
  onHair,
  canWear,
  priceOf,
  gifted,
  hasBackHair = true,
  mineHeight,
}: {
  spec: ICharacterSpec;
  onChange: (spec: ICharacterSpec, isSliding?: boolean) => void;
  /** 머리를 고르면 true, 다른 분류로 옮기면 false로 부른다. 미리 보기에서 머리를 덮은 모자를 잠깐 벗긴다 */
  onHair: (isPicking: boolean) => void;
  canWear: (id: string) => boolean;
  /** 상점에서 파는 값. 팔지 않는 것이면 undefined다 */
  priceOf: (id: string) => number | undefined;
  /** 꾸미러 온 받은 선물의 상품 id. 처음에 그 분류를 펼치고 칸에 표시한다 */
  gifted: string[];
  /** false면 뒷머리를 숨긴다. 남자 캐릭터는 뒷머리가 없다 */
  hasBackHair?: boolean;
  /** 상대가 키우는 내 캐릭터의 키. 키를 고를 때 견줘 준다 */
  mineHeight?: number;
}) => {
  const [tab, setTab] = useState(() => tabOf(gifted.map(id => tabLabelOf(id, WEAR_TABS)).find(label => label !== undefined)));
  const [last, setLast] = useState<TLastWorn>({});
  const bodyRef = useScrollToPicked(tab.label);
  const view = tab.label === "키" ? undefined : lookViewOf(tab.label, spec, { hasBackHair, last });

  const wear = (next: ICharacterSpec) => {
    setLast(prev => rememberWorn(prev, spec));
    onChange(next);
    if (tab.label === "머리") onHair(true);
  };
  const isLocked = ({ slot }: ILookColor, name: string) => slot !== undefined && !canWear(itemId(slot, name));

  return (
    <>
      <CategoryBar label="외형 분류" items={TABS} value={tab.label} onChange={label => {
        setTab(tabOf(label));
        onHair(false);
      }}>
        {view && !view.blocked && !TABS_WITHOUT_ROW.has(tab.label) && (
          <WornRow name={view.name} colors={view.colors} isLocked={isLocked} onPick={(color, name) => wear(color.wear(name))} />
        )}
      </CategoryBar>
      <div key={tab.label} ref={bodyRef} className="min-h-56 space-y-4 pt-3">
        {!view && <HeightPicker height={spec.height ?? BASE_HEIGHT} mineHeight={mineHeight} onChange={(height, isSliding) => onChange({ ...spec, height }, isSliding)} />}
        {view?.blocked && (
          <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
            <p className="text-[0.9rem] text-balance break-keep text-muted">{view.blocked}</p>
            <Button onClick={() => setTab(tabOf("상의"))}>상의 바꾸기</Button>
          </div>
        )}
        {view?.groups.map((group, index) => (
          <LookGroup
            key={group.label}
            group={group}
            hasTitle={view.groups.length > 1}
            eagerCount={index === 0 ? EAGER_TILES : EAGER_TILES - Object.keys(view.groups[0]!.items).length}
            canWear={canWear}
            priceOf={priceOf}
            gifted={gifted}
            isLocked={name => group.color !== undefined && isLocked(group.color, name)}
            onPick={name => wear(pressTile(group, name))}
          />
        ))}
      </div>
    </>
  );
};

/** 묶음 하나의 그림 칸. 상점에서 파는 묶음이면 가진 것 아래에 아직 없는 것을 이어 둔다 */
const LookGroup = ({
  group,
  hasTitle,
  eagerCount,
  canWear,
  priceOf,
  gifted,
  isLocked,
  onPick,
}: {
  group: ILookGroup;
  hasTitle: boolean;
  /** 기다리지 않고 바로 그릴 칸 수 */
  eagerCount: number;
  canWear: (id: string) => boolean;
  priceOf: (id: string) => number | undefined;
  gifted: string[];
  isLocked: (name: string) => boolean;
  onPick: (name: string) => void;
}) => {
  const { slot } = group;
  const names = Object.keys(group.items);
  const owned = names.filter(name => !slot || canWear(itemId(slot, name)));
  const unowned = names.filter(name => slot && !owned.includes(name) && priceOf(itemId(slot, name)) !== undefined);
  const tileOf = (name: string, index: number) => {
    const locked = isLocked(name);
    const price = unowned.includes(name) ? priceOf(itemId(slot!, name)) : undefined;
    return (
      <PickTile
        key={name}
        label={locked ? `${group.items[name]}, 실타래로 열어야 해요` : price !== undefined ? `${group.items[name]}, 실타래 ${price}개` : group.items[name]!}
        isOn={name === group.value}
        isGifted={slot !== undefined && gifted.includes(itemId(slot, name))}
        corner={locked && <LockIcon className="size-3.5" />}
        price={price}
        onClick={() => onPick(name)}
      >
        <LazyArt isEager={index < eagerCount} className="aspect-square">
          <LookArt spec={group.previewOf(name)} crop={group.cropOf(name)} />
        </LazyArt>
      </PickTile>
    );
  };
  return (
    <div role="group" aria-label={group.label}>
      {hasTitle && (
        <p aria-hidden className="mb-1.5 px-0.5 text-[0.8rem] text-muted">
          {group.label}
        </p>
      )}
      <div className={TILE_GRID}>{owned.map(tileOf)}</div>
      {unowned.length > 0 && (
        <div role="group" aria-label={`아직 없는 ${group.label}`} className="mt-4">
          <p className="mb-1.5 flex items-baseline gap-1.5 px-0.5">
            <span className="text-[0.85rem] font-bold">아직 없는 것</span>
            <span className="text-[0.75rem] text-muted">입혀 보고 저장할 때 살 수 있어요</span>
          </p>
          <div className={TILE_GRID}>{unowned.map((name, index) => tileOf(name, owned.length + index))}</div>
        </div>
      )}
    </div>
  );
};

// 연인 키우기 화면은 1초마다 다시 그려진다. 모습이 그대로인 칸까지 SVG를 새로 만들지 않게 모습이 바뀐 칸만 그린다.
const LookArt = memo(
  ({ spec, crop }: { spec: ICharacterSpec; crop: string }) => <Character spec={spec} label="" plain isFill crop={crop} className="size-full" />,
  (prev, next) => prev.crop === next.crop && isSameLook(prev.spec, next.spec),
);
