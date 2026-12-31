import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckIcon, cx } from "@/shared/ui/ui";
import { scrollerOf } from "@/features/pet/panelScroll";
import { ShopIcon } from "./PetIcons";
import { YarnCount } from "./shop/YarnCount";

/** 고르개의 그림 칸. 고른 칸은 굵은 테두리에 체크까지 달아 색만으로 구분하지 않는다. isOn을 빼면 켜고 끄지 않는 칸이다 */
export const PickTile = ({
  label,
  isOn,
  isGifted = false,
  corner,
  price,
  onClick,
  children,
}: {
  /** 읽어 줄 이름 */
  label: string;
  isOn?: boolean;
  /** 꾸미러 온 받은 선물이면, 입히거나 놓기 전까지 표시를 단다 */
  isGifted?: boolean;
  /** 고르지 않은 칸의 오른쪽 위에 다는 표시 */
  corner?: ReactNode;
  /** 아직 사지 않은 것이면 칸 아래에 적는 값 */
  price?: number;
  onClick: () => void;
  children: ReactNode;
}) => (
  <button
    type="button"
    aria-label={isGifted && !isOn ? `${label}, 받은 선물이에요` : label}
    aria-pressed={isOn}
    data-gifted={(isGifted && !isOn) || undefined}
    onClick={onClick}
    className={cx(
      "game-tile relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line active:scale-95",
      isOn ? "game-picked" : "hover:border-ink/30",
    )}
  >
    {children}
    {isGifted && !isOn && <span className="absolute top-1 left-1 rounded-full bg-thread px-1.5 text-[0.65rem] leading-4 font-bold text-paper">선물</span>}
    {price !== undefined && (
      <span className="absolute inset-x-0 bottom-1 flex justify-center">
        <YarnCount value={price} className="rounded-full bg-card/90 pr-1.5 pl-0.5 text-[0.7rem] leading-4 font-bold text-ink" iconClassName="size-3.5" />
      </span>
    )}
    {isOn ? (
      <span className="game-badge absolute top-1 right-1 flex size-5 items-center justify-center rounded-full">
        <CheckIcon className="size-3.5" />
      </span>
    ) : (
      corner && <span className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-card/90 text-ink">{corner}</span>
    )}
  </button>
);

/** 격자 끝에 두고 상점의 같은 분류로 보내는 점선 칸. 가진 것이 하나도 없으면 isWide로 한 줄을 다 쓴다 */
export const ShopTile = ({ label, verb, isWide = false, onClick }: { label: string; verb: "더 보기" | "고르기"; isWide?: boolean; onClick: () => void }) => (
  <button
    type="button"
    aria-label={`${label}, 상점에서 ${verb}`}
    onClick={onClick}
    className={cx(
      "flex min-w-0 items-center justify-center rounded-2xl border border-dashed border-ink/30 text-muted hover:border-ink/60 active:scale-95",
      isWide ? "h-12 w-full gap-2 text-[0.82rem]" : "aspect-square w-full flex-col gap-0.5 self-stretch p-1 text-[0.75rem] leading-tight",
    )}
  >
    <ShopIcon className={isWide ? "size-6" : "size-7"} />
    <span>
      상점에서{isWide ? " " : <br />}
      {verb}
    </span>
  </button>
);

/** 스크롤 칸 밖으로 이만큼까지 미리 그려서, 빨리 내려도 빈 칸이 보이지 않는다 */
const PRELOAD_MARGIN = "600px 0px";

/** 칸 그림은 SVG가 커서 곧 보일 것만 그린다. 분류를 바꿀 때 빈 칸이 번쩍이지 않게 처음부터 보이는 칸은 isEager로 바로 그린다 */
export const LazyArt = ({ isEager, className, children }: { isEager: boolean; className?: string; children: ReactNode }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [isShown, setIsShown] = useState(isEager);
  useEffect(() => {
    const element = ref.current;
    if (isShown || !element) return;
    const observer = new IntersectionObserver(entries => entries.some(entry => entry.isIntersecting) && setIsShown(true), {
      root: scrollerOf(element),
      rootMargin: PRELOAD_MARGIN,
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [isShown]);
  return (
    // 캐릭터 선이 짙은 색이라 어두운 화면에서 묻힌다. 상점 상품 그림과 같은 크림색을 깐다.
    <span ref={ref} aria-hidden className={cx("block w-full overflow-hidden dark:bg-[#fdf3e6]", className)}>
      {isShown && children}
    </span>
  );
};
