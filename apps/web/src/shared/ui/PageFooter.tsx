import { useHasUnseenPatch } from "@/features/patch-notes/queries";
import { navigate } from "@/app/router";
import { INSTAGRAM_URL } from "@/shared/lib/links";
import { HAS_NATIVE_TAB_BAR } from "@/shared/lib/shell";
import { cx, InstagramIcon, TAP_AREA_ROW } from "./ui";

/**
 * 페이지 맨 아래 여백에 붙는 얇은 푸터. 부모 main이 relative여야 한다.
 * 웹과 Android 앱은 하단 앱바(4rem)가 화면 아래를 덮어서 그 위에 둔다. iOS 앱은 떠 있는 탭바만큼 App이 아래를 비우는데,
 * 그 자리 바로 위에 두면 탭바 그림자에 묻혀서 조금 더 띄운다. 앱바를 숨기는 화면은 hasTabBar를 끈다
 */
export const PageFooter = ({ hasTabBar = true }: { hasTabBar?: boolean }) => {
  const unseen = useHasUnseenPatch();
  return (
    <footer
      className={cx(
        "absolute inset-x-3 flex items-center justify-between border-t border-line pt-2 text-[0.75rem] text-muted select-none sm:inset-x-6",
        HAS_NATIVE_TAB_BAR ? "bottom-6" : hasTabBar ? "bottom-[calc(4.75rem+env(safe-area-inset-bottom))]" : "bottom-[calc(1.5rem+env(safe-area-inset-bottom))]",
      )}
    >
      <a
        href={INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="운명의 실 인스타그램"
        className={cx("flex items-center gap-1.5 hover:text-ink active:opacity-60", TAP_AREA_ROW)}
      >
        <InstagramIcon />
        운명의 실
      </a>
      <button type="button" onClick={() => navigate("/patch-notes")} className={cx("px-1 hover:text-ink active:opacity-60", TAP_AREA_ROW)}>
        패치노트
        {unseen && (
          <>
            <span aria-hidden className="absolute -top-0.5 -right-1 size-1.5 rounded-full bg-thread" />
            <span className="sr-only">새 소식 있음</span>
          </>
        )}
      </button>
    </footer>
  );
};
