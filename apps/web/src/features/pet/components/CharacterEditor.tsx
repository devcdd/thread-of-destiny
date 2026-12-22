import { useState, type ReactNode } from "react";
import { josa } from "@/shared/lib/josa";
import { Button, cx, Modal, TAP_AREA, YarnIcon } from "@/shared/ui/ui";
import {
  BOTTOM_LABELS,
  CLOTH_COLOR_NAMES,
  CLOTH_COLORS,
  EYES_LABELS,
  FRONT_LABELS,
  GLASSES_LABELS,
  HAIR_BACK_LABELS,
  HAIR_COLOR_NAMES,
  HAIR_COLORS,
  HAIR_FRONT_LABELS,
  HAIR_FRONT_LABELS_MALE,
  HAT_LABELS,
  HELD_LABELS,
  MOUTH_LABELS,
  TOP_LABELS,
  TOPS_COVERING_HAIR,
  TOPS_WITHOUT_BOTTOM,
} from "@/features/pet/options";
import type { ICharacterSpec } from "@/features/pet/parts.js";
import { Character } from "./Character";
import { EarnPointsHint } from "./EarnPointsHint";
import { IconTab } from "./IconTab";
import { CapIcon, FaceIcon, GlassesIcon, HairIcon, HandIcon, LockIcon, ShirtIcon } from "./PetIcons";
import { colorItemId, itemId, itemLabelOf, NEW_GLASSES_COLOR, type TColorSlot, type TSlot } from "@/features/pet/wardrobe";

const TABS = ["머리", "모자", "안경", "옷", "손", "얼굴"] as const;
type TTab = (typeof TABS)[number];
const TAB_ICONS: Record<TTab, (props: { className?: string }) => ReactNode> = { 머리: HairIcon, 모자: CapIcon, 안경: GlassesIcon, 옷: ShirtIcon, 손: HandIcon, 얼굴: FaceIcon };

// 리본이나 줄무늬처럼 두 번째 색이 필요한 파츠로 바꿨는데 아직 색을 고르지 않았으면 이 색으로 그린다.
const DEFAULT_ACCENT = "#e8695a";

/**
 * 캐릭터 꾸미기 고르개. 미리 보기는 화면 위쪽 캐릭터가 맡고, 저장은 부르는 쪽이 한다.
 * canWear가 false인 상점 옷은 목록에서 뺀다. 잠긴 색은 누르면 unlock으로 실타래를 내고 연다
 */
export const CharacterEditor = ({
  spec,
  onChange,
  canWear,
  unlock,
  hasBackHair = true,
}: {
  spec: ICharacterSpec;
  onChange: (spec: ICharacterSpec) => void;
  canWear: (id: string) => boolean;
  /** false면 뒷머리 칸을 숨긴다. 남자 캐릭터는 뒷머리가 없다 */
  hasBackHair?: boolean;
  /** 잠긴 색을 실타래로 연다. 없으면 잠긴 색을 누를 수 없다. onUnlock은 열었으면 true */
  unlock?: { points: number; priceOf: (id: string) => number; onUnlock: (id: string) => Promise<boolean> };
}) => {
  const [tab, setTab] = useState<TTab>("머리");
  const set = (patch: Partial<ICharacterSpec>) => onChange({ ...spec, ...patch });
  const lockedIn = (slot: TSlot) => (name: string) => !canWear(itemId(slot, name));
  const [unlocking, setUnlocking] = useState<{ id: string; color: string; pick: () => void }>();
  const [isUnlocking, setIsUnlocking] = useState(false);
  // 지금 입은 색은 색을 잠그기 전부터 입던 것일 수 있어서 잠그지 않는다.
  const swatches = (slot: TColorSlot, colors: string[], value: string | null | undefined, pick: (color: string) => void) => (
    <Swatches
      colors={colors}
      names={slot === "haircolor" ? HAIR_COLOR_NAMES : CLOTH_COLOR_NAMES}
      value={value}
      isLocked={color => color !== value && !canWear(colorItemId(slot, color))}
      onPick={pick}
      onLocked={unlock && (color => setUnlocking({ id: colorItemId(slot, color), color, pick: () => pick(color) }))}
    />
  );
  const confirmUnlock = async () => {
    if (!unlock || !unlocking) return;
    setIsUnlocking(true);
    const done = await unlock.onUnlock(unlocking.id).finally(() => setIsUnlocking(false));
    if (!done) return;
    unlocking.pick();
    setUnlocking(undefined);
  };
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
  const glassesName = spec.glasses?.[0] ?? "none";
  const heldName = spec.both?.[0] ?? spec.right?.[0] ?? "none";
  const hasBottom = !TOPS_WITHOUT_BOTTOM.has(spec.top[0]);
  // 모자와 후드는 머리를 가려서 머리 모양 아이콘에서는 벗겨 보여 준다.
  const bareHead: Partial<ICharacterSpec> = { hat: undefined, ...(TOPS_COVERING_HAIR.has(spec.top[0]) ? { top: ["long", spec.top[1], spec.top[2]] } : {}) };

  return (
    <>
      <div role="tablist" aria-label="외형 분류" className="flex gap-1 rounded-2xl bg-paper p-1">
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
            <Field label="머리 색">
              {swatches("haircolor", HAIR_COLORS, spec.hair[1], color => set({ hair: [spec.hair[0], color] }))}
            </Field>
            <Field label="앞머리">
              {tiles(hasBackHair ? HAIR_FRONT_LABELS : HAIR_FRONT_LABELS_MALE, spec.hair[0], name => ({ hair: [name, spec.hair[1]] }), CROP.hair, undefined, bareHead)}
            </Field>
            {hasBackHair && (
              <Field label="뒷머리">
                {tiles(HAIR_BACK_LABELS, spec.back?.[0] ?? "none", name => ({ back: name === "none" ? undefined : [name, spec.back?.[1] ?? DEFAULT_ACCENT] }), CROP.back, undefined, bareHead)}
              </Field>
            )}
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
                {swatches("hatcolor", CLOTH_COLORS, spec.hat?.[1], color => set({ hat: [hatName, color, spec.hat?.[2]] }))}
              </Field>
            )}
          </>
        )}
        {tab === "안경" && (
          <>
            <Field label="안경">
              {tiles(
                GLASSES_LABELS,
                glassesName,
                name => ({ glasses: name === "none" ? undefined : [name, spec.glasses?.[1] ?? NEW_GLASSES_COLOR] }),
                CROP.face,
                lockedIn("glasses"),
              )}
            </Field>
            {glassesName !== "none" && (
              <Field label="안경 색">{swatches("glassescolor", CLOTH_COLORS, spec.glasses?.[1], color => set({ glasses: [glassesName, color] }))}</Field>
            )}
          </>
        )}
        {tab === "옷" && (
          <>
            <Field label="상의">
              {tiles(TOP_LABELS, spec.top[0], name => ({ top: [name, spec.top[1], spec.top[2] ?? DEFAULT_ACCENT] }), CROP.body, lockedIn("top"))}
            </Field>
            <Field label="상의 색">
              {swatches("topcolor", CLOTH_COLORS, spec.top[1], color => set({ top: [spec.top[0], color, spec.top[2]] }))}
            </Field>
            <Field label="포인트 색">
              {swatches("accent", CLOTH_COLORS, spec.top[2], color => set({ top: [spec.top[0], spec.top[1], color] }))}
            </Field>
            {hasBottom && (
              <>
                <Field label="하의">
                  {tiles(BOTTOM_LABELS, spec.bottom[0], name => ({ bottom: [name, spec.bottom[1] ?? "#7f9ccb"] }), CROP.body, lockedIn("bottom"))}
                </Field>
                {spec.bottom[0] !== "none" && (
                  <Field label="하의 색">
                    {swatches("bottomcolor", CLOTH_COLORS, spec.bottom[1], color => set({ bottom: [spec.bottom[0], color] }))}
                  </Field>
                )}
              </>
            )}
            <Field label="신발 색">
              {swatches("shoes", CLOTH_COLORS, spec.shoes ?? "#ffffff", color => set({ shoes: color }))}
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
                  names={CLOTH_COLOR_NAMES}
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
          </>
        )}
      </div>
      {unlocking && unlock && (
        <Modal label="색 열기" title={`${josa(itemLabelOf(unlocking.id), "을", "를")} 열까요?`} onClose={() => !isUnlocking && setUnlocking(undefined)}>
          <div className="flex items-center gap-3">
            <span className="size-12 shrink-0 rounded-full border-2 border-ink/70" style={{ background: unlocking.color }} />
            <p className="text-[0.9rem] break-keep text-muted">한 번 열면 이 칸에서 계속 쓸 수 있어요</p>
          </div>
          <p className="mt-3 flex items-center justify-between rounded-2xl bg-paper px-4 py-3 text-[0.9rem] tabular-nums">
            <span className="text-muted">지금 실타래</span>
            <span className="flex items-center gap-0.5">
              <YarnIcon className="size-4" />
              {unlock.points.toLocaleString("ko-KR")}
            </span>
          </p>
          <Button
            variant="primary"
            disabled={isUnlocking || unlock.points < unlock.priceOf(unlocking.id)}
            onClick={() => void confirmUnlock()}
            className="mt-4 h-12 w-full gap-1"
          >
            {unlock.points < unlock.priceOf(unlocking.id)
              ? `실타래가 ${(unlock.priceOf(unlocking.id) - unlock.points).toLocaleString("ko-KR")}개 모자라요`
              : isUnlocking
                ? "여는 중"
                : (
                  <>
                    <YarnIcon className="size-4" />
                    {unlock.priceOf(unlocking.id).toLocaleString("ko-KR")}로 열기
                  </>
                )}
          </Button>
          {unlock.points < unlock.priceOf(unlocking.id) && <EarnPointsHint />}
        </Modal>
      )}
    </>
  );
};

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="mt-3">
    <p className="mb-1.5 px-0.5 text-[0.8rem] text-muted">{label}</p>
    {children}
  </div>
);

// 아이콘에서 보여 줄 부분(SVG viewBox). 캐릭터 그림판은 200 x 220이고 얼굴 가운데가 x = 100이다.
const CROP = {
  hair: "8 -14 184 162",
  head: "4 -36 192 192",
  back: "-10 -24 220 220",
  body: "36 104 128 128",
  hand: "-4 24 208 208",
  face: "44 58 112 72",
};

const TILE_HEIGHT = 56;
const tileWidthOf = (crop: string) => {
  const [, , w = 1, h = 1] = crop.split(" ").map(Number);
  return Math.round((TILE_HEIGHT * w) / h);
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
    {/* 갖고 있지 않은 상점 옷은 상점에서만 보여 준다. 이미 입고 있는 것은 산 기록이 없어도 남겨서 고른 칸이 비지 않게 한다. */}
    {Object.entries(labels).flatMap(([name, label]) => {
      const locked = isLocked?.(name) ?? false;
      if (locked && value !== name) return [];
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
            <Character spec={previewOf(name)} label={label} size={tileWidthOf(crop)} plain crop={crop} />
          </span>
          <span className={cx("w-full truncate text-center text-[0.75rem]", isOn ? "font-bold" : locked ? "text-muted" : "")}>{label}</span>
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

// 버튼 사이 gap-2만큼 누르는 자리를 사방으로 넓혀서, 넓힌 자리가 이웃 버튼의 보이는 곳까지 덮지 않는다.
const Swatches = ({
  colors,
  names,
  value,
  isLocked,
  onPick,
  onLocked,
}: {
  colors: string[];
  /** 색 값마다 읽어 줄 이름 */
  names: Record<string, string>;
  value: string | null | undefined;
  isLocked?: (color: string) => boolean;
  onPick: (color: string) => void;
  /** 잠긴 색을 눌렀을 때. 없으면 잠긴 색은 누를 수 없다 */
  onLocked?: (color: string) => void;
}) => (
  <div className="flex flex-wrap gap-2">
    {colors.map(color => {
      const locked = isLocked?.(color) ?? false;
      return (
        <button
          key={color}
          type="button"
          aria-label={locked ? `${names[color] ?? "다른 색"}, 실타래로 열어야 해요` : (names[color] ?? "다른 색")}
          aria-pressed={value === color}
          disabled={locked && !onLocked}
          onClick={() => (locked ? onLocked?.(color) : onPick(color))}
          className={cx(
            "flex size-8 items-center justify-center rounded-full border border-ink/20 active:opacity-60",
            TAP_AREA,
            value === color && "ring-2 ring-ink ring-offset-2 ring-offset-card",
          )}
          style={{ background: color }}
        >
          {locked && <LockIcon className="size-3.5 opacity-70" />}
        </button>
      );
    })}
  </div>
);
