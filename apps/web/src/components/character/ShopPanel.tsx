import { useState, type ReactNode } from "react";
import { josa } from "../../josa";
import { Button, cx, YarnIcon } from "../ui";
import { Character } from "./Character";
import type { IHome } from "./home";
import { IconTab } from "./IconTab";
import type { ICharacterSpec } from "./parts.js";
import { CapIcon, HandIcon, HouseIcon, ShirtIcon, ShortsIcon } from "./PetIcons";
import { Scenery } from "./Scenery";
import { applyItem, itemLabelOf, SLOTS, splitItem, wornItemsOf, type TSlot } from "./wardrobe";

const SLOT_ICONS: Record<TSlot, (props: { className?: string }) => ReactNode> = {
  hat: CapIcon,
  top: ShirtIcon,
  bottom: ShortsIcon,
  held: HandIcon,
  home: HouseIcon,
};

const formatNumber = (n: number) => n.toLocaleString("ko-KR");

/**
 * 의상과 가구 상점. 누르면 위쪽 방에서 미리 입어 보거나 놓아 보고(onTry), 버튼으로 사서 입히거나 놓는다.
 * 이미 옷장에 있는 것은 값을 받지 않고 입히거나 놓기만 한다
 */
export const ShopPanel = ({
  spec,
  home,
  shop,
  owned,
  points,
  tryOn,
  isBusy,
  onTry,
  onBuy,
  onWear,
}: {
  spec: ICharacterSpec;
  home: IHome;
  shop: { id: string; price: number }[];
  owned: Set<string>;
  points: number;
  tryOn: string | undefined;
  isBusy: boolean;
  onTry: (id: string | undefined) => void;
  onBuy: (id: string, price: number) => void;
  onWear: (id: string) => void;
}) => {
  const [slot, setSlot] = useState<TSlot>(() => (tryOn ? splitItem(tryOn).slot : "hat"));
  // 옷은 입고 있는지, 가구는 방에 놓여 있는지를 같은 "쓰는 중"으로 본다.
  const worn = new Set([...wornItemsOf(spec), ...home.furniture.map(name => `home:${name}`)]);
  const items = shop.filter(item => splitItem(item.id).slot === slot);
  const picked = shop.find(item => item.id === tryOn);

  return (
    <section className="mt-3 rounded-3xl border border-line bg-card p-4">
      <div className="mb-2 flex items-center justify-between px-0.5">
        <span className="text-[0.8rem] text-muted">무엇을 사 줄까요?</span>
        <span className="flex items-center gap-1 font-bold tabular-nums" aria-label={`내 실타래 ${formatNumber(points)}개`}>
          <YarnIcon className="size-5" />
          {formatNumber(points)}
        </span>
      </div>
      <div role="tablist" className="flex gap-1 rounded-2xl bg-paper p-1">
        {SLOTS.map(({ slot: value, label }) => {
          const Icon = SLOT_ICONS[value];
          return (
            <IconTab key={value} label={label} isOn={slot === value} onClick={() => setSlot(value)}>
              <Icon className="size-7" />
            </IconTab>
          );
        })}
      </div>

      <ShopAction picked={picked} owned={owned} worn={worn} points={points} isBusy={isBusy} onBuy={onBuy} onWear={onWear} />

      <ul className="mt-3 grid grid-cols-3 gap-2">
        {items.map(item => {
          const isOwned = owned.has(item.id);
          const isPicked = tryOn === item.id;
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={isPicked}
                onClick={() => onTry(isPicked ? undefined : item.id)}
                className={cx(
                  "flex w-full flex-col items-center rounded-2xl border bg-paper px-1 pt-1 pb-2 active:scale-95",
                  isPicked ? "border-ink ring-2 ring-ink" : "border-line hover:border-ink/30",
                )}
              >
                {slot === "home" ? (
                  <span className="flex h-[101px] items-center overflow-hidden rounded-xl">
                    <Scenery scene="room" home={{ ...home, furniture: [splitItem(item.id).part] }} width={100} className="pointer-events-none" />
                  </span>
                ) : (
                  <Character spec={applyItem(spec, item.id)} label={itemLabelOf(item.id)} size={84} plain />
                )}
                <span className="mt-0.5 text-[0.85rem] font-bold whitespace-nowrap">{itemLabelOf(item.id)}</span>
                <span className="flex h-5 items-center gap-0.5 text-[0.78rem] text-muted tabular-nums">
                  {worn.has(item.id) ? (
                    slot === "home" ? "놓여 있음" : "입는 중"
                  ) : isOwned ? (
                    "옷장에 있음"
                  ) : (
                    <>
                      <YarnIcon className="size-3.5" />
                      {formatNumber(item.price)}
                    </>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

const ShopAction = ({
  picked,
  owned,
  worn,
  points,
  isBusy,
  onBuy,
  onWear,
}: {
  picked: { id: string; price: number } | undefined;
  owned: Set<string>;
  worn: Set<string>;
  points: number;
  isBusy: boolean;
  onBuy: (id: string, price: number) => void;
  onWear: (id: string) => void;
}) => {
  if (!picked) return <p className="mt-3 flex h-11 items-center justify-center text-[0.9rem] text-muted">눌러서 미리 입혀 보거나 놓아 보세요</p>;
  const label = itemLabelOf(picked.id);
  const isFurniture = splitItem(picked.id).slot === "home";
  const verb = isFurniture ? "놓아 주기" : "입히기";
  if (worn.has(picked.id))
    return (
      <p className="mt-3 flex h-11 items-center justify-center text-[0.9rem] text-muted">{isFurniture ? "벌써 방에 놓여 있어요" : "지금 입고 있는 옷이에요"}</p>
    );
  if (owned.has(picked.id)) {
    return (
      <Button variant="primary" disabled={isBusy} onClick={() => onWear(picked.id)} className="mt-3 h-11 w-full">
        {josa(label, "을", "를")} {verb}
      </Button>
    );
  }
  const isShort = points < picked.price;
  return (
    <Button variant="primary" disabled={isBusy || isShort} onClick={() => onBuy(picked.id, picked.price)} className="mt-3 h-11 w-full">
      {isShort ? (
        "실타래가 모자라요"
      ) : (
        <>
          {josa(label, "을", "를")} 사서 {verb}
          <span className="flex items-center gap-0.5 font-normal opacity-80">
            <YarnIcon className="size-4" />
            {formatNumber(picked.price)}
          </span>
        </>
      )}
    </Button>
  );
};
