import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type TransitionEvent } from "react";
import type { TFoodCategory } from "@/features/foods/api";
import { buildReel, filterFoodsByCategories, REEL_START_INDEX, REEL_WINNER_INDEX, reelOffset, type IFoodCategoryOption, type INumberedFood } from "@/features/foods/foods";
import { haptic } from "@/shared/lib/haptics";
import { Button, CheckIcon, cx, Modal, TAP_AREA_ROW } from "@/shared/ui/ui";
import { FoodCategorySelect } from "./FoodCategorySelect";

const CARD = 88;
const GAP = 8;
const SPIN_MS = 4800;
// 후보가 하나면 무엇이 나올지 뻔해서 짧게 돌린다.
const SHORT_SPIN_MS = 900;
// 카드가 이보다 빠르게 지나가면 흐리게 그려서 빠르게 흘러가는 느낌을 낸다(px/ms).
const BLUR_FROM = 1.2;

const CONFETTI_COLORS = ["var(--color-thread)", "var(--color-male)", "var(--color-female)", "#f2b134", "#4a9a52", "#9b6fd1"];

const makeConfetti = () =>
  Array.from({ length: 36 }, (_, i) => {
    const angle = (i / 36) * Math.PI * 2 + Math.random() * 0.3;
    const power = 70 + Math.random() * 90;
    return {
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      round: i % 3 === 0,
      size: 5 + Math.random() * 5,
      delay: Math.random() * 120,
      style: {
        "--dx": `${Math.cos(angle) * power}px`,
        "--dy": `${Math.sin(angle) * power * 0.7 - 40}px`,
        "--fall": `${90 + Math.random() * 70}px`,
        "--rot": `${(Math.random() - 0.5) * 900}deg`,
      } as CSSProperties,
    };
  });

const pickOne = (items: INumberedFood[]) => items[Math.floor(Math.random() * items.length)];

const newReel = (items: INumberedFood[], first?: INumberedFood) => {
  const winner = pickOne(items);
  return winner ? buildReel(items, winner, first) : [];
};

/**
 * 먹도감에서 무엇을 먹을지 카드 띠를 흘려서 하나 뽑는다. 기본은 아직 안 먹은 음식 중에서 뽑는다.
 * 뽑은 음식의 창은 이 창 위에 띄워서, 닫고 돌아와도 뽑은 결과가 남는다
 */
export const FoodPicker = ({
  items,
  categoryOptions,
  initialCategories,
  onOpen,
  onShowPlace,
  onClose,
}: {
  items: INumberedFood[];
  categoryOptions: IFoodCategoryOption[];
  /** 목록에서 켜 둔 카테고리. 그대로 이어받아 연다 */
  initialCategories: TFoodCategory[];
  onOpen: (food: INumberedFood) => void;
  onShowPlace: (food: INumberedFood) => void;
  onClose: () => void;
}) => {
  const [includeEaten, setIncludeEaten] = useState(false);
  const [categories, setCategories] = useState(initialCategories);
  const pool = includeEaten ? items : items.filter(item => item.eatenOn === null);
  const candidates = filterFoodsByCategories(pool, categories);
  const [reel, setReel] = useState(() => newReel(candidates));
  const [x, setX] = useState<number>();
  const [target, setTarget] = useState<number>();
  const [moving, setMoving] = useState(false);
  // 뽑기를 누른 뒤 띠가 출발하기 전 한 프레임 동안도 다시 누르지 못하게 target까지 본다.
  const isBusy = moving || target !== undefined;
  const [picked, setPicked] = useState<INumberedFood>();
  // 뽑은 음식을 위에 띄운 창에서 지웠으면 결과도 지운다.
  const result = picked && items.find(item => item.id === picked.id);
  const spinMs = candidates.length === 1 ? SHORT_SPIN_MS : SPIN_MS;
  // 결과가 나올 때마다 늘려서 꽃가루와 문구 효과를 처음부터 다시 튼다.
  const [burst, setBurst] = useState(0);
  const confetti = useMemo(() => (burst > 0 ? makeConfetti() : []), [burst]);
  const viewportRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);

  const startOffset = () => reelOffset(REEL_START_INDEX, viewportRef.current?.clientWidth ?? 0, CARD, GAP);

  // 처음 열 때와 조건을 바꿔 띠를 새로 깔 때 출발 자리에 놓는다. 후보가 없다가 생기면 띠가 그제야 그려져서 그린 뒤에 잰다.
  useLayoutEffect(() => {
    if (x === undefined && viewportRef.current) setX(startOffset());
  });

  // 출발 자리를 그린 다음 프레임에 목표로 옮겨야 transition이 출발 자리부터 흐른다.
  useEffect(() => {
    if (target === undefined) return;
    stripRef.current?.getBoundingClientRect();
    setMoving(true);
    setX(target);
    setTarget(undefined);
  }, [target]);

  // 띠가 흐르는 동안 가운데를 지나는 카드마다 햅틱을 울리고, 빠를수록 흐리게 그린다.
  useEffect(() => {
    const strip = stripRef.current;
    const viewport = viewportRef.current;
    if (!moving || !strip || !viewport) return;
    let frame = 0;
    let last = { x: new DOMMatrix(getComputedStyle(strip).transform).m41, at: performance.now() };
    let lastCard = Math.floor((viewport.clientWidth / 2 - last.x) / (CARD + GAP));
    let lastTick = 0;
    const step = (now: number) => {
      const current = new DOMMatrix(getComputedStyle(strip).transform).m41;
      const speed = Math.abs(current - last.x) / Math.max(now - last.at, 1);
      strip.style.filter = speed > BLUR_FROM ? `blur(${Math.min((speed - BLUR_FROM) * 1.5, 3).toFixed(1)}px)` : "";
      const card = Math.floor((viewport.clientWidth / 2 - current) / (CARD + GAP));
      if (card !== lastCard && now - lastTick > 45) {
        haptic("selection");
        lastTick = now;
      }
      lastCard = card;
      last = { x: current, at: now };
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      strip.style.filter = "";
    };
  }, [moving]);

  const changeFilter = (nextIncludeEaten: boolean, nextCategories: TFoodCategory[]) => {
    setIncludeEaten(nextIncludeEaten);
    setCategories(nextCategories);
    setReel(newReel(filterFoodsByCategories(nextIncludeEaten ? items : items.filter(item => item.eatenOn === null), nextCategories)));
    setPicked(undefined);
    setX(undefined);
  };

  const spin = () => {
    if (isBusy) return;
    const winner = pickOne(candidates);
    const viewport = viewportRef.current;
    if (!winner || !viewport) return;
    // 지금 가운데 있는 카드에서 출발해서, 띠를 새로 깔아도 화면이 튀지 않는다.
    setReel(buildReel(candidates, winner, result ?? reel[REEL_START_INDEX]));
    setPicked(undefined);
    setX(startOffset());
    setTarget(reelOffset(REEL_WINNER_INDEX, viewport.clientWidth, CARD, GAP, Math.random() - 0.5));
    haptic("light");
  };

  // 흐려졌던 카드가 다시 밝아지는 transition도 여기까지 올라와서, 띠가 다 흐른 것만 받는다.
  const finish = (event: TransitionEvent<HTMLDivElement>) => {
    if (!moving || event.target !== event.currentTarget || event.propertyName !== "transform") return;
    setMoving(false);
    setPicked(reel[REEL_WINNER_INDEX]);
    setBurst(count => count + 1);
    haptic("heavy");
    window.setTimeout(() => haptic("success"), 120);
  };

  return (
    <Modal label="랜덤 뽑기" title="오늘 뭐 먹지?" dismissible={!isBusy} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          <FoodCategorySelect
            label="뽑을 카테고리"
            placeholder="모든 카테고리"
            options={categoryOptions}
            value={categories}
            disabled={isBusy}
            onChange={next => changeFilter(includeEaten, next)}
          />
          <label className={cx("flex items-center gap-2 self-end text-[0.9rem]", TAP_AREA_ROW)}>
            <input
              type="checkbox"
              checked={includeEaten}
              disabled={isBusy}
              onChange={event => changeFilter(event.target.checked, categories)}
              className="m-0 size-4 accent-ink"
            />
            먹은 음식도 넣기
          </label>
        </div>
        {candidates.length === 0 ? (
          <p className="py-12 text-center break-keep text-muted">
            {items.length === 0
              ? "먹도감에 추가한 음식이 없어요."
              : pool.length === 0
                ? "먹을 음식을 모두 먹었어요. 먹은 음식도 넣어서 뽑아 볼까요?"
                : "고른 카테고리에 맞는 음식이 없어요."}
          </p>
        ) : (
          <div className="relative flex flex-col gap-4">
            <div
              ref={viewportRef}
              aria-hidden
              className="relative -mx-5 overflow-hidden py-6 [mask-image:linear-gradient(to_right,transparent,black_18%,black_82%,transparent)]"
            >
              <div
                ref={stripRef}
                className="relative flex w-max gap-2"
                style={{
                  transform: `translateX(${x ?? 0}px)`,
                  transition: moving ? `transform ${spinMs}ms cubic-bezier(0.12, 0.8, 0.18, 1)` : "none",
                  visibility: x === undefined ? "hidden" : undefined,
                }}
                onTransitionEnd={finish}
              >
                {reel.map((food, index) => (
                  <ReelCard key={index} food={food} isPicked={result !== undefined && index === REEL_WINNER_INDEX} isDimmed={result !== undefined && index !== REEL_WINNER_INDEX} />
                ))}
              </div>
              <span
                className={cx("pointer-events-none absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-thread transition-opacity", result && "opacity-0")}
              />
              <span className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 border-x-[7px] border-t-[9px] border-x-transparent border-t-thread" />
              <span className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 border-x-[7px] border-b-[9px] border-x-transparent border-b-thread" />
              {result && <span key={`flash-${burst}`} className="pointer-events-none absolute inset-0 animate-[pick-flash_450ms_ease-out_both] bg-card" />}
            </div>
            <p aria-live="polite" className="min-h-7 text-center text-[1.15rem] font-bold break-keep">
              {result ? (
                <span key={burst} className="inline-block animate-[pick-text_550ms_cubic-bezier(0.2,0.9,0.3,1.3)_both]">
                  <span className="text-[1.3rem] text-thread select-text">{result.name}</span>
                  {picked?.eatenOn === null ? " 먹으러 가요!" : " 또 먹어요!"}
                </span>
              ) : moving ? (
                "두구두구…"
              ) : (
                `후보 ${candidates.length}개`
              )}
            </p>
            <div className="flex gap-2">
              {result && (
                <Button className="flex-1" onClick={() => onOpen(result)}>
                  자세히 보기
                </Button>
              )}
              <Button variant="primary" className="flex-1" disabled={isBusy} onClick={spin}>
                {result ? "다시 뽑기" : "뽑기"}
              </Button>
            </div>
            {result?.place && !result.mapHidden && (
              <Button className="-mt-2 w-full min-w-0" onClick={() => onShowPlace(result)}>
                <span className="truncate">{result.place.label}</span>
                <span className="shrink-0 text-muted">지도에서 보기</span>
              </Button>
            )}
            {/* 팝업 안쪽은 스크롤되는 칸이라, 꽃가루가 밖으로 나가 스크롤이 생기지 않게 이 칸 안에서 자른다. */}
            <div key={burst} aria-hidden className="pointer-events-none absolute -inset-x-5 -top-4 bottom-0 overflow-hidden">
              {confetti.map((piece, index) => (
                <span
                  key={index}
                  className={cx("absolute top-[38%] left-1/2 animate-[pick-confetti_1300ms_cubic-bezier(0.2,0.7,0.4,1)_both]", piece.round ? "rounded-full" : "rounded-[1px]")}
                  style={{
                    ...piece.style,
                    width: piece.size,
                    height: piece.round ? piece.size : piece.size * 0.5,
                    background: piece.color,
                    animationDelay: `${piece.delay}ms`,
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

const ReelCard = ({ food, isPicked, isDimmed }: { food: INumberedFood; isPicked: boolean; isDimmed: boolean }) => {
  const isEaten = food.eatenOn !== null;
  return (
    <div
      className={cx(
        "flex shrink-0 flex-col gap-1 rounded-2xl border bg-card p-1.5 transition-opacity duration-300",
        isPicked
          ? "relative z-10 animate-[pick-pop_700ms_cubic-bezier(0.2,0.9,0.3,1.2)_both,pick-glow_1600ms_ease-in-out_700ms_infinite] border-thread"
          : "border-line",
        isDimmed && "opacity-40",
      )}
      style={{ width: CARD }}
    >
      <span className={cx("flex aspect-square items-center justify-center overflow-hidden rounded-xl", isEaten ? "bg-[#4a9a52]/10" : "bg-ink/4")}>
        {food.photo ? (
          <img src={food.photo.thumbUrl} alt="" className="size-full object-cover" />
        ) : (
          <span className="text-[1.6rem] leading-none font-bold text-muted/30">{isEaten ? <CheckIcon className="size-[1em]" /> : "?"}</span>
        )}
      </span>
      <span className="truncate px-0.5 text-center text-[0.85rem] font-bold">{food.name}</span>
    </div>
  );
};
