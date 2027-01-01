import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { daysOf, goalOf, harvestsOf, isGrown, plantLabelOf, seedOf, STAGE_LABELS, stageOf, type IGarden, type IGardenSeed } from "@/features/pet/meet/garden";
import type { TGardenView } from "@/features/pet/meet/useGarden";
import { useHarvestGardenMutation, usePickSeedMutation, useWaterGardenMutation } from "@/features/pet/mutations";
import { useGardenQuery } from "@/features/pet/queries";
import { formatWrittenDay } from "@/shared/lib/dates";
import { errorText } from "@/shared/lib/errorText";
import { haptic } from "@/shared/lib/haptics";
import { josa } from "@/shared/lib/josa";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { LoadState } from "@/shared/ui/LoadState";
import { BackIcon, cx, TAP_AREA_Y } from "@/shared/ui/ui";
import { DropIcon, GardenPicture, PlantIcon } from "./GardenIcons";
import { ClaimedIcon } from "./PetIcons";
import { YarnCount } from "./shop/YarnCount";

const BUTTON = "game-key h-12 w-full rounded-full text-[1rem] font-bold [--key:#ffb65c] disabled:opacity-60";
/** 아직 거두지 못했거나 심을 수 없는 것은 윤곽만 보인다 */
const SHADOW = "opacity-20 brightness-0 dark:opacity-30 dark:invert";

interface IGardenSheetProps {
  view: TGardenView;
  partnerName: string;
  onView: (view: TGardenView) => void;
  /** 물을 주면 부르고, 시트가 닫힌다 */
  onWatered: () => void;
  onClose: () => void;
}

/** 둘이 키우는 텃밭. 지금 키우는 것과 오늘 물을 줬는지, 지금까지 거둔 것이 보이고, 물 주기와 거두기와 씨앗 바꾸기를 여기서 한다 */
export const GardenSheet = ({ view, partnerName, onView, onWatered, onClose }: IGardenSheetProps) => {
  const query = useGardenQuery();
  const garden = query.data;
  const isPicking = view === "seeds" && !!garden && garden.growth === 0;
  const bodyRef = useRef<HTMLDivElement>(null);
  // 두 쪽이 시트의 스크롤을 같이 써서, 앞쪽에서 내린 자리가 남으면 제목이 가려진다.
  useLayoutEffect(() => {
    const scroller = bodyRef.current?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, [isPicking]);
  return (
    <BottomSheet label="텃밭" onClose={onClose} onBack={isPicking ? () => onView("garden") : undefined}>
      {close => (
        <div ref={bodyRef}>
          {!garden ? (
            <>
              <h2 className="px-1 text-[1.05rem] font-bold">텃밭</h2>
              <LoadState query={query} />
            </>
          ) : isPicking ? (
            <SeedList garden={garden} onBack={() => onView("garden")} />
          ) : (
            <GardenView
              garden={garden}
              partnerName={partnerName}
              onPickSeed={() => {
                haptic("selection");
                onView("seeds");
              }}
              onWatered={() => {
                onWatered();
                close();
              }}
              onHarvested={close}
            />
          )}
        </div>
      )}
    </BottomSheet>
  );
};

interface IGardenViewProps {
  garden: IGarden;
  partnerName: string;
  onPickSeed: () => void;
  onWatered: () => void;
  onHarvested: () => void;
}

const GardenView = ({ garden, partnerName, onPickSeed, onWatered, onHarvested }: IGardenViewProps) => {
  const water = useWaterGardenMutation();
  const harvest = useHarvestGardenMutation();
  const { plant, growth, watered, last, plants } = garden;
  const goal = goalOf(garden);
  const isDone = isGrown(garden);
  const stage = stageOf(growth, goal);
  const error = isDone ? harvest.error : water.error;
  const total = harvestsOf(garden);
  // 마친 뒤에는 단추가 다음 할 일로 바뀐 채 시트가 내려간다. 두 번 누른 손가락이 그것까지 누르지 않게 막는다.
  const isLeaving = water.isSuccess || harvest.isSuccess;
  return (
    <div className="pb-1">
      <div className="flex items-baseline justify-between gap-3 px-1 pb-2">
        <h2 className="text-[1.05rem] font-bold">텃밭</h2>
        {total > 0 && (
          <p className="text-[0.85rem] font-bold text-muted tabular-nums">
            지금까지 <span className="text-[1.15rem] text-ink">{total}</span>번 거뒀어요
          </p>
        )}
      </div>
      {/* 눕힌 화면에서는 물 주기와 거두기가 밭 아래로 밀리지 않게 옆에 둔다. */}
      <div className="lying:grid lying:grid-cols-2 lying:items-center lying:gap-3">
        <section aria-label="지금 키우는 것" className="game-tile game-corner mx-1 overflow-hidden">
          <GardenPicture plant={plant} growth={growth} goal={goal} isWet={watered.mine || watered.partner} className="h-[clamp(4rem,17dvh,9rem)] w-full lying:h-24 bg-[#dcf0fb] [--doodle-ink:#4a332b]" />
          <div className="border-t-[1.5px] border-(--game-line) px-3.5 pt-2.5 pb-3">
            <div className="flex items-center gap-2">
              <p className="text-[1.1rem] leading-snug font-bold">{plantLabelOf(plant)}</p>
              <span className="rounded-full bg-[#cfe8b4] px-2 text-[0.74rem] leading-5 font-bold text-[#36592a]">{STAGE_LABELS[stage]}</span>
              {growth === 0 ? (
                <button type="button" onClick={onPickSeed} className={cx("game-key ml-auto h-8 shrink-0 rounded-full px-3.5 text-[0.82rem] font-bold", TAP_AREA_Y)}>
                  씨앗 바꾸기
                </button>
              ) : (
                <p className="ml-auto shrink-0 text-[0.88rem] font-bold text-muted tabular-nums">
                  <span className="sr-only">자란 정도 </span>
                  <span className="text-[1.1rem] text-ink">{growth}</span> / {goal}
                </p>
              )}
            </div>
            <div aria-hidden className="game-track mt-2 h-3.5 p-0.5">
              <div className="game-fill h-full min-w-2.5 transition-[width] duration-500" style={{ "--fill": isDone ? "#f6cf5f" : "#8cc4ee", width: `${(growth / goal) * 100}%` } as CSSProperties} hidden={growth === 0} />
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-1 text-[0.85rem] leading-snug break-keep text-muted">
              {isDone ? "거두면" : "다 자란 것을 거두면"} 둘 다
              <span className="inline-flex items-center">
                <YarnCount value={seedOf(garden, plant)?.reward ?? 0} iconClassName="size-4.5" className="font-bold text-ink" />
                개를
              </span>
              받아요
            </p>
          </div>
        </section>
        <div>
          {!isDone && (
            <ul aria-label="오늘 물 주기" className="mt-2.5 grid grid-cols-2 gap-2 px-1 lying:mt-0">
              <WaterCell name="나" isWatered={watered.mine} />
              <WaterCell name={partnerName} isWatered={watered.partner} />
            </ul>
          )}

          {error && (
            <p role="alert" className="mt-2 px-2 text-[0.85rem] break-keep text-thread">
              {errorText(error)}
            </p>
          )}
          <div className="px-1 pt-3">
            {isDone ? (
              <button
                type="button"
                disabled={harvest.isPending || isLeaving}
                onClick={() => harvest.mutate(garden.round, { onSuccess: onHarvested, onError: () => haptic("error") })}
                className={BUTTON}
              >
                {harvest.isPending ? "거두는 중" : "거두기"}
              </button>
            ) : watered.mine ? (
              <p className="rounded-2xl border-2 border-dashed border-line px-3 py-3 text-center text-[0.92rem] leading-snug font-bold break-keep">오늘은 물을 줬어요. 내일 또 줄 수 있어요</p>
            ) : (
              <button
                type="button"
                disabled={water.isPending || isLeaving}
                onClick={() =>
                  water.mutate(undefined, {
                    onSuccess: () => {
                      haptic("success");
                      onWatered();
                    },
                    onError: () => haptic("error"),
                  })
                }
                className={BUTTON}
              >
                {water.isPending ? "물 주는 중" : "물 주기"}
              </button>
            )}
          </div>

          {!isDone && (
            <p className="mt-2 px-2 text-[0.8rem] leading-snug break-keep text-muted">
              {watered.mine && watered.partner ? "오늘은 둘 다 물을 줘서 더 많이 자랐어요." : "하루에 한 번씩 줄 수 있고, 같은 날 둘 다 주면 더 많이 자라요. 쉬어도 시들지 않아요."}
            </p>
          )}
        </div>
      </div>

      <section aria-label="지금까지 키운 것" className="px-1 pt-4">
        <h3 className="px-1 text-[0.95rem] font-bold">지금까지 키운 것</h3>
        <ul className="mt-1.5 grid grid-cols-3 gap-2">
          {plants.map(seed => (
            <GrownCell key={seed.id} seed={seed} total={total} />
          ))}
        </ul>
        {last && (
          <p className="mt-2 px-1 text-[0.8rem] leading-snug break-keep text-muted">
            마지막으로 {last.mine ? "내가" : josa(partnerName, "이", "가")} {formatWrittenDay(last.at)}에 {josa(plantLabelOf(last.plant), "을", "를")} 거뒀어요
          </p>
        )}
      </section>
    </div>
  );
};

const WaterCell = ({ name, isWatered }: { name: string; isWatered: boolean }) => (
  <li className={cx("game-tile game-corner flex min-w-0 items-center gap-2 py-2 pr-3 pl-2", isWatered && "game-float [--tile:#dcedfa]")}>
    <DropIcon isEmpty={!isWatered} className={cx("size-9 shrink-0", !isWatered && "opacity-55")} />
    <span className="min-w-0">
      <span className="block truncate text-[0.92rem] leading-tight font-bold">{name}</span>
      <span className={cx("block text-[0.78rem] leading-snug break-keep", !isWatered && "text-muted")}>{isWatered ? "오늘 물을 줬어요" : "아직 안 줬어요"}</span>
    </span>
  </li>
);

const GrownCell = ({ seed: { id, count, opensAt }, total }: { seed: IGardenSeed; total: number }) => {
  const isLocked = opensAt > total;
  return (
    <li className="game-tile game-corner flex min-w-0 flex-col items-center px-1 pt-2 pb-2 text-center">
      <span aria-hidden className={cx("flex size-14 items-center justify-center rounded-2xl [--doodle-ink:#4a332b]", count > 0 ? "bg-[#fdf3e6]" : "bg-ink/6")}>
        <PlantIcon plant={id} className={cx("size-11", count === 0 && SHADOW)} />
      </span>
      <span className={cx("mt-1 text-[0.85rem] leading-tight font-bold", count === 0 && "text-muted")}>{plantLabelOf(id)}</span>
      <span className="mt-0.5 text-[0.76rem] leading-tight break-keep text-muted tabular-nums">{count > 0 ? `${count}번 거뒀어요` : isLocked ? `${opensAt}번 거두면 열려요` : "아직이에요"}</span>
    </li>
  );
};

/** 심을 씨앗을 고르는 쪽. 물을 주기 전까지는 몇 번이든 바꾼다 */
const SeedList = ({ garden, onBack }: { garden: IGarden; onBack: () => void }) => {
  const pick = usePickSeedMutation();
  const total = harvestsOf(garden);
  return (
    <div className="pb-1">
      <div className="flex items-center gap-1 pb-1">
        <button type="button" aria-label="텃밭으로 돌아가기" onClick={onBack} className="-ml-1.5 flex size-11 shrink-0 items-center justify-center rounded-full active:opacity-60">
          <BackIcon />
        </button>
        <h2 className="text-[1.05rem] font-bold">어떤 씨앗을 심을까요?</h2>
      </div>
      <p className="px-2 pb-2 text-[0.82rem] leading-snug break-keep text-muted">물을 주기 전까지는 바꿀 수 있어요. 오래 키우는 것일수록 실타래를 많이 받아요.</p>
      {pick.error && (
        <p role="alert" className="px-2 pb-2 text-[0.85rem] break-keep text-thread">
          {errorText(pick.error)}
        </p>
      )}
      <ul className="flex flex-col gap-2 px-1">
        {garden.plants.map(seed => (
          <li key={seed.id}>
            <SeedRow
              seed={seed}
              garden={garden}
              total={total}
              isPending={pick.isPending}
              onPick={() => {
                haptic("selection");
                if (seed.id === garden.plant) return onBack();
                pick.mutate({ round: garden.round, plant: seed.id }, { onSuccess: onBack, onError: () => haptic("error") });
              }}
            />
          </li>
        ))}
      </ul>
    </div>
  );
};

const SeedRow = ({ seed, garden, total, isPending, onPick }: { seed: IGardenSeed; garden: IGarden; total: number; isPending: boolean; onPick: () => void }) => {
  const isLocked = seed.opensAt > total;
  const isPicked = seed.id === garden.plant;
  return (
    <button
      type="button"
      disabled={isLocked || isPending}
      aria-pressed={isPicked}
      onClick={onPick}
      className={cx("game-tile game-corner flex w-full items-center gap-3 py-2 pr-3.5 pl-2.5 text-left", isPicked && "game-picked", !isLocked && "active:scale-[0.98]")}
    >
      <PlantIcon plant={seed.id} className={cx("size-12 shrink-0", isLocked && SHADOW)} />
      <span className="min-w-0 flex-1">
        <span className={cx("block text-[1rem] leading-snug font-bold", isLocked && "text-muted")}>{plantLabelOf(seed.id)}</span>
        <span className="block text-[0.8rem] leading-snug break-keep text-muted">
          {isLocked ? `둘이 ${seed.opensAt}번 거두면 열려요. 지금 ${total}번 거뒀어요` : `둘이 날마다 물을 주면 ${daysOf(seed, garden)}일 걸려요`}
        </span>
      </span>
      {isPicked && <ClaimedIcon className="size-6 shrink-0" />}
      <YarnCount value={seed.reward} className={cx("shrink-0 text-[0.95rem] font-bold", isLocked && "text-muted")} />
    </button>
  );
};
