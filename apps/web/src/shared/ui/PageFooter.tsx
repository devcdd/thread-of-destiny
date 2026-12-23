import { useState } from "react";
import { hasUnseenPatch, readPatchNotesSeen } from "@/features/patch-notes/patchNotes";
import { usePatchNotes } from "@/features/patch-notes/queries";
import { navigate } from "@/app/router";
import { INSTAGRAM_URL } from "@/shared/lib/links";
import { HAS_NATIVE_TAB_BAR } from "@/shared/lib/shell";
import { cx, InstagramIcon } from "./ui";

/**
 * 페이지 맨 아래 여백에 붙는 얇은 푸터. 부모 main이 relative여야 한다.
 * 웹과 Android 앱은 하단 앱바(4rem)가 화면 아래를 덮어서 그 위에 둔다. iOS 앱은 떠 있는 탭바만큼 App이 아래를 비우는데,
 * 그 자리 바로 위에 두면 탭바 그림자에 묻혀서 조금 더 띄운다
 */
export const PageFooter = () => {
  // 패치노트 화면이 열리면서 본 것으로 저장하고, 돌아오면 푸터가 새로 그려져서 점이 사라진다.
  const [seenDay] = useState(readPatchNotesSeen);
  const unseen = hasUnseenPatch(seenDay, usePatchNotes().data ?? []);
  return (
    <footer
      className={cx(
        "absolute inset-x-3 flex items-center justify-between border-t border-line pt-2 text-[0.75rem] text-muted select-none sm:inset-x-6",
        HAS_NATIVE_TAB_BAR ? "bottom-6" : "bottom-[calc(4.5rem+env(safe-area-inset-bottom))]",
      )}
    >
      <a
        href={INSTAGRAM_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="운명의 실 인스타그램"
        className="-m-2 flex items-center gap-1.5 p-2 hover:text-ink active:opacity-60"
      >
        <InstagramIcon />
        운명의 실
      </a>
      <button type="button" onClick={() => navigate("/patch-notes")} className="relative -my-2 px-1 py-2 hover:text-ink active:opacity-60">
        패치노트
        {unseen && (
          <>
            <span aria-hidden className="absolute top-1.5 -right-1 size-1.5 rounded-full bg-thread" />
            <span className="sr-only">새 소식 있음</span>
          </>
        )}
      </button>
    </footer>
  );
};
