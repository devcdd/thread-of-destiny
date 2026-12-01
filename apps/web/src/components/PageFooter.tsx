import { navigate } from "../router";
import { IS_NATIVE_SHELL } from "../shell";
import { cx } from "./ui";

/**
 * 페이지 맨 아래 여백에 붙는 얇은 푸터. 부모 main이 relative여야 한다.
 * 웹은 하단 앱바(4rem)가 화면 아래를 덮어서 그 위에, 앱은 탭바 위에서 웹뷰가 끝나서 맨 아래에 둔다
 */
export const PageFooter = () => (
  <footer
    className={cx(
      "absolute inset-x-3 flex items-center justify-between border-t border-line pt-2 text-[0.75rem] text-muted select-none sm:inset-x-6",
      IS_NATIVE_SHELL ? "bottom-2" : "bottom-[calc(4.5rem+env(safe-area-inset-bottom))]",
    )}
  >
    <span>운명의 실</span>
    <button type="button" onClick={() => navigate("/patch-notes")} className="hover:text-ink">
      패치노트
    </button>
  </footer>
);
