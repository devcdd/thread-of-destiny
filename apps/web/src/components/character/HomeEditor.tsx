import { useState, type ReactNode } from "react";
import { cx } from "../ui";
import { applyHomeItem, HOME_LABELS, type IHome, type THomeSlot } from "./home";
import { IconTab } from "./IconTab";
import { CurtainIcon, FloorIcon, LampIcon, LockIcon, RollerIcon } from "./PetIcons";
import { Scenery } from "./Scenery";

const TABS: { label: string; icon: (props: { className?: string }) => ReactNode; fields: { slot: THomeSlot; label: string }[] }[] = [
  {
    label: "벽지",
    icon: RollerIcon,
    fields: [
      { slot: "wall", label: "벽지 색" },
      { slot: "pattern", label: "벽지 무늬" },
    ],
  },
  { label: "바닥", icon: FloorIcon, fields: [{ slot: "floor", label: "바닥" }] },
  { label: "커튼", icon: CurtainIcon, fields: [{ slot: "curtain", label: "커튼" }] },
  { label: "가구", icon: LampIcon, fields: [{ slot: "home", label: "가구는 여러 개 놓을 수 있어요" }] },
];

/**
 * 방 꾸미기 고르개. 옷 입히기처럼 분류 탭과 아이콘 타일로 고른다. 미리 보기는 화면 위쪽 방이 맡고, 저장은 부르는 쪽이 한다.
 * canUse가 false인 상품은 자물쇠를 달고 고르지 못하게 막는다
 */
export const HomeEditor = ({ home, onChange, canUse }: { home: IHome; onChange: (home: IHome) => void; canUse: (id: string) => boolean }) => {
  const [tab, setTab] = useState(TABS[0]!.label);
  const current = TABS.find(item => item.label === tab) ?? TABS[0]!;

  const pick = (slot: THomeSlot, part: string) => {
    if (slot === "home" && home.furniture.includes(part)) onChange({ ...home, furniture: home.furniture.filter(name => name !== part) });
    else onChange(applyHomeItem(home, slot, part));
  };
  const isOn = (slot: THomeSlot, part: string) => (slot === "home" ? home.furniture.includes(part) : home[slot] === part);

  return (
    <>
      <div role="tablist" className="flex gap-1 rounded-2xl bg-paper p-1">
        {TABS.map(({ label, icon: Icon }) => (
          <IconTab key={label} label={label} isOn={tab === label} onClick={() => setTab(label)}>
            <Icon className="size-7" />
          </IconTab>
        ))}
      </div>
      <div className="mt-2 min-h-56">
        {current.fields.map(({ slot, label }) => (
          <div key={slot} className="mt-3 first:mt-0">
            <p className="mb-1.5 px-0.5 text-[0.8rem] text-muted">{label}</p>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
              {Object.entries(HOME_LABELS[slot]).map(([part, name]) => {
                const locked = !canUse(`${slot}:${part}`);
                const on = isOn(slot, part);
                // 가구는 그 가구만 놓인 방으로, 나머지는 지금 방에 바꿔 본 모습으로 보여 준다.
                const preview = slot === "home" ? { ...home, furniture: [part] } : applyHomeItem(home, slot, part);
                return (
                  <button
                    key={part}
                    type="button"
                    aria-pressed={on}
                    aria-label={locked ? `${name}, 상점에서 사야 해요` : name}
                    disabled={locked}
                    onClick={() => pick(slot, part)}
                    className={cx(
                      "relative flex flex-col items-center overflow-hidden rounded-2xl border bg-paper p-1 active:scale-95",
                      on ? "border-ink ring-2 ring-ink" : "border-line hover:border-ink/30",
                      locked && "border-dashed",
                    )}
                  >
                    <span className={cx("flex h-[70px] w-full items-center justify-center overflow-hidden rounded-xl", locked && "opacity-40")}>
                      <Scenery scene="room" home={preview} width={76} className="pointer-events-none" />
                    </span>
                    <span className={cx("mt-0.5 w-full truncate text-center text-[0.72rem]", on ? "font-bold" : locked ? "text-muted" : "")}>{name}</span>
                    {locked && (
                      <span className="absolute top-1 right-1">
                        <LockIcon className="size-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </>
  );
};
