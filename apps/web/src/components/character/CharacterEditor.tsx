import { useState, type ReactNode } from "react";
import { cx } from "../ui";
import {
  BOTTOM_LABELS,
  CLOTH_COLORS,
  EYES_LABELS,
  FRONT_LABELS,
  HAIR_BACK_LABELS,
  HAIR_COLORS,
  HAIR_FRONT_LABELS,
  HAT_LABELS,
  HELD_LABELS,
  MOUTH_LABELS,
  TOP_LABELS,
  TOPS_WITHOUT_BOTTOM,
} from "./options";
import type { ICharacterSpec } from "./parts.js";
import { Character } from "./Character";
import { IconTab } from "./IconTab";
import { CapIcon, FaceIcon, HairIcon, HandIcon, LockIcon, ShirtIcon } from "./PetIcons";
import { itemId, type TSlot } from "./wardrobe";

const TABS = ["머리", "모자", "옷", "손", "얼굴"] as const;
type TTab = (typeof TABS)[number];
const TAB_ICONS: Record<TTab, (props: { className?: string }) => ReactNode> = { 머리: HairIcon, 모자: CapIcon, 옷: ShirtIcon, 손: HandIcon, 얼굴: FaceIcon };

// 리본이나 줄무늬처럼 두 번째 색이 필요한 파츠로 바꿨는데 아직 색을 고르지 않았으면 이 색으로 그린다.
const DEFAULT_ACCENT = "#e8695a";

/**
 * 캐릭터 꾸미기 고르개. 미리 보기는 화면 위쪽 캐릭터가 맡고, 저장은 부르는 쪽이 한다.
 * canWear가 false인 상점 옷은 자물쇠를 달고 고르지 못하게 막는다
 */
export const CharacterEditor = ({
  spec,
  onChange,
  canWear,
}: {
  spec: ICharacterSpec;
  onChange: (spec: ICharacterSpec) => void;
  canWear: (id: string) => boolean;
}) => {
  const [tab, setTab] = useState<TTab>("머리");
  const set = (patch: Partial<ICharacterSpec>) => onChange({ ...spec, ...patch });
  const lockedIn = (slot: TSlot) => (name: string) => !canWear(itemId(slot, name));
  const tiles = (
    labels: Record<string, string>,
    value: string,
    patchOf: (name: string) => Partial<ICharacterSpec>,
    crop: string,
    isLocked?: (name: string) => boolean,
    previewPatch?: Partial<ICharacterSpec>,
  ) => (
    <Tiles
      labels={labels}
      value={value}
      crop={crop}
      isLocked={isLocked}
      previewOf={name => ({ ...spec, ...patchOf(name), ...previewPatch })}
      onPick={name => set(patchOf(name))}
    />
  );
  const heldPatch = (name: string): Partial<ICharacterSpec> => {
    const color = spec.both?.[1] ?? spec.right?.[1] ?? DEFAULT_ACCENT;
    if (name === "none") return { left: undefined, right: undefined, both: undefined };
    if (name in FRONT_LABELS) return { left: undefined, right: undefined, both: [name, color] };
    return { left: undefined, right: [name, color], both: undefined };
  };

  const hatName = spec.hat?.[0] ?? "none";
  const heldName = spec.both?.[0] ?? spec.right?.[0] ?? "none";
  const hasBottom = !TOPS_WITHOUT_BOTTOM.has(spec.top[0]);

  return (
    <>
      <div role="tablist" className="flex gap-1 rounded-2xl bg-paper p-1">
        {TABS.map(name => {
          const Icon = TAB_ICONS[name];
          return (
            <IconTab key={name} label={name} isOn={tab === name} onClick={() => setTab(name)}>
              <Icon className="size-7" />
            </IconTab>
          );
        })}
      </div>
      <div className="mt-2 min-h-56">
        {tab === "머리" && (
          <>
            <Field label="앞머리">
              {/* 모자를 쓰면 앞머리가 가려져서 아이콘에서는 모자를 벗겨 보여 준다. */}
              {tiles(HAIR_FRONT_LABELS, spec.hair[0], name => ({ hair: [name, spec.hair[1]] }), CROP.head, undefined, { hat: undefined })}
            </Field>
            <Field label="뒷머리">
              {tiles(HAIR_BACK_LABELS, spec.back?.[0] ?? "none", name => ({ back: name === "none" ? undefined : [name, spec.back?.[1] ?? DEFAULT_ACCENT] }), CROP.back)}
            </Field>
            <Field label="머리 색">
              <Swatches colors={HAIR_COLORS} value={spec.hair[1]} onPick={color => set({ hair: [spec.hair[0], color] })} />
            </Field>
          </>
        )}
        {tab === "모자" && (
          <>
            <Field label="모자">
              {tiles(
                HAT_LABELS,
                hatName,
                name => ({ hat: name === "none" ? undefined : [name, spec.hat?.[1] ?? DEFAULT_ACCENT, spec.hat?.[2]] }),
                CROP.head,
                lockedIn("hat"),
              )}
            </Field>
            {hatName !== "none" && (
              <Field label="모자 색">
                <Swatches colors={CLOTH_COLORS} value={spec.hat?.[1]} onPick={color => set({ hat: [hatName, color, spec.hat?.[2]] })} />
              </Field>
            )}
          </>
        )}
        {tab === "옷" && (
          <>
            <Field label="상의">
              {tiles(TOP_LABELS, spec.top[0], name => ({ top: [name, spec.top[1], spec.top[2] ?? DEFAULT_ACCENT] }), CROP.body, lockedIn("top"))}
            </Field>
            <Field label="상의 색">
              <Swatches colors={CLOTH_COLORS} value={spec.top[1]} onPick={color => set({ top: [spec.top[0], color, spec.top[2]] })} />
            </Field>
            <Field label="포인트 색">
              <Swatches colors={CLOTH_COLORS} value={spec.top[2]} onPick={color => set({ top: [spec.top[0], spec.top[1], color] })} />
            </Field>
            {hasBottom && (
              <>
                <Field label="하의">
                  {tiles(BOTTOM_LABELS, spec.bottom[0], name => ({ bottom: [name, spec.bottom[1] ?? "#7f9ccb"] }), CROP.body, lockedIn("bottom"))}
                </Field>
                {spec.bottom[0] !== "none" && (
                  <Field label="하의 색">
                    <Swatches colors={CLOTH_COLORS} value={spec.bottom[1]} onPick={color => set({ bottom: [spec.bottom[0], color] })} />
                  </Field>
                )}
              </>
            )}
            <Field label="신발 색">
              <Swatches colors={CLOTH_COLORS} value={spec.shoes ?? "#ffffff"} onPick={color => set({ shoes: color })} />
            </Field>
          </>
        )}
        {tab === "손" && (
          <>
            <Field label="손에 든 것">
              {tiles({ none: "없음", ...HELD_LABELS, ...FRONT_LABELS }, heldName, heldPatch, CROP.hand, lockedIn("held"))}
            </Field>
            {(heldName === "balloon" || heldName === "flower" || heldName === "gift") && (
              <Field label="색">
                <Swatches
                  colors={CLOTH_COLORS}
                  value={spec.both?.[1] ?? spec.right?.[1]}
                  onPick={color => set(spec.both ? { both: [heldName, color] } : { right: [heldName, color] })}
                />
              </Field>
            )}
          </>
        )}
        {tab === "얼굴" && (
          <>
            <Field label="눈">
              {tiles(EYES_LABELS, spec.eyes ?? "dot", name => ({ eyes: name }), CROP.face)}
            </Field>
            <Field label="입">
              {tiles(MOUTH_LABELS, spec.mouth ?? "smile", name => ({ mouth: name }), CROP.face)}
            </Field>
            <Field label="꾸미기">
              <div className="flex flex-wrap gap-1.5">
                <Toggle label="안경" on={spec.glasses ?? false} onToggle={on => set({ glasses: on })} />
                <Toggle label="속눈썹" on={spec.lashes ?? false} onToggle={on => set({ lashes: on })} />
              </div>
            </Field>
          </>
        )}
      </div>
    </>
  );
};

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="mt-3">
    <p className="mb-1.5 px-0.5 text-[0.8rem] text-muted">{label}</p>
    {children}
  </div>
);

const CHIP = "rounded-full border px-3 py-1 text-[0.85rem] active:opacity-60";

// 아이콘에서 보여 줄 부분(SVG viewBox). 캐릭터 그림판은 200 x 220이고 얼굴 가운데가 x = 100이다.
const CROP = {
  head: "4 -36 192 192",
  back: "-14 -30 228 228",
  body: "36 104 128 128",
  hand: "-4 24 208 208",
  face: "44 58 112 72",
};

/** 파츠 하나를 입혀 본 캐릭터를 잘라 보여 주는 아이콘 고르개 */
const Tiles = ({
  labels,
  value,
  crop,
  isLocked,
  previewOf,
  onPick,
}: {
  labels: Record<string, string>;
  value: string;
  crop: string;
  isLocked?: (name: string) => boolean;
  previewOf: (name: string) => ICharacterSpec;
  onPick: (name: string) => void;
}) => (
  <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
    {Object.entries(labels).map(([name, label]) => {
      const locked = isLocked?.(name) ?? false;
      const isOn = value === name;
      return (
        <button
          key={name}
          type="button"
          aria-pressed={isOn}
          aria-label={locked ? `${label}, 상점에서 사야 해요` : label}
          disabled={locked}
          onClick={() => onPick(name)}
          className={cx(
            "relative flex flex-col items-center overflow-hidden rounded-2xl border bg-paper px-0.5 pt-1 pb-1 active:scale-95",
            isOn ? "border-ink ring-2 ring-ink" : "border-line hover:border-ink/30",
            locked && "border-dashed",
          )}
        >
          <span className={cx("flex h-14 items-center justify-center", locked && "opacity-40")}>
            <Character spec={previewOf(name)} label={label} size={56} plain crop={crop} />
          </span>
          <span className={cx("w-full truncate text-center text-[0.7rem]", isOn ? "font-bold" : locked ? "text-muted" : "")}>{label}</span>
          {locked && (
            <span className="absolute top-1 right-1">
              <LockIcon className="size-4" />
            </span>
          )}
        </button>
      );
    })}
  </div>
);

const Toggle = ({ label, on, onToggle }: { label: string; on: boolean; onToggle: (on: boolean) => void }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={() => onToggle(!on)}
    className={cx(CHIP, on ? "border-ink bg-ink font-bold text-paper" : "border-line text-ink hover:border-ink/30")}
  >
    {label}
  </button>
);

const Swatches = ({ colors, value, onPick }: { colors: string[]; value: string | null | undefined; onPick: (color: string) => void }) => (
  <div className="flex flex-wrap gap-2">
    {colors.map(color => (
      <button
        key={color}
        type="button"
        aria-label={color}
        aria-pressed={value === color}
        onClick={() => onPick(color)}
        className={cx("size-7 rounded-full border border-ink/20 active:opacity-60", value === color && "ring-2 ring-ink ring-offset-2 ring-offset-card")}
        style={{ background: color }}
      />
    ))}
  </div>
);
