import { useEffect, useRef, useState, type CSSProperties, type Ref } from "react";
import { FIND_KINDS, FIND_SET_REWARD, FIND_TIERS, FIND_TOTAL, findKindAt, findWordsOf, foundCountOf, type IFind, type IFindItem, type IFindKind, type TFindId } from "@/features/pet/meet/finds";
import { venueLabelOf, type TVenueId } from "@/features/pet/meet/venues";
import { useMeetFinds } from "@/features/pet/queries";
import { OWN_SOUND } from "@/features/pet/sound/usePetSound";
import { formatWrittenDay } from "@/shared/lib/dates";
import { haptic } from "@/shared/lib/haptics";
import { josa, josaRo } from "@/shared/lib/josa";
import { BottomSheet } from "@/shared/ui/BottomSheet";
import { LoadState } from "@/shared/ui/LoadState";
import { cx } from "@/shared/ui/ui";
import { EmptyBasketIcon, FindArt } from "./FindArt";
import { TierTag } from "./FindCard";
import { ClaimedIcon } from "./PetIcons";
import { YarnCount } from "./shop/YarnCount";

interface IGoProps {
  /** 내가 지금 있는 장소 */
  here: TVenueId;
  partnerName: string;
  /** 지금 있는 장소면 찾는 곳까지 걸어간다 */
  onGo: (venue: TVenueId) => void;
}

const scrollWay = (): ScrollBehavior => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

/**
 * 줍도감. 만나기에서 찾은 것을 종류마다 한 칸으로 늘어놓고, 지금 있는 장소의 것을 맨 위에 둔다.
 * 못 찾은 것은 윤곽만 보이고, 누르면 그 칸 아래에 자세히 나온다. 위의 모아 보기를 누르면 그 종류로 내려간다
 */
export const FindSheet = ({ onClose, onGo, ...place }: IGoProps & { onClose: () => void }) => {
  const query = useMeetFinds();
  const finds = query.data;
  const [pickedId, setPickedId] = useState<TFindId>();
  const pick = (id: TFindId) => {
    haptic("selection");
    setPickedId(prev => (prev === id ? undefined : id));
  };
  const count = finds ? foundCountOf(finds) : 0;
  const hereKind = findKindAt(place.here);
  const shelves: readonly IFindKind[] = hereKind ? [hereKind, ...FIND_KINDS.filter(kind => kind.venue !== hereKind.venue)] : FIND_KINDS;
  const shelfRefs = useRef(new Map<string, HTMLElement>());
  const jump = (kind: IFindKind) => {
    haptic("selection");
    shelfRefs.current.get(kind.venue)?.scrollIntoView({ block: "start", behavior: scrollWay() });
  };
  return (
    <BottomSheet label="줍도감" onClose={onClose}>
      {close => {
        const go = (venue: TVenueId) => {
          haptic("selection");
          onGo(venue);
          close();
        };
        return (
          <>
            <div className="sticky -top-px z-10 -mx-4 bg-card px-5 pt-px pb-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[1.05rem] font-bold">줍도감</h2>
                {finds && (
                  <p className="text-[0.95rem] font-bold text-muted tabular-nums">
                    <span className="text-[1.25rem] text-ink">{count}</span> / {FIND_TOTAL}
                  </p>
                )}
              </div>
              {finds && (
                <div aria-hidden className="game-track mt-1 h-3 overflow-hidden p-0.5">
                  <div className="game-fill h-full min-w-2" style={{ "--fill": "#8fcf9a", width: `${(count / FIND_TOTAL) * 100}%` } as CSSProperties} hidden={count === 0} />
                </div>
              )}
            </div>
            {!finds ? (
              <LoadState query={query} />
            ) : (
              <div className="flex flex-col gap-3 pt-0.5 pb-1">
                {count === 0 ? (
                  <EmptyNote {...place} hereKind={hereKind} onGo={go} />
                ) : (
                  <p className="px-1 text-[0.82rem] leading-snug break-keep text-muted">
                    {count === FIND_TOTAL ? "둘이 같이 모두 모았어요!" : `처음 찾으면 실타래를 받고, 한 종류를 다 모으면 ${FIND_SET_REWARD}개를 더 받아요.`}
                  </p>
                )}
                <div className="grid grid-cols-7 gap-x-0.5 gap-y-2 max-[359px]:grid-cols-5">
                  {FIND_KINDS.map(kind => (
                    <KindKey key={kind.venue} kind={kind} finds={finds} isHere={kind.venue === place.here} onJump={() => jump(kind)} />
                  ))}
                </div>
                {shelves.map(kind => (
                  <KindShelf
                    key={kind.venue}
                    ref={shelf => {
                      if (shelf) shelfRefs.current.set(kind.venue, shelf);
                      else shelfRefs.current.delete(kind.venue);
                    }}
                    kind={kind}
                    finds={finds}
                    pickedId={pickedId}
                    onPick={pick}
                    {...place}
                    onGo={go}
                  />
                ))}
              </div>
            )}
          </>
        );
      }}
    </BottomSheet>
  );
};

const GoButton = ({ venue, here, partnerName, onGo }: IGoProps & { venue: TVenueId }) => (
  <button type="button" {...OWN_SOUND} onClick={() => onGo(venue)} className="game-key h-11 shrink-0 rounded-full px-4 text-[0.88rem] font-bold [--key:#ffb65c]">
    {venue === here ? "찾으러" : josaRo(venueLabelOf(venue, partnerName))} 가기
  </button>
);

/** 여기에서도 찾을 수 있으면 다른 장소로 보내지 않는다 */
const EmptyNote = ({ hereKind, ...place }: IGoProps & { hereKind: IFindKind | undefined }) => (
  <div className="flex items-center gap-3 px-1 pb-1">
    <EmptyBasketIcon className="size-20 shrink-0" />
    <div className="min-w-0">
      <p className="text-[1rem] font-bold">아직 바구니가 비었어요</p>
      <p className="mt-0.5 mb-2 text-[0.85rem] leading-snug break-keep text-muted">{hereKind?.hint ?? "조개를 줍거나 꽃을 구경하면 나와요"}. 둘이 같이 모으고, 처음 찾으면 실타래도 받아요.</p>
      <GoButton venue={hereKind?.venue ?? "beach"} {...place} />
    </div>
  </div>
);

const progressOf = ({ items }: IFindKind, finds: readonly IFind[]) => {
  const found = items.filter(({ id }) => finds.some(({ item }) => item === id));
  return { found, isDone: found.length === items.length };
};

/** 못 찾은 것은 윤곽만 보여 준다 */
const ShadedArt = ({ id, isFound }: { id: TFindId; isFound: boolean }) => (
  <span className={cx("size-full", !isFound && "opacity-20 brightness-0 dark:opacity-30 dark:invert")}>
    <FindArt id={id} className="size-full" />
  </span>
);

/** 모아 보기의 한 칸. 그 종류에서 처음 찾은 것과 모은 수를 보여 준다 */
const KindKey = ({ kind, finds, isHere, onJump }: { kind: IFindKind; finds: readonly IFind[]; isHere: boolean; onJump: () => void }) => {
  const { found, isDone } = progressOf(kind, finds);
  return (
    <button type="button" aria-label={`${kind.label}, ${kind.items.length}개 중 ${found.length}개${isHere ? ", 지금 있는 곳" : ""}`} onClick={onJump} className="flex min-w-0 flex-col items-center game-corner py-1 active:scale-95">
      <span aria-hidden className={cx("relative flex size-10 items-center justify-center rounded-2xl p-1 [--doodle-ink:var(--game-line-day)]", found.length > 0 ? "bg-[#fdf3e6]" : "bg-ink/6", isHere && "game-tile game-picked")}>
        <ShadedArt id={(found[0] ?? kind.items[0]!).id} isFound={found.length > 0} />
        {isDone && <ClaimedIcon className="absolute -right-1.5 -bottom-1.5 size-4.5" />}
      </span>
      <span aria-hidden className={cx("mt-1 text-[0.74rem] leading-tight font-bold tabular-nums", !isDone && "text-muted")}>
        {found.length}/{kind.items.length}
      </span>
    </button>
  );
};

const KindShelf = ({
  ref,
  kind,
  finds,
  pickedId,
  onPick,
  ...place
}: IGoProps & { ref: Ref<HTMLElement>; kind: IFindKind; finds: readonly IFind[]; pickedId: TFindId | undefined; onPick: (id: TFindId) => void }) => {
  const findOf = (id: TFindId) => finds.find(({ item }) => item === id);
  const { found, isDone } = progressOf(kind, finds);
  const picked = kind.items.find(({ id }) => id === pickedId);
  return (
    <section ref={ref} aria-label={kind.label} className="game-tile game-corner scroll-mt-16 px-2 pt-2.5 pb-2">
      <div className="flex items-center gap-1 px-1.5 pb-1.5">
        <h3 className="text-[0.92rem] font-bold">{kind.label}</h3>
        {isDone && <ClaimedIcon className="size-5" />}
        {kind.venue === place.here && <span className="ml-1 rounded-full bg-[#ffd9a3] px-2 text-[0.72rem] leading-5 font-bold text-[#6b4300]">지금 있는 곳</span>}
        <span className={cx("ml-auto text-[0.8rem] font-bold tabular-nums", isDone ? "text-ink" : "text-muted")}>{isDone ? "다 모았어요" : `${found.length} / ${kind.items.length}`}</span>
      </div>
      <div className="flex gap-1">
        {kind.items.map(item => (
          <FindCell key={item.id} item={item} find={findOf(item.id)} isPicked={item.id === pickedId} onPick={() => onPick(item.id)} />
        ))}
      </div>
      {picked && <FindDetail key={picked.id} item={picked} kind={kind} find={findOf(picked.id)} {...place} />}
    </section>
  );
};

const FindCell = ({ item: { id, name, tier }, find, isPicked, onPick }: { item: IFindItem; find: IFind | undefined; isPicked: boolean; onPick: () => void }) => (
  <button
    type="button"
    aria-expanded={isPicked}
    aria-label={find ? `${name}, ${find.count}번 ${findWordsOf(id).done}` : `아직 못 ${findWordsOf(id).done}, ${FIND_TIERS[tier].label}`}
    onClick={onPick}
    className={cx("flex min-w-0 flex-1 flex-col items-center game-corner pt-1 pb-1.5 active:scale-95", isPicked && "game-tile game-picked")}
  >
    <span aria-hidden className={cx("flex aspect-square w-[calc(100%-0.5rem)] max-w-16 items-center justify-center rounded-2xl p-1 [--doodle-ink:var(--game-line-day)]", find ? (tier === "rare" ? "bg-[#f9e8b8]" : "bg-[#fdf3e6]") : "bg-ink/6")}>
      <ShadedArt id={id} isFound={!!find} />
    </span>
    <span aria-hidden className={cx("mt-1 max-w-full truncate text-[0.74rem] leading-tight font-bold", !find && "text-muted")}>
      {find ? name : "???"}
    </span>
    <span aria-hidden className="mt-0.5 flex h-4.5 items-center">
      {find ? <span className="text-[0.74rem] font-bold text-muted tabular-nums">×{find.count}</span> : <TierTag tier={tier} />}
    </span>
  </button>
);

const FindDetail = ({ item: { id, name, tier }, kind, find, ...place }: IGoProps & { item: IFindItem; kind: IFindKind; find: IFind | undefined }) => {
  const ref = useRef<HTMLDivElement>(null);
  const words = findWordsOf(id);
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest", behavior: scrollWay() });
  }, []);
  return (
    <div ref={ref} role="status" className="mx-1 mt-2 mb-1 flex scroll-mb-4 items-center gap-2 max-[359px]:flex-col max-[359px]:items-stretch border-t-2 border-dashed border-line pt-2.5 motion-safe:animate-[fade-in_180ms_ease-out]">
      <div className="min-w-0 flex-1 text-[0.85rem] leading-snug break-keep">
        <p className="flex items-center gap-1.5 pb-0.5">
          <span className="text-[1rem] font-bold">{find ? name : `아직 못 ${words.done}`}</span>
          <TierTag tier={tier} />
        </p>
        {find ? (
          <>
            <p>
              {find.mine ? "내가" : josa(place.partnerName, "이", "가")} {formatWrittenDay(find.firstAt)}에 처음 {words.done}
            </p>
            <p className="text-muted">지금까지 {find.count}번 {words.done}</p>
          </>
        ) : (
          <>
            <p>{kind.hint}</p>
            <p className="flex flex-wrap items-center text-muted">
              {words.first}
              <YarnCount value={FIND_TIERS[tier].reward} iconClassName="size-4" className="mx-1 font-bold text-ink" />
              개를 받아요
            </p>
          </>
        )}
      </div>
      {!find && <GoButton venue={kind.venue} {...place} />}
    </div>
  );
};
