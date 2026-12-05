import { useState, type ReactNode } from "react";
import { josa } from "../../josa";
import { IS_NATIVE_SHELL } from "../../shell";
import { Button, cx, Modal, YarnIcon } from "../ui";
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

interface IShopItem {
  id: string;
  price: number;
}

/**
 * 의상과 가구 상점. 누른 것은 picks에 담기고 위쪽 방에서 한꺼번에 미리 입어 보거나 놓아 본다.
 * 하단 버튼으로 담은 것을 확인 팝업에 모아 보여 주고, 한 번 더 눌러야 산다
 */
export const ShopPanel = ({
  spec,
  home,
  shop,
  owned,
  points,
  picks,
  isBusy,
  onToggle,
  onBuy,
}: {
  spec: ICharacterSpec;
  home: IHome;
  shop: IShopItem[];
  owned: Set<string>;
  points: number;
  picks: string[];
  isBusy: boolean;
  onToggle: (id: string) => void;
  /** 담은 것 중 없는 것은 사고, 전부 입히거나 놓는다. 끝나면 true */
  onBuy: () => Promise<boolean>;
}) => {
  const [slot, setSlot] = useState<TSlot>(() => (picks[0] ? splitItem(picks[0]).slot : "hat"));
  const [isConfirming, setIsConfirming] = useState(false);
  // 옷은 입고 있는지, 가구는 방에 놓여 있는지를 같은 "쓰는 중"으로 본다.
  const worn = new Set([...wornItemsOf(spec), ...home.furniture.map(name => `home:${name}`)]);
  const items = shop.filter(item => splitItem(item.id).slot === slot);
  const toBuy = shop.filter(item => picks.includes(item.id) && !owned.has(item.id));
  const total = toBuy.reduce((sum, item) => sum + item.price, 0);
  const changes = picks.filter(id => !worn.has(id));

  const buy = async () => {
    if (await onBuy()) setIsConfirming(false);
  };

  return (
    <section>
      <div className="mb-2 flex items-center justify-between px-0.5">
        <span className="text-[0.8rem] text-muted">눌러서 담으면 위에서 미리 입어 봐요</span>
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

      <ul className="mt-3 grid grid-cols-3 gap-2">
        {items.map(item => {
          const isPicked = picks.includes(item.id);
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={isPicked}
                onClick={() => onToggle(item.id)}
                className={cx(
                  "relative flex w-full flex-col items-center rounded-2xl border bg-paper px-1 pt-1 pb-2 active:scale-95",
                  isPicked ? "border-ink ring-2 ring-ink" : "border-line hover:border-ink/30",
                )}
              >
                <ItemThumb item={item} spec={spec} home={home} />
                <span className="mt-0.5 text-[0.85rem] font-bold whitespace-nowrap">{itemLabelOf(item.id)}</span>
                <span className="flex h-5 items-center gap-0.5 text-[0.78rem] text-muted tabular-nums">
                  {worn.has(item.id) ? (
                    splitItem(item.id).slot === "home" ? "놓여 있음" : "입는 중"
                  ) : owned.has(item.id) ? (
                    "옷장에 있음"
                  ) : (
                    <>
                      <YarnIcon className="size-3.5" />
                      {formatNumber(item.price)}
                    </>
                  )}
                </span>
                {isPicked && (
                  <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-ink text-[0.7rem] font-bold text-paper">
                    ✓
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {changes.length > 0 && <div aria-hidden className="h-16" />}
      {changes.length > 0 && (
        // 하단 탭 바로 위에 띄워서 목록을 내리는 중에도 바로 누를 수 있게 한다.
        <div
          className={cx(
            "fixed inset-x-0 z-30 mx-auto max-w-3xl px-3 sm:px-6",
            IS_NATIVE_SHELL ? "bottom-3" : "bottom-[calc(4.75rem+env(safe-area-inset-bottom))]",
          )}
        >
          {toBuy.length > 0 ? (
            <Button variant="primary" disabled={isBusy} onClick={() => setIsConfirming(true)} className="h-13 w-full shadow-lg shadow-ink/20">
              {toBuy.length}개 구매하기
              <span className="flex items-center gap-0.5 font-normal opacity-80">
                <YarnIcon className="size-4" />
                {formatNumber(total)}
              </span>
            </Button>
          ) : (
            <Button variant="primary" disabled={isBusy} onClick={() => void buy()} className="h-13 w-full shadow-lg shadow-ink/20">
              {isBusy ? "입히는 중" : `고른 ${changes.length}개 입히기`}
            </Button>
          )}
        </div>
      )}

      {isConfirming && toBuy.length > 0 && (
        <Modal label="구매할 목록" title={`${toBuy.length}개를 살까요?`} onClose={() => !isBusy && setIsConfirming(false)}>
          <ul className="divide-y divide-line">
            {toBuy.map(item => (
              <li key={item.id} className="flex items-center gap-3 py-2">
                <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-paper">
                  <ItemThumb item={item} spec={spec} home={home} size={44} />
                </span>
                <span className="min-w-0 flex-1 truncate font-bold">{itemLabelOf(item.id)}</span>
                <span className="flex items-center gap-0.5 tabular-nums">
                  <YarnIcon className="size-4" />
                  {formatNumber(item.price)}
                </span>
                <button
                  type="button"
                  aria-label={`${itemLabelOf(item.id)} 빼기`}
                  disabled={isBusy}
                  onClick={() => onToggle(item.id)}
                  className="rounded-full px-2 py-1 text-[0.8rem] text-muted hover:bg-paper active:opacity-60"
                >
                  빼기
                </button>
              </li>
            ))}
          </ul>
          {changes.length > toBuy.length && <p className="mt-2 text-[0.8rem] text-muted">옷장에 있던 {changes.length - toBuy.length}개도 같이 입혀요</p>}
          <dl className="mt-3 space-y-1 rounded-2xl bg-paper px-4 py-3 text-[0.9rem] tabular-nums">
            <Row label="합계" value={total} isBold />
            <Row label="지금 실타래" value={points} />
            <Row label="사고 남는 실타래" value={points - total} />
          </dl>
          <Button variant="primary" disabled={isBusy || points < total} onClick={() => void buy()} className="mt-4 h-12 w-full">
            {points < total
              ? `실타래가 ${formatNumber(total - points)}개 모자라요`
              : isBusy
                ? "사는 중"
                : `${josa(`${toBuy.length}개`, "을", "를")} 사서 입히기`}
          </Button>
        </Modal>
      )}
    </section>
  );
};

const ItemThumb = ({ item, spec, home, size = 84 }: { item: IShopItem; spec: ICharacterSpec; home: IHome; size?: number }) =>
  splitItem(item.id).slot === "home" ? (
    <span className="flex items-center overflow-hidden rounded-xl" style={{ height: Math.round((size * 101) / 84) }}>
      <Scenery
        scene="room"
        home={{ ...home, furniture: [splitItem(item.id).part] }}
        width={Math.round((size * 100) / 84)}
        className="pointer-events-none"
      />
    </span>
  ) : (
    <Character spec={applyItem(spec, item.id)} label={itemLabelOf(item.id)} size={size} plain />
  );

const Row = ({ label, value, isBold = false }: { label: string; value: number; isBold?: boolean }) => (
  <div className={cx("flex items-center justify-between", isBold ? "font-bold" : value < 0 ? "text-thread" : "text-muted")}>
    <dt>{label}</dt>
    <dd className="flex items-center gap-0.5">
      <YarnIcon className="size-4" />
      {formatNumber(value)}
    </dd>
  </div>
);
