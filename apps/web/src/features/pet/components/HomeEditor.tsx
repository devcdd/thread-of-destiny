import { useState, type ReactNode } from "react";
import { cx } from "@/shared/ui/ui";
import { applyHomeItem, FURNITURE_TAB_ZONES, FURNITURE_ZONES, HOME_LABELS, OBJET_TAB_ZONES, ZONE_LABELS, type IHome, type TFurnitureZone, type THomeSlot } from "@/features/pet/home";
import { IconTab } from "./IconTab";
import { CurtainIcon, FloorIcon, LampIcon, RollerIcon, VaseIcon } from "./PetIcons";
import { Scenery } from "./Scenery";

interface IField {
  slot: THomeSlot;
  label: string;
  /** 가구는 놓는 자리별로 묶어 보여 준다 */
  zone?: TFurnitureZone;
}

const ZONE_HINT = "여러 개 놓을 수 있어요. 같은 자리에는 하나만 놓여요";
const zoneFieldsOf = (zones: TFurnitureZone[]): IField[] => zones.map(zone => ({ slot: "home", label: ZONE_LABELS[zone], zone }));

const TABS: { label: string; icon: (props: { className?: string }) => ReactNode; fields: IField[]; hint?: string }[] = [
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
  { label: "가구", icon: LampIcon, fields: zoneFieldsOf(FURNITURE_TAB_ZONES), hint: ZONE_HINT },
  { label: "오브제", icon: VaseIcon, fields: zoneFieldsOf(OBJET_TAB_ZONES), hint: ZONE_HINT },
];

/**
 * 방 꾸미기 고르개. 외형처럼 분류 탭과 아이콘 타일로 고른다. 미리 보기는 화면 위쪽 방이 맡고, 저장은 부르는 쪽이 한다.
 * canUse가 false인 상품은 아직 사지 않은 것이라 보여 주지 않는다
 */
export const HomeEditor = ({ home, onChange, canUse }: { home: IHome; onChange: (home: IHome) => void; canUse: (id: string) => boolean }) => {
  const [tab, setTab] = useState(TABS[0]!.label);
  const current = TABS.find(item => item.label === tab) ?? TABS[0]!;

  const pick = (slot: THomeSlot, part: string) => {
    if (slot === "home" && home.furniture.includes(part)) onChange({ ...home, furniture: home.furniture.filter(name => name !== part) });
    else onChange(applyHomeItem(home, slot, part));
  };
  const isOn = (slot: THomeSlot, part: string) => (slot === "home" ? home.furniture.includes(part) : home[slot] === part);
  const fields = current.fields
    .map(field => ({ ...field, parts: Object.entries(HOME_LABELS[field.slot]).filter(([part]) => canUse(`${field.slot}:${part}`) && (!field.zone || FURNITURE_ZONES[part] === field.zone)) }))
    .filter(field => field.parts.length > 0);

  return (
    <>
      <div role="tablist" aria-label="집 꾸미기 분류" className="flex gap-1 rounded-2xl bg-paper p-1">
        {TABS.map(({ label, icon: Icon }) => (
          <IconTab key={label} label={label} isOn={tab === label} onClick={() => setTab(label)}>
            <Icon className="size-7" />
          </IconTab>
        ))}
      </div>
      <div className="mt-2 min-h-56">
        {fields.length === 0 && <p className="py-16 text-center text-[0.85rem] text-muted">아직 가진 것이 없어요</p>}
        {current.hint && fields.length > 0 && <p className="mb-2 px-0.5 text-[0.8rem] text-muted">{current.hint}</p>}
        {fields.map(({ slot, label, zone, parts }) => (
          <div key={zone ?? slot} className="mt-3 first:mt-0">
            <p className="mb-1.5 px-0.5 text-[0.8rem] text-muted">{label}</p>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
              {parts.map(([part, name]) => {
                const on = isOn(slot, part);
                // 가구는 그 가구만 놓인 자리를 크게, 나머지는 지금 방에 바꿔 본 모습으로 보여 준다.
                const preview = slot === "home" ? { ...home, furniture: [part] } : applyHomeItem(home, slot, part);
                return (
                  <button
                    key={part}
                    type="button"
                    aria-pressed={on}
                    aria-label={name}
                    onClick={() => pick(slot, part)}
                    className={cx(
                      "flex flex-col items-center overflow-hidden rounded-2xl border bg-paper p-1 active:scale-95",
                      on ? "border-ink ring-2 ring-ink" : "border-line hover:border-ink/30",
                    )}
                  >
                    <span className="flex h-[70px] w-full items-center justify-center overflow-hidden rounded-xl">
                      <Scenery home={preview} focus={slot === "home" ? part : undefined} width={76} className="pointer-events-none" />
                    </span>
                    <span className={cx("mt-0.5 w-full truncate text-center text-[0.75rem]", on && "font-bold")}>{name}</span>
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
