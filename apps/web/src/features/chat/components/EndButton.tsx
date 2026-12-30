import { Button, ChevronIcon, cx } from "@/shared/ui/ui";

/** 목록 위에 떠서 맨 아래로 내려 주는 버튼. 아래에 새 메시지가 있으면 그것을 알리는 버튼으로 바뀐다 */
export const EndButton = ({ isFar, hasNew, newLabel, onClick }: { isFar: boolean; hasNew: boolean; newLabel: string; onClick: () => void }) => {
  if (!isFar && !hasNew) return null;
  // 버튼으로 초점이 옮겨 가면 쓰는 중에 키보드가 내려간다.
  const keepFocus = (event: React.MouseEvent) => event.preventDefault();
  return (
    <div className={cx("pointer-events-none absolute inset-x-0 bottom-3 mx-auto flex max-w-3xl px-3 sm:px-6", hasNew ? "justify-center" : "justify-end")}>
      {hasNew ? (
        <Button variant="primary" className="pointer-events-auto shadow-lg" onMouseDown={keepFocus} onClick={onClick}>
          {newLabel}
        </Button>
      ) : (
        <button
          type="button"
          aria-label="맨 아래로 가기"
          onMouseDown={keepFocus}
          onClick={onClick}
          className="pointer-events-auto flex size-11 items-center justify-center rounded-full border border-line bg-card text-muted shadow-lg hover:text-ink active:opacity-60"
        >
          <span aria-hidden className="rotate-90">
            <ChevronIcon direction="right" />
          </span>
        </button>
      )}
    </div>
  );
};
